import { isValidNationalId, toEnglishDigits } from '../utils.ts';

/**
 * Redacts sensitive Iranian clinical PII (mobile numbers, 10-digit National IDs,
 * 16-digit Sayadi cheque numbers, and email addresses) before sending text to
 * AI models or writing diagnostic error logs.
 */
export function redactClinicalPii(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let sanitized = input;

  // 1. Email addresses
  sanitized = sanitized.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '[ایمیل محفوظ]'
  );

  // 2. 16-digit Sayadi cheque numbers (Latin / Persian / Arabic digits, optional dashes/spaces)
  sanitized = sanitized.replace(
    /(?<![0-9۰-۹٠-٩])(?:[0-9۰-۹٠-٩][\s-]?){16}(?![0-9۰-۹٠-٩])/g,
    (match) => {
      const digits = toEnglishDigits(match).replace(/\D/g, '');
      return digits.length === 16 ? '[شناسه صیادی محفوظ]' : match;
    }
  );

  // 3. Iranian mobile numbers: +989..., 00989..., 09... (Latin / Persian / Arabic digits, optional dashes/spaces)
  sanitized = sanitized.replace(
    /(?:\+98|0098|0|[\u06F0\u0660])[\s-]?(?:9|[\u06F9\u0669])(?:[\s-]?[0-9۰-۹٠-٩]){9}(?![0-9۰-۹٠-٩])/g,
    '[شماره تماس محفوظ]'
  );

  // 4. 10-digit Iranian National IDs (checksum-validated or explicitly labeled)
  sanitized = sanitized.replace(
    /(?<![0-9۰-۹٠-٩])(?:[0-9۰-۹٠-٩]){10}(?![0-9۰-۹٠-٩])/g,
    (match) => {
      const en = toEnglishDigits(match);
      return isValidNationalId(en) ? '[کد ملی محفوظ]' : match;
    }
  );

  return sanitized;
}

/**
 * Validates resource IDs against path traversal, control chars, and injection patterns.
 */
export function isSafeResourceId(id: unknown, maxLen = 128): id is string {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) return false;
  if (/[\x00-\x1F\x7F<>'"`;]/.test(trimmed)) return false;
  return true;
}

const ALLOWED_RASTER_IMAGE_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
  'data:image/bmp;base64,',
  'data:image/avif;base64,',
];

/**
 * Strictly allows raster image data URLs (blocking SVG/HTML XSS payloads and oversized blobs).
 */
export function isSafePatientImageDataUrl(url: unknown, maxBytes = 7 * 1024 * 1024): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxBytes) return false;
  const lower = trimmed.slice(0, 40).toLowerCase();
  return ALLOWED_RASTER_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface SlidingWindowRateLimiter {
  check: (key: string, nowMs?: number) => RateLimitResult;
  reset: () => void;
  size: () => number;
}

/**
 * Bounded in-memory sliding-window rate limiter with automatic stale-bucket pruning.
 */
export function createSlidingWindowRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  maxBuckets?: number;
}): SlidingWindowRateLimiter {
  const { maxRequests, windowMs, maxBuckets = 2000 } = options;
  const buckets = new Map<string, number[]>();

  const prune = (nowMs: number) => {
    const cutoff = nowMs - windowMs;
    for (const [k, timestamps] of buckets.entries()) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        buckets.delete(k);
      } else {
        buckets.set(k, active);
      }
    }
  };

  return {
    check(key: string, nowMs = Date.now()): RateLimitResult {
      const cutoff = nowMs - windowMs;
      if (buckets.size > maxBuckets) {
        prune(nowMs);
      }
      const existing = (buckets.get(key) || []).filter((t) => t > cutoff);
      if (existing.length >= maxRequests) {
        buckets.set(key, existing);
        const oldest = existing[0] ?? nowMs;
        const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.ceil(retryAfterMs / 1000),
        };
      }
      existing.push(nowMs);
      buckets.set(key, existing);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSec: 0,
      };
    },
    reset() {
      buckets.clear();
    },
    size() {
      return buckets.size;
    },
  };
}

export type AuditAction =
  | 'PATIENT_UPSERT'
  | 'PATIENT_DELETE'
  | 'PATIENT_CONFLICT_409'
  | 'DOCTOR_UPSERT'
  | 'APPOINTMENT_UPSERT'
  | 'APPOINTMENT_CONFLICT_409'
  | 'TREATMENT_UPSERT'
  | 'FINANCE_UPSERT'
  | 'FINANCE_DELETE'
  | 'REMINDER_DELETE'
  | 'LAB_UPSERT'
  | 'IMPLANT_UPSERT'
  | 'INVENTORY_UPSERT'
  | 'INVENTORY_DELETE'
  | 'SERVICE_UPSERT'
  | 'SERVICE_DELETE'
  | 'STAFF_UPSERT'
  | 'STAFF_DELETE'
  | 'IMAGE_UPSERT'
  | 'IMAGE_DELETE'
  | 'INSURANCE_UPSERT'
  | 'INSURANCE_DELETE'
  | 'CAMPAIGN_UPSERT'
  | 'AI_CHAT'
  | 'DRIVE_AUTH_CONNECT'
  | 'DRIVE_AUTH_DISCONNECT'
  | 'DRIVE_POLICY_UPDATE'
  | 'DRIVE_BACKUP_UPLOAD'
  | 'DRIVE_BACKUP_PRE_RESTORE_SAFETY'
  | 'DRIVE_BACKUP_RESTORE'
  | 'DRIVE_BACKUP_VERIFY'
  | 'RBAC_DENIED'
  | 'RATE_LIMITED';

export interface ClinicAuditEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  action: AuditAction;
  resourceType: string;
  resourceId: string;
  outcome: 'SUCCESS' | 'DENIED' | 'CONFLICT';
}

export interface ClinicAuditTrail {
  record: (entry: Omit<ClinicAuditEntry, 'id' | 'timestamp'>) => ClinicAuditEntry;
  list: (limit?: number) => ClinicAuditEntry[];
  clear: () => void;
}

/**
 * Immutable, PII-free ring buffer audit trail for clinic security & compliance verification.
 */
export function createClinicAuditTrail(maxEntries = 500): ClinicAuditTrail {
  const entries: ClinicAuditEntry[] = [];
  let seq = 0;

  return {
    record(entry) {
      seq += 1;
      const item: ClinicAuditEntry = {
        id: `AUD-${Date.now().toString(36).toUpperCase()}-${seq}`,
        timestamp: new Date().toISOString(),
        actorUid: redactClinicalPii(String(entry.actorUid || 'anonymous')).slice(0, 128),
        action: entry.action,
        resourceType: String(entry.resourceType || 'unknown').slice(0, 64),
        resourceId: redactClinicalPii(String(entry.resourceId || 'unknown')).slice(0, 128),
        outcome: entry.outcome,
      };
      entries.unshift(item);
      if (entries.length > maxEntries) {
        entries.length = maxEntries;
      }
      return Object.freeze({ ...item });
    },
    list(limit = 100) {
      return entries.slice(0, Math.max(1, Math.min(limit, maxEntries))).map((e) => ({ ...e }));
    },
    clear() {
      entries.length = 0;
    },
  };
}
