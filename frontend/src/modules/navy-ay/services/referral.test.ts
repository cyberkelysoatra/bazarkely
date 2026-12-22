import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../../lib/supabase', () => ({ supabase: { rpc }, withTimeout: (p: Promise<unknown>) => p }));
vi.mock('../db/navyDb', () => ({ navyDb: {} }));
vi.mock('./driverService', () => ({ flushDriverStatus: vi.fn() }));

import { recordPendingReferral, rememberReferrer, submitReferrer } from './partnerService';
import { loadMyReferral, resetMyReferral } from './referralService';

const KEY = 'navy_referrer_partner_id';
const ID = '27db5cf5-b2ca-4109-8cef-c90a2d9cc4f6';
const USER = '11111111-1111-4111-8111-111111111111';
const store = new Map<string, string>();
const mineRow = (has: boolean) => ({ data: [{ has_referrer: has, referrer_name: has ? 'Épicerie A' : null, can_add_until: has ? null : '2099-01-01T00:00:00Z' }], error: null });
const calls = (name: string) => rpc.mock.calls.filter((c) => c[0] === name).length;

beforeEach(() => {
  store.clear();
  rpc.mockReset();
  resetMyReferral();
  vi.mocked(localStorage.getItem).mockImplementation((k) => store.get(k) ?? null);
  vi.mocked(localStorage.setItem).mockImplementation((k, v) => void store.set(k, v));
  vi.mocked(localStorage.removeItem).mockImplementation((k) => void store.delete(k));
});

describe('recordPendingReferral: when the key is forgotten', () => {
  it.each([true, false])('server answer %s: forgotten', async (data) => {
    rememberReferrer(ID);
    rpc.mockResolvedValue({ data, error: null });
    await recordPendingReferral();
    expect(rpc).toHaveBeenCalledWith('navy_record_referral', { p_referrer_partner_id: ID });
    expect(store.has(KEY)).toBe(false);
  });
  it('network failure: kept, sent again at the next refresh', async () => {
    rememberReferrer(ID);
    rpc.mockRejectedValueOnce(new Error('Failed to fetch'));
    await recordPendingReferral();
    expect(store.get(KEY)).toBe(ID);
    rpc.mockResolvedValue({ data: true, error: null });
    await recordPendingReferral();
    expect(store.has(KEY)).toBe(false);
  });
  it('network failure reported as an error answer: kept', async () => {
    rememberReferrer(ID);
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } });
    await recordPendingReferral();
    expect(store.get(KEY)).toBe(ID);
  });
  it('nothing remembered: no request', async () => {
    await recordPendingReferral();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('loadMyReferral: one request per session', () => {
  it('keeps the answer', async () => {
    rpc.mockResolvedValue(mineRow(false));
    await Promise.all([loadMyReferral(USER), loadMyReferral(USER)]);
    await loadMyReferral(USER);
    expect(calls('navy_my_referral')).toBe(1);
  });
  it('a failure is not kept', async () => {
    rpc.mockRejectedValueOnce(new Error('timeout'));
    expect(await loadMyReferral(USER)).toBeNull();
    rpc.mockResolvedValue(mineRow(true));
    expect((await loadMyReferral(USER))?.hasReferrer).toBe(true);
  });
  it('another account asks again', async () => {
    rpc.mockResolvedValue(mineRow(false));
    await loadMyReferral(USER);
    await loadMyReferral('22222222-2222-4222-8222-222222222222');
    expect(calls('navy_my_referral')).toBe(2);
  });
});

describe('submitReferrer', () => {
  const server = (record: () => Promise<unknown>, has: boolean) =>
    rpc.mockImplementation((name: string) => (name === 'navy_record_referral' ? record() : Promise.resolve(mineRow(has))));
  it('recorded, with the name', async () => {
    server(() => Promise.resolve({ data: true, error: null }), true);
    expect(await submitReferrer(USER, ID)).toEqual({ kind: 'recorded', name: 'Épicerie A' });
  });
  it('refused', async () => {
    server(() => Promise.resolve({ data: false, error: null }), false);
    expect(await submitReferrer(USER, ID)).toEqual({ kind: 'refused' });
  });
  it('timeout although recorded: success, read back from the server', async () => {
    server(() => Promise.reject(new Error('timeout')), true);
    expect(await submitReferrer(USER, ID)).toEqual({ kind: 'recorded', name: 'Épicerie A' });
  });
  it('no answer and nothing recorded: failed', async () => {
    server(() => Promise.reject(new Error('timeout')), false);
    expect(await submitReferrer(USER, ID)).toEqual({ kind: 'failed' });
  });
});
