// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Settings from '../pages/Settings';
import {
  GOOGLE_DRIVE_SCOPES,
  clearDriveMemorySession,
  downloadAndVerifyDriveSnapshot,
  getDriveMemorySession,
  getPreRestoreSafetySnapshots,
  isManagerEmailAuthorizedForDrive,
  sanitizeDrivePolicyPatch,
  setDriveMemorySession,
  uploadImmutableDriveSnapshot,
  DEFAULT_DRIVE_BACKUP_POLICY,
} from '../lib/googleDriveBackup';
import { computeBackupChecksum } from '../utils/offlineSyncQueue';
import type { Role } from '../types';

function createDriveFetchMock() {
  let nextId = 1;
  const createdFolders: { id: string; name: string }[] = [];
  const uploadedFiles: {
    id: string;
    name: string;
    parents: string[];
    appProperties: Record<string, string>;
    bodyText: string;
    createdTime: string;
  }[] = [];
  const httpCalls: { method: string; url: string }[] = [];

  const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method || 'GET').toUpperCase();
    httpCalls.push({ method, url });

    // Strict zero-delete invariant
    if (method === 'DELETE') {
      throw new Error('SECURITY_VIOLATION: DELETE method must never be called on Google Drive backups');
    }

    // 1. Folder search or file list
    if (url.startsWith('https://www.googleapis.com/drive/v3/files') && method === 'GET' && !url.includes('alt=media')) {
      if (url.includes('application%2Fvnd.google-apps.folder') || url.includes('application/vnd.google-apps.folder')) {
        return new Response(JSON.stringify({ files: createdFolders }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          files: uploadedFiles.map((f) => ({
            id: f.id,
            name: f.name,
            createdTime: f.createdTime,
            size: String(f.bodyText.length),
            appProperties: f.appProperties,
          })),
        }),
        { status: 200 }
      );
    }

    // 2. Folder creation
    if (url.startsWith('https://www.googleapis.com/drive/v3/files') && method === 'POST') {
      const parsed = JSON.parse(String(init?.body || '{}'));
      const folder = { id: `fld-${nextId++}`, name: parsed.name };
      createdFolders.push(folder);
      return new Response(JSON.stringify(folder), { status: 200 });
    }

    // 3. Multipart upload (snapshot or appDataFolder receipt)
    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files') && method === 'POST') {
      const raw = String(init?.body || '');
      const parts = raw.split(/\r?\n\r?\n/);
      const metaJson = JSON.parse(parts[1].split(/\r?\n--/)[0]);
      const contentJsonText = parts[2].split(/\r?\n--/)[0];

      if (Array.isArray(metaJson.parents) && metaJson.parents.includes('appDataFolder')) {
        return new Response(JSON.stringify({ id: `appdata-${nextId++}`, name: metaJson.name }), { status: 200 });
      }

      const fileRecord = {
        id: `drv-file-${nextId++}`,
        name: metaJson.name,
        parents: metaJson.parents || [],
        appProperties: metaJson.appProperties || {},
        bodyText: contentJsonText,
        createdTime: new Date().toISOString(),
      };
      uploadedFiles.unshift(fileRecord);
      return new Response(
        JSON.stringify({
          id: fileRecord.id,
          name: fileRecord.name,
          createdTime: fileRecord.createdTime,
          size: String(contentJsonText.length),
          appProperties: fileRecord.appProperties,
        }),
        { status: 200 }
      );
    }

    // 4. Download file content
    if (url.includes('alt=media') && method === 'GET') {
      const match = url.match(/\/files\/([^?]+)/);
      const fileId = match ? decodeURIComponent(match[1]) : '';
      const found = uploadedFiles.find((f) => f.id === fileId);
      if (!found) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(found.bodyText, { status: 200 });
    }

    // 5. Drive Activity API
    if (url.startsWith('https://driveactivity.googleapis.com/v2/activity:query')) {
      return new Response(
        JSON.stringify({
          activities: uploadedFiles.slice(0, 5).map((f) => ({
            timestamp: f.createdTime,
            primaryActionDetail: { create: {} },
            targets: [{ driveItem: { title: f.name } }],
            actors: [{ user: {} }],
          })),
        }),
        { status: 200 }
      );
    }

    return new Response(JSON.stringify({}), { status: 200 });
  });

  return { mockFetch, uploadedFiles, createdFolders, httpCalls };
}

