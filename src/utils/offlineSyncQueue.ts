import type { Patient } from '../types';

export const OFFLINE_QUEUE_STORAGE_KEY = 'minadental_offline_sync_queue_v1';
const MAX_OFFLINE_QUEUE_ITEMS = 500;
const MAX_RETRY_ATTEMPTS = 5;

export interface OfflineMutation {
  key: string;
  collection: string;
  id: string;
  op: 'UPSERT' | 'DELETE';
  payload?: any;
  enqueuedAt: string;
  seq?: number;
  attempts: number;
}

export interface OfflineFlushResult {
  flushed: number;
  failed: number;
  dropped: number;
  remaining: number;
}

function safeReadQueue(): OfflineMutation[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteQueue(queue: OfflineMutation[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Storage quota exceeded: keep newest items only
    try {
      window.localStorage.setItem(
        OFFLINE_QUEUE_STORAGE_KEY,
        JSON.stringify(queue.slice(-Math.min(50, queue.length)))
      );
    } catch {
      // Ignore unrecoverable quota error
    }
  }
}

export function getOfflineQueue(): OfflineMutation[] {
  return safeReadQueue();
}

export function clearOfflineQueue(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Enqueues a failed/offline mutation with automatic coalescing:
 * - Multiple UPSERTs for the same (collection, id) collapse into the latest snapshot.
 * - A DELETE supersedes any queued UPSERT for the same (collection, id).
 */
let offlineSeqCounter = 0;

export function enqueueOfflineMutation(input: {
  collection: string;
  id: string;
  op: 'UPSERT' | 'DELETE';
  payload?: any;
}): OfflineMutation[] {
  const key = `${input.collection}:${input.id}`;
  const queue = safeReadQueue().filter((item) => item.key !== key);
  offlineSeqCounter += 1;
  queue.push({
    key,
    collection: input.collection,
    id: input.id,
    op: input.op,
    payload: input.op === 'UPSERT' ? input.payload : undefined,
    enqueuedAt: new Date().toISOString(),
    seq: offlineSeqCounter,
    attempts: 0,
  });
  const bounded = queue.length > MAX_OFFLINE_QUEUE_ITEMS ? queue.slice(-MAX_OFFLINE_QUEUE_ITEMS) : queue;
  safeWriteQueue(bounded);
  return bounded;
}

let activeFlushPromise: Promise<OfflineFlushResult> | null = null;

/**
 * Replays queued offline mutations in FIFO order with concurrency protection:
 * - Concurrent calls share the active flush instead of double-replaying mutations.
 * - Any new mutations enqueued while a flush is in-flight are preserved (never clobbered).
 * Executor returns:
 *  - 'OK': synced successfully, remove from queue
 *  - 'RETRY': transient failure / offline, keep in queue (up to MAX_RETRY_ATTEMPTS)
 *  - 'DROP': permanent 4xx rejection, drop from queue so head-of-line blocking never occurs
 */
export async function flushOfflineQueue(
  executor: (item: OfflineMutation) => Promise<'OK' | 'RETRY' | 'DROP'>
): Promise<OfflineFlushResult> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  const runFlush = async (): Promise<OfflineFlushResult> => {
    const snapshot = safeReadQueue();
    if (snapshot.length === 0) {
      return { flushed: 0, failed: 0, dropped: 0, remaining: 0 };
    }

    const snapshotByKey = new Map<string, OfflineMutation>();
    for (const item of snapshot) {
      snapshotByKey.set(item.key, item);
    }

    let flushed = 0;
    let failed = 0;
    let dropped = 0;
    const retryMap = new Map<string, OfflineMutation>();

    for (let i = 0; i < snapshot.length; i++) {
      const item = snapshot[i];
      try {
        const outcome = await executor(item);
        if (outcome === 'OK') {
          flushed += 1;
        } else if (outcome === 'DROP') {
          dropped += 1;
        } else {
          failed += 1;
          const nextAttempts = (item.attempts || 0) + 1;
          if (nextAttempts < MAX_RETRY_ATTEMPTS) {
            retryMap.set(item.key, { ...item, attempts: nextAttempts });
          } else {
            dropped += 1;
          }
        }
      } catch {
        failed += 1;
        const nextAttempts = (item.attempts || 0) + 1;
        if (nextAttempts < MAX_RETRY_ATTEMPTS) {
          retryMap.set(item.key, { ...item, attempts: nextAttempts });
        } else {
          dropped += 1;
        }
      }
    }

    // Re-read live storage so mutations enqueued DURING async execution are never lost!
    const liveAfterFlush = safeReadQueue();
    const mergedQueue: OfflineMutation[] = [];
    const mergedKeys = new Set<string>();

    const isNewerLiveItem = (liveItem: OfflineMutation, snapItem?: OfflineMutation) => {
      if (!snapItem) return true;
      if (liveItem.seq !== undefined && snapItem.seq !== undefined) {
        return liveItem.seq !== snapItem.seq;
      }
      return liveItem.enqueuedAt !== snapItem.enqueuedAt;
    };

    // First keep any retried items (unless superseded by a newer live edit for the same key)
    for (const [key, retriedItem] of retryMap.entries()) {
      const liveItem = liveAfterFlush.find((x) => x.key === key);
      const snapItem = snapshotByKey.get(key);
      if (liveItem && isNewerLiveItem(liveItem, snapItem)) {
        mergedQueue.push(liveItem);
      } else {
        mergedQueue.push(retriedItem);
      }
      mergedKeys.add(key);
    }

    // Append any brand-new or updated live mutations added while flush was in-flight
    for (const liveItem of liveAfterFlush) {
      if (mergedKeys.has(liveItem.key)) continue;
      const snapItem = snapshotByKey.get(liveItem.key);
      if (isNewerLiveItem(liveItem, snapItem)) {
        mergedQueue.push(liveItem);
        mergedKeys.add(liveItem.key);
      }
    }

    const bounded =
      mergedQueue.length > MAX_OFFLINE_QUEUE_ITEMS
        ? mergedQueue.slice(-MAX_OFFLINE_QUEUE_ITEMS)
        : mergedQueue;
    safeWriteQueue(bounded);

    return {
      flushed,
      failed,
      dropped,
      remaining: bounded.length,
    };
  };

  activeFlushPromise = runFlush().finally(() => {
    activeFlushPromise = null;
  });
  return activeFlushPromise;
}

export interface PatientConflictResolution {
  merged: Patient;
  conflictingFields: string[];
}

const SCALAR_PATIENT_FIELDS: (keyof Patient)[] = [
  'fileNumber',
  'firstName',
  'lastName',
  'mobile',
  'secondaryPhone',
  'nationalId',
  'birthDate',
  'fatherName',
  'gender',
  'address',
  'bloodType',
  'bmi',
  'referralSource',
  'basicInsuranceName',
  'insuranceId',
  'insurancePolicyNumber',
  'insuranceReferralCode',
  'insuranceExpiryDate',
  'allergies',
  'medicalHistory',
  'medications',
  'notes',
  'diabetic',
  'bloodPressure',
  'pregnantOrNursing',
  'anticoagulant',
  'cardiacProphylaxis',
  'infectiousRisk',
  'bisphosphonate',
];

/**
 * 3-Way Field-Level Patient Sync Conflict Resolver:
 * If Reception updates address/mobile while Doctor updates allergies/toothStates concurrently,
 * both edits survive cleanly without clobbering each other. Genuine same-field conflicts are
 * reported in `conflictingFields` while preserving the latest local clinical safety edit.
 */
export function resolvePatientSyncConflict(
  base: Patient,
  local: Patient,
  remote: Patient
): PatientConflictResolution {
  const merged: Patient = { ...remote };
  const conflictingFields: string[] = [];

  for (const field of SCALAR_PATIENT_FIELDS) {
    const bVal = base[field];
    const lVal = local[field];
    const rVal = remote[field];

    const localChanged = JSON.stringify(lVal ?? null) !== JSON.stringify(bVal ?? null);
    const remoteChanged = JSON.stringify(rVal ?? null) !== JSON.stringify(bVal ?? null);

    if (localChanged && !remoteChanged) {
      (merged as any)[field] = lVal;
    } else if (!localChanged && remoteChanged) {
      (merged as any)[field] = rVal;
    } else if (localChanged && remoteChanged && JSON.stringify(lVal ?? null) !== JSON.stringify(rVal ?? null)) {
      conflictingFields.push(String(field));
      // For boolean clinical safety flags, OR them so a safety warning is never accidentally cleared!
      if (typeof lVal === 'boolean' || typeof rVal === 'boolean') {
        (merged as any)[field] = Boolean(lVal || rVal);
      } else {
        // Preserve local edit while surfacing the conflict field for UI notification
        (merged as any)[field] = lVal;
      }
    }
  }

  // Union patientTags
  merged.patientTags = Array.from(
    new Set([...(remote.patientTags || []), ...(local.patientTags || [])])
  );

  // Merge toothStates by toothNumber (local changes win per-tooth while preserving remote-only teeth)
  const toothMap = new Map<string, NonNullable<Patient['toothStates']>[number]>();
  for (const ts of remote.toothStates || []) {
    toothMap.set(ts.toothNumber, ts);
  }
  for (const ts of local.toothStates || []) {
    toothMap.set(ts.toothNumber, ts);
  }
  if (toothMap.size > 0) {
    merged.toothStates = Array.from(toothMap.values());
  }

  // Merge treatmentPlans by id
  const planMap = new Map<string, NonNullable<Patient['treatmentPlans']>[number]>();
  for (const pl of remote.treatmentPlans || []) {
    planMap.set(pl.id, pl);
  }
  for (const pl of local.treatmentPlans || []) {
    planMap.set(pl.id, pl);
  }
  if (planMap.size > 0) {
    merged.treatmentPlans = Array.from(planMap.values());
  }

  // Merge consents by (type + date) key
  const consentMap = new Map<string, NonNullable<Patient['consents']>[number]>();
  for (const c of remote.consents || []) {
    consentMap.set(`${c.type}|${c.date}`, c);
  }
  for (const c of local.consents || []) {
    consentMap.set(`${c.type}|${c.date}`, c);
  }
  if (consentMap.size > 0) {
    merged.consents = Array.from(consentMap.values());
  }

  return { merged, conflictingFields };
}

/**
 * Deterministic 64-bit FNV-1a hex checksum for backup integrity verification (zero external deps, sync).
 */
export function computeBackupChecksum(data: unknown): string {
  const canonical = JSON.stringify(data);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `MDCHK-${part1}${part2}`;
}
