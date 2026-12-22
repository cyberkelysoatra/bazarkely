/**
 * NAVY-CC-04: what the signed-in account may still do about its own referral.
 * One answer of navy_my_referral() per account, kept in memory for the session: opening
 * the account menu again never sends another request. A failed read is not kept.
 */
import { useSyncExternalStore } from 'react';
import { supabase, withTimeout } from '../../../lib/supabase';

// The generated Database type does not know the navy_* functions yet.
const db = supabase as any;

export interface MyReferral {
  hasReferrer: boolean;
  referrerName: string | null;
  canAddUntil: string | null;
}

interface ReferralState {
  userId: string | null;
  /** null = not known (not asked yet, offline or failed). */
  referral: MyReferral | null;
}

let state: ReferralState = { userId: null, referral: null };
let inFlight: { userId: string; promise: Promise<MyReferral | null> } | null = null;
// Bumped by every new read and by a reset: an answer from an older turn is not kept.
let turn = 0;
const listeners = new Set<() => void>();

function set(next: ReferralState) {
  state = next;
  listeners.forEach((l) => l());
}

export function useMyReferral(): ReferralState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state
  );
}

/** Forget the answer (a referral was just recorded or refused): the next load asks again. */
export function resetMyReferral() {
  turn += 1;
  inFlight = null;
  set({ userId: null, referral: null });
}

/** Read once per account and session. Resolves to null when unknown (offline, failure). */
export function loadMyReferral(userId: string): Promise<MyReferral | null> {
  if (!userId) return Promise.resolve(null);
  if (state.userId === userId && state.referral) return Promise.resolve(state.referral);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve(null);
  if (inFlight?.userId === userId) return inFlight.promise;
  const mine = ++turn;
  const promise = (async (): Promise<MyReferral | null> => {
    try {
      const { data, error } = (await withTimeout(db.rpc('navy_my_referral') as Promise<any>, 6000, 'navy-my-referral')) as any;
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : null;
      if (!row || typeof row.has_referrer !== 'boolean') return null;
      const referral: MyReferral = {
        hasReferrer: row.has_referrer,
        referrerName: row.referrer_name ?? null,
        canAddUntil: row.can_add_until ?? null,
      };
      // Superseded meanwhile (other account, or a referral just recorded): not kept.
      if (mine === turn) set({ userId, referral });
      return referral;
    } catch (err) {
      console.warn('⚠️ [navy] referral read deferred:', (err as any)?.message ?? err);
      return null;
    } finally {
      if (mine === turn) inFlight = null;
    }
  })();
  inFlight = { userId, promise };
  return promise;
}