describe('MD-WP-0036 — Google Drive Real-Time Immutable Backup, Manager-Only Customization, Zero-Delete Restore & Audit 360', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    clearDriveMemorySession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearDriveMemorySession();
  });

  it('MD-TC-0036-01: enforces all 13 Drive scopes, strictly memory-only OAuth token (never in localStorage/sessionStorage), and immutability policy lock', () => {
    expect(GOOGLE_DRIVE_SCOPES).toHaveLength(13);
    expect(GOOGLE_DRIVE_SCOPES).toContain('https://www.googleapis.com/auth/drive');
    expect(GOOGLE_DRIVE_SCOPES).toContain('https://www.googleapis.com/auth/drive.activity.readonly');
    expect(GOOGLE_DRIVE_SCOPES).toContain('https://www.googleapis.com/auth/drive.appdata');

    const secretToken = 'ya29.test-memory-only-token-never-persisted';
    setDriveMemorySession(secretToken, 'galaxy.mehdi1364@gmail.com');
    expect(getDriveMemorySession().accessToken).toBe(secretToken);

    // Verify token is NEVER written to browser storage
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      expect(localStorage.getItem(k)).not.toContain(secretToken);
    }
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)!;
      expect(sessionStorage.getItem(k)).not.toContain(secretToken);
    }

    // Policy sanitization locks immutableAppendOnly=true even if tampered payload tries false
    const sanitized = sanitizeDrivePolicyPatch(
      DEFAULT_DRIVE_BACKUP_POLICY,
      {
        folderName: 'Clinic/Unsafe:Folder*Name',
        debounceSeconds: 1,
        intervalMinutes: 9999,
        immutableAppendOnly: false as any,
      },
      'دکتر مهدی امیری'
    );
    expect(sanitized.immutableAppendOnly).toBe(true);
    expect(sanitized.debounceSeconds).toBe(3);
    expect(sanitized.intervalMinutes).toBe(1440);
    expect(sanitized.folderName).not.toMatch(/[\\/:*?"<>|]/);
    expect(isManagerEmailAuthorizedForDrive('galaxy.mehdi1364@gmail.com', sanitized)).toBe(true);
    expect(isManagerEmailAuthorizedForDrive('intruder@example.com', sanitized)).toBe(false);
  });

  it('MD-TC-0036-02: performs append-only multipart Drive uploads with MDCHK checksum verification and zero DELETE calls', async () => {
    const { mockFetch, uploadedFiles, httpCalls } = createDriveFetchMock();
    const payloadA = JSON.stringify({
      app: 'MinaDental',
      version: 3,
      checksum: computeBackupChecksum({ patients: [{ id: 'p1', firstName: 'A', lastName: 'B', mobile: '09121112233' }] }),
      data: { patients: [{ id: 'p1', firstName: 'A', lastName: 'B', mobile: '09121112233' }] },
    });
    const payloadB = JSON.stringify({
      app: 'MinaDental',
      version: 3,
      checksum: computeBackupChecksum({
        patients: [
          { id: 'p1', firstName: 'A', lastName: 'B', mobile: '09121112233' },
          { id: 'p2', firstName: 'C', lastName: 'D', mobile: '09129998877' },
        ],
      }),
      data: {
        patients: [
          { id: 'p1', firstName: 'A', lastName: 'B', mobile: '09121112233' },
          { id: 'p2', firstName: 'C', lastName: 'D', mobile: '09129998877' },
        ],
      },
    });

    const snap1 = await uploadImmutableDriveSnapshot({
      accessToken: 'tok-1',
      folderName: 'MinaDental-Immutable-Backups',
      backupJsonText: payloadA,
      mode: 'MANUAL',
      actorEmail: 'galaxy.mehdi1364@gmail.com',
      fetchFn: mockFetch as any,
    });
    const snap2 = await uploadImmutableDriveSnapshot({
      accessToken: 'tok-1',
      folderName: 'MinaDental-Immutable-Backups',
      backupJsonText: payloadB,
      mode: 'REALTIME',
      actorEmail: 'galaxy.mehdi1364@gmail.com',
      fetchFn: mockFetch as any,
    });

    expect(snap1.id).not.toBe(snap2.id);
    expect(uploadedFiles).toHaveLength(2);
    expect(httpCalls.some((c) => c.method === 'DELETE')).toBe(false);

    // Tampered snapshot download must fail checksum verification
    uploadedFiles[0].bodyText = uploadedFiles[0].bodyText.replace('"firstName":"C"', '"firstName":"TAMPERED"');
    const tamperedCheck = await downloadAndVerifyDriveSnapshot('tok-1', snap2.id, mockFetch as any);
    expect(tamperedCheck.ok).toBe(false);

    // Valid snapshot download passes checksum verification
    const validCheck = await downloadAndVerifyDriveSnapshot('tok-1', snap1.id, mockFetch as any);
    expect(validCheck.ok).toBe(true);
    expect(validCheck.checksum).toBe(snap1.checksum);
  });

  it('MD-TC-0036-03: triggers real-time debounced auto-backup on clinic changes, queues when offline, flushes on reconnect, and enforces pre-restore safety snapshot + audit log', async () => {
    const { mockFetch, uploadedFiles } = createDriveFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    let storeApi!: ReturnType<typeof useAppStore>;
    function Harness() {
      storeApi = useAppStore();
      return null;
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    setDriveMemorySession('live-drive-token-1', 'galaxy.mehdi1364@gmail.com');

    await act(async () => {
      storeApi.switchClinicRole('MANAGER', 'دکتر مهدی امیری');
      const upd = storeApi.updateDriveBackupPolicy({
        enabled: true,
        mode: 'REALTIME_DEBOUNCED',
        debounceSeconds: 3,
        folderName: 'MinaDental-VIP-Backups',
      });
      expect(upd.ok).toBe(true);
    });

    // Trigger manual baseline snapshot first
    let baselineId = '';
    await act(async () => {
      const res = await storeApi.triggerGoogleDriveBackupNow('MANUAL');
      expect(res.ok).toBe(true);
      baselineId = res.snapshot!.id;
    });
    expect(uploadedFiles).toHaveLength(1);

    // Add a new patient while ONLINE with real-time debounced timer
    vi.useFakeTimers();
    await act(async () => {
      await storeApi.addPatient({
        firstName: 'سارا',
        lastName: 'رضایی',
        mobile: '09127776655',
      });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
    vi.useRealTimers();

    expect(uploadedFiles.length).toBeGreaterThanOrEqual(2);
    expect(storeApi.patients.some((p) => p.mobile === '09127776655')).toBe(true);

    // Simulate going OFFLINE and adding another patient -> must mark pendingOfflineSnapshot
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    await act(async () => {
      await storeApi.addPatient({
        firstName: 'امیر',
        lastName: 'کاظمی',
        mobile: '09123334455',
      });
    });
    expect(storeApi.driveStatus.pendingOfflineSnapshot).toBe(true);

    // Reconnect online -> must automatically flush pending snapshot to Google Drive
    const countBeforeReconnect = uploadedFiles.length;
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(uploadedFiles.length).toBeGreaterThan(countBeforeReconnect);
      expect(storeApi.driveStatus.pendingOfflineSnapshot).toBe(false);
    });

    // Now restore baseline snapshot -> MUST create pre-restore safety snapshot locally & on Drive BEFORE restoring!
    const countBeforeRestore = uploadedFiles.length;
    await act(async () => {
      const restoreRes = await storeApi.restoreFromGoogleDriveSnapshot(baselineId);
      expect(restoreRes.ok).toBe(true);
    });

    expect(uploadedFiles.length).toBe(countBeforeRestore + 1); // PRE_RESTORE_SAFETY snapshot appended!
    expect(uploadedFiles[0].appProperties.mode).toBe('PRE_RESTORE_SAFETY');
    expect(getPreRestoreSafetySnapshots().length).toBeGreaterThanOrEqual(1);
    // Restored to baseline (before Sara & Amir), yet append-only audit logs are NEVER erased!
    expect(storeApi.patients.some((p) => p.mobile === '09123334455')).toBe(false);
    expect(storeApi.driveAuditLogs.some((a) => a.action === 'DRIVE_BACKUP_PRE_RESTORE_SAFETY')).toBe(true);
    expect(storeApi.driveAuditLogs.some((a) => a.action === 'DRIVE_BACKUP_RESTORE')).toBe(true);

    // Logout must wipe in-memory OAuth token cleanly
    await act(async () => {
      storeApi.logout();
    });
    expect(getDriveMemorySession().accessToken).toBeNull();
  });

  it('MD-TC-0036-04: locks ALL Drive customization, backup, and restore operations from non-manager roles and verifies Settings UI flow with custom confirmation modal', async () => {
    const { mockFetch } = createDriveFetchMock();
    vi.stubGlobal('fetch', mockFetch);
    const confirmSpy = vi.spyOn(window, 'confirm');

    let storeApi!: ReturnType<typeof useAppStore>;
    function Harness() {
      storeApi = useAppStore();
      return <Settings />;
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    // Open Backup & Export tab in Settings
    fireEvent.click(screen.getByTestId('settings-tab-backup-export'));

    // 1. Test ALL 6 non-manager roles are strictly blocked in UI & store
    const nonManagerRoles: Role[] = ['DOCTOR', 'SECRETARY', 'ASSISTANT', 'ACCOUNTANT', 'LAB', 'INVENTORY'];
    for (const role of nonManagerRoles) {
      await act(async () => {
        storeApi.switchClinicRole(role);
      });
      expect(screen.getByTestId('drive-backup-rbac-locked')).toBeInTheDocument();
      expect(screen.queryByTestId('drive-policy-form')).not.toBeInTheDocument();

      await act(async () => {
        const polRes = storeApi.updateDriveBackupPolicy({ enabled: true });
        expect(polRes.ok).toBe(false);
        const upRes = await storeApi.triggerGoogleDriveBackupNow('MANUAL');
        expect(upRes.ok).toBe(false);
        const resRes = await storeApi.restoreFromGoogleDriveSnapshot('any-file');
        expect(resRes.ok).toBe(false);
      });
    }

    // 2. Switch back to MANAGER -> official Google Sign-In button is rendered when disconnected
    await act(async () => {
      storeApi.switchClinicRole('MANAGER', 'دکتر مهدی امیری');
    });
    expect(screen.getByTestId('drive-google-signin-btn')).toBeInTheDocument();
    expect(screen.getByTestId('drive-policy-form')).toBeInTheDocument();

    // Customize folder name & mode via UI form
    fireEvent.change(screen.getByTestId('drive-policy-folder-input'), {
      target: { value: 'MinaDental-Manager-Vault' },
    });
    fireEvent.click(screen.getByTestId('drive-policy-enabled-toggle'));
    fireEvent.click(screen.getByTestId('drive-policy-save-btn'));
    expect(storeApi.driveBackupPolicy.folderName).toBe('MinaDental-Manager-Vault');
    expect(storeApi.driveBackupPolicy.enabled).toBe(true);

    // Activate in-memory Drive session & trigger manual backup via UI
    setDriveMemorySession('ui-mgr-token', 'galaxy.mehdi1364@gmail.com');
    await act(async () => {
      storeApi.updateDriveBackupPolicy({ enabled: true });
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('drive-backup-now-btn'));
    });

    await waitFor(() => {
      expect(storeApi.driveSnapshots.length).toBeGreaterThanOrEqual(1);
    });

    const snapId = storeApi.driveSnapshots[0].id;
    fireEvent.click(screen.getByTestId(`drive-restore-btn-${snapId}`));
    expect(screen.getByTestId('drive-restore-confirm-modal')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByTestId('drive-restore-confirm-btn'));
    });

    await waitFor(() => {
      expect(screen.queryByTestId('drive-restore-confirm-modal')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('drive-audit-trail')).toBeInTheDocument();
    expect(storeApi.driveAuditLogs.some((l) => l.action === 'DRIVE_RBAC_DENIED')).toBe(true);
    expect(storeApi.driveAuditLogs.some((l) => l.action === 'DRIVE_BACKUP_RESTORE')).toBe(true);
  });
});
