import { describe, it, expect, afterAll } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp, hasClinicPermission } from '../../server';

describe('360° Layer 3 — Full API Security Gate & Server RBAC Matrix', () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  afterAll(() => {
    server.close();
  });

  const protectedEndpoints: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [
    { method: 'GET', path: '/api/clinic/bootstrap' },
    { method: 'POST', path: '/api/ai/chat', body: { prompt: 'سلام' } },
    { method: 'PUT', path: '/api/clinic/patients/p-test', body: { firstName: 'تست' } },
    { method: 'PUT', path: '/api/clinic/doctors/d-test', body: { name: 'دکتر' } },
    { method: 'PUT', path: '/api/clinic/appointments/a-test', body: { unitId: 'BLUE' } },
    { method: 'PUT', path: '/api/clinic/treatments/t-test', body: { title: 'ترمیم' } },
    { method: 'PUT', path: '/api/clinic/payouts/pay-test', body: { amount: 1000 } },
    { method: 'PUT', path: '/api/clinic/installments/inst-test', body: { title: 'قسط' } },
    { method: 'PUT', path: '/api/clinic/cheques/chq-test', body: { amount: 1000 } },
    { method: 'PUT', path: '/api/clinic/transactions/tx-test', body: { amount: 1000 } },
    { method: 'PUT', path: '/api/clinic/reminders/rem-test', body: { title: 'یادآوری' } },
    { method: 'DELETE', path: '/api/clinic/reminders/rem-test' },
    { method: 'PUT', path: '/api/clinic/labs/lab-test', body: { labName: 'پارس' } },
    { method: 'PUT', path: '/api/clinic/implants/imp-test', body: { brand: 'Osstem' } },
    { method: 'PUT', path: '/api/clinic/inventory/inv-test', body: { name: 'کامپوزیت' } },
    { method: 'DELETE', path: '/api/clinic/inventory/inv-test' },
    { method: 'PUT', path: '/api/clinic/services/srv-test', body: { title: 'جرم‌گیری' } },
    { method: 'DELETE', path: '/api/clinic/services/srv-test' },
    { method: 'PUT', path: '/api/clinic/staff/stf-test', body: { name: 'منشی' } },
    { method: 'DELETE', path: '/api/clinic/staff/stf-test' },
    { method: 'PUT', path: '/api/clinic/personal-finance/pf-test', body: { title: 'اجاره' } },
    { method: 'DELETE', path: '/api/clinic/personal-finance/pf-test' },
    { method: 'PUT', path: '/api/clinic/campaigns/cmp-test', body: { title: 'کمپین' } },
    { method: 'PUT', path: '/api/clinic/insurances/ins-test', body: { name: 'تامین' } },
    { method: 'DELETE', path: '/api/clinic/insurances/ins-test' },
    { method: 'PUT', path: '/api/clinic/images/img-test', body: { title: 'OPG' } },
    { method: 'DELETE', path: '/api/clinic/images/img-test' },
  ];

  it('returns 200 OK from /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('rejects every single protected clinic & AI endpoint with 401 when Authorization header is missing', async () => {
    for (const ep of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      expect(res.status, `Expected 401 for ${ep.method} ${ep.path}`).toBe(401);
    }
  });

  it('enforces server-side RBAC matrix (ADMIN always allowed; Secretary/inactive staff strictly blocked from tariff/staff mutations)', () => {
    // Manager / Admin (Dr. Mehdi Amiri)
    expect(hasClinicPermission('ADMIN', null, 'EDIT_PRICES')).toBe(true);
    expect(hasClinicPermission('ADMIN', null, 'MANAGE_STAFF')).toBe(true);
    expect(hasClinicPermission('ADMIN', null, 'VIEW_FINANCE')).toBe(true);
    expect(hasClinicPermission('ADMIN', null, 'RECORD_TREATMENTS')).toBe(true);

    // Unregistered non-admin staff
    expect(hasClinicPermission('STAFF', null, 'EDIT_PRICES')).toBe(false);
    expect(hasClinicPermission('STAFF', null, 'MANAGE_STAFF')).toBe(false);
    expect(hasClinicPermission('STAFF', null, 'VIEW_FINANCE')).toBe(false);
    expect(hasClinicPermission('STAFF', null, 'RECORD_TREATMENTS')).toBe(false);

    // Active Doctor (allowed to record clinical treatments)
    const doctor = {
      role: 'DOCTOR',
      active: true,
      canEditPrices: false,
      canManageStaff: false,
      canViewFinance: true,
    };
    expect(hasClinicPermission('STAFF', doctor, 'RECORD_TREATMENTS')).toBe(true);
    expect(hasClinicPermission('STAFF', doctor, 'EDIT_PRICES')).toBe(false);

    // Active Secretary (cannot edit prices, manage staff, or record clinical treatments)
    const secretary = {
      role: 'SECRETARY',
      active: true,
      canEditPrices: false,
      canManageStaff: false,
      canViewFinance: true,
    };
    expect(hasClinicPermission('STAFF', secretary, 'EDIT_PRICES')).toBe(false);
    expect(hasClinicPermission('STAFF', secretary, 'MANAGE_STAFF')).toBe(false);
    expect(hasClinicPermission('STAFF', secretary, 'VIEW_FINANCE')).toBe(true);
    expect(hasClinicPermission('STAFF', secretary, 'RECORD_TREATMENTS')).toBe(false);

    // Deactivated staff member is denied everything even if role/flags were true
    const deactivated = {
      role: 'DOCTOR',
      active: false,
      canEditPrices: true,
      canManageStaff: true,
      canViewFinance: true,
    };
    expect(hasClinicPermission('STAFF', deactivated, 'EDIT_PRICES')).toBe(false);
    expect(hasClinicPermission('STAFF', deactivated, 'MANAGE_STAFF')).toBe(false);
    expect(hasClinicPermission('STAFF', deactivated, 'VIEW_FINANCE')).toBe(false);
    expect(hasClinicPermission('STAFF', deactivated, 'RECORD_TREATMENTS')).toBe(false);
  });
});
