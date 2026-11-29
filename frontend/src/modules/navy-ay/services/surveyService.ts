/**
 * NAVY ay - "Relevé d'occupation" (NAVY-CC-01), administrator only. Offline-first.
 *
 * - Access: public.navy_is_admin() asked to the server (withTimeout), answer kept in
 *   NavyAyDB.kv (`<user>:navyIsAdmin`, same pattern as isOperator), so the survey opens
 *   offline once the server has said yes on this phone. NO survey row is read or written
 *   on the phone or the server for an account the server has not confirmed as admin.
 * - Writes: every gesture (post, survey, count, cancellation, end, note) is written at once
 *   in NavyAyDB (v3) with an id created on the phone and `sync: 'pending'`, then sent by
 *   batch to navy_survey_push (idempotent by id: a replay after a timeout never creates a
 *   duplicate). A row becomes 'sent' only if it did not change while it was on its way
 *   (`rev`). A timeout is NOT a failure: the row stays pending and is sent again.
 * - Reads: navy_survey_pull(since) brings back the rows changed on the server (another
 *   phone, a first install); a row still pending on this phone keeps its local version.
 * Never uses supabase.auth.getUser() (network call, fails offline).
 */
import { useSyncExternalStore } from 'react';
import { supabase, withTimeout } from '../../../lib/supabase';
import { navyDb } from '../db/navyDb';
import type { FreeSeats, SurveyCountLocal, SurveyPostLocal, SurveySessionLocal, SurveySync } from '../types/survey';
import { choosePosition, type Fix } from '../utils/surveyRules';

const db = supabase as any;

const kvKey = (userId: string, name: string) => `${userId}:${name}`;
const ADMIN_KEY = 'navyIsAdmin';
const PULL_KEY = 'surveyPullAt';
const COUNTS_PER_PUSH = 500;
/** Overlap of the incremental pull (a push committed just after the previous pull). */
const PULL_OVERLAP_MS = 60_000;

function online(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine;
}

function errText(err: unknown): string {
  if (!err) return 'Erreur inconnue';
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && 'message' in (err as any)) return String((err as any).message);
  return String(err);
}

// ------------------------------------------------------------------ store

export interface SurveyState {
  userId: string | null;
  /** Server answer (now or kept from an earlier one); null = never confirmed. */
  isAdmin: boolean | null;
  /** The server answered during THIS session. */
  adminChecked: boolean;
  adminChecking: boolean;
  /** Last check failed (network): the guard offers to retry instead of refusing. */
  adminFailed: boolean;
  loaded: boolean;
  posts: SurveyPostLocal[];
  sessions: SurveySessionLocal[];
  counts: SurveyCountLocal[];
  syncing: boolean;
  lastSyncAt: number | null;
  lastSyncError: string | null;
}

const initial: SurveyState = {
  userId: null,
  isAdmin: null,
  adminChecked: false,
  adminChecking: false,
  adminFailed: false,
  loaded: false,
  posts: [],
  sessions: [],
  counts: [],
  syncing: false,
  lastSyncAt: null,
  lastSyncError: null,
};

let state: SurveyState = initial;
const listeners = new Set<() => void>();

function set(next: Partial<SurveyState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function getSurvey(): SurveyState {
  return state;
}

export function useSurvey(): SurveyState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state
  );
}

/** Test hook (component tests): put the store in a given state. */
export function __setSurveyStateForTests(next: Partial<SurveyState>) {
  set(next);
}

// ------------------------------------------------------------------ access

/** Read the access kept on the phone, then ask the server (online). */
export async function initSurvey(userId: string): Promise<void> {
  if (state.userId !== userId) state = { ...initial, userId };
  try {
    const kept = await navyDb.kv.get(kvKey(userId, ADMIN_KEY));
    if (state.userId !== userId) return;
    const cached = typeof kept?.value === 'boolean' ? (kept.value as boolean) : null;
    set({ isAdmin: state.adminChecked ? state.isAdmin : cached, adminChecking: online() && !state.adminChecked });
    if (cached === true) await loadSurveyLocal(userId);
  } catch (err) {
    console.warn('⚠️ [navy-survey] local access unreadable:', errText(err));
  }
  if (online()) await refreshSurveyAdmin(userId);
  else set({ adminChecking: false });
}

let adminInFlight: Promise<void> | null = null;

export function refreshSurveyAdmin(userId: string): Promise<void> {
  if (!userId || !online()) {
    set({ adminChecking: false });
    return Promise.resolve();
  }
  if (adminInFlight) return adminInFlight;
  adminInFlight = (async () => {
    set({ adminChecking: true, adminFailed: false });
    try {
      const { data, error } = (await withTimeout(db.rpc('navy_is_admin') as Promise<any>, 6000, 'navy-is-admin')) as any;
      if (error) throw error;
      if (typeof data !== 'boolean') throw new Error('navy_is_admin: unexpected answer');
      if (state.userId !== userId) return;
      await navyDb.kv.put({ key: kvKey(userId, ADMIN_KEY), value: data });
      set({ isAdmin: data, adminChecked: true });
      if (data) {
        await loadSurveyLocal(userId);
        void syncSurvey(userId);
      }
    } catch (err) {
      console.warn('⚠️ [navy-survey] admin check deferred:', errText(err));
      set({ adminFailed: true });
    } finally {
      set({ adminChecking: false });
      adminInFlight = null;
    }
  })();
  return adminInFlight;
}

function assertAdmin(userId: string) {
  if (!userId || state.userId !== userId || state.isAdmin !== true) {
    throw new Error('Relevé d’occupation réservé à l’administrateur');
  }
}

// ------------------------------------------------------------------ local data

export async function loadSurveyLocal(userId: string): Promise<void> {
  const [posts, sessions, counts] = await Promise.all([
    navyDb.surveyPosts.toArray(),
    navyDb.surveySessions.toArray(),
    navyDb.surveyCounts.toArray(),
  ]);
  if (state.userId !== userId) return;
  const mine = <T extends { ownerUserId: string }>(rows: T[]) => rows.filter((r) => r.ownerUserId === userId);
  set({ posts: mine(posts), sessions: mine(sessions), counts: mine(counts), loaded: true });
}

function upsertInState<K extends 'posts' | 'sessions' | 'counts'>(key: K, row: SurveyState[K][number]) {
  const list = state[key] as { id: string }[];
  const i = list.findIndex((r) => r.id === (row as { id: string }).id);
  const next = i >= 0 ? [...list.slice(0, i), row, ...list.slice(i + 1)] : [...list, row];
  set({ [key]: next } as Partial<SurveyState>);
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync(userId: string) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void syncSurvey(userId);
  }, 800);
}

/** The open survey of this phone (the most recent one when several are open). */
export function openSession(s: Pick<SurveyState, 'sessions'> = state): SurveySessionLocal | null {
  const open = s.sessions.filter((x) => !x.endedAt).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return open[0] ?? null;
}

export async function createPost(userId: string, name: string, lat: number, lng: number): Promise<SurveyPostLocal> {
  assertAdmin(userId);
  const row: SurveyPostLocal = {
    id: crypto.randomUUID(),
    name: name.trim().slice(0, 60),
    lat,
    lng,
    createdAt: new Date().toISOString(),
    ownerUserId: userId,
    sync: 'pending',
    rev: 1,
  };
  await navyDb.surveyPosts.put(row);
  upsertInState('posts', row);
  scheduleSync(userId);
  return row;
}

export async function startSession(userId: string, postId: string, dirA: string, dirB: string): Promise<SurveySessionLocal> {
  assertAdmin(userId);
  const already = openSession();
  if (already) return already;
  const row: SurveySessionLocal = {
    id: crypto.randomUUID(),
    postId,
    startedAt: new Date().toISOString(),
    endedAt: null,
    dirA: dirA.trim().slice(0, 40) || 'Sens 1',
    dirB: dirB.trim().slice(0, 40) || 'Sens 2',
    note: null,
    ownerUserId: userId,
    sync: 'pending',
    rev: 1,
  };
  await navyDb.surveySessions.put(row);
  upsertInState('sessions', row);
  scheduleSync(userId);
  return row;
}

async function patchSession(userId: string, id: string, patch: Partial<SurveySessionLocal>): Promise<SurveySessionLocal | null> {
  assertAdmin(userId);
  const cur = await navyDb.surveySessions.get(id);
  if (!cur || cur.ownerUserId !== userId) return null;
  const row: SurveySessionLocal = { ...cur, ...patch, sync: 'pending', rev: cur.rev + 1, rejectReason: null };
  await navyDb.surveySessions.put(row);
  upsertInState('sessions', row);
  scheduleSync(userId);
  return row;
}

export function endSession(userId: string, id: string) {
  return patchSession(userId, id, { endedAt: new Date().toISOString() });
}

/** "Reprendre le pointage": the same survey is open again. */
export function resumeSession(userId: string, id: string) {
  const other = openSession();
  if (other && other.id !== id) return Promise.resolve(other);
  return patchSession(userId, id, { endedAt: null });
}

export function saveSessionNote(userId: string, id: string, note: string) {
  const clean = note.trim().slice(0, 200);
  return patchSession(userId, id, { note: clean || null });
}

/** One bajaj: written on the phone at once (the screen confirms right after). */
export async function tapCount(
  userId: string,
  session: SurveySessionLocal,
  post: SurveyPostLocal,
  freeSeats: FreeSeats,
  direction: 0 | 1,
  fix: Fix | null,
  nowMs = Date.now()
): Promise<SurveyCountLocal> {
  assertAdmin(userId);
  const pos = choosePosition(fix, post, nowMs);
  const row: SurveyCountLocal = {
    id: crypto.randomUUID(),
    sessionId: session.id,
    postId: post.id,
    tappedAt: new Date(nowMs).toISOString(),
    lat: pos.lat,
    lng: pos.lng,
    accuracyM: pos.accuracyM,
    freeSeats,
    direction,
    approx: pos.approx,
    voidedAt: null,
    ownerUserId: userId,
    sync: 'pending',
    rev: 1,
  };
  await navyDb.surveyCounts.put(row);
  upsertInState('counts', row);
  scheduleSync(userId);
  return row;
}

/** "Annuler": marked cancelled (out of every total), never deleted. */
export async function voidCount(userId: string, id: string): Promise<void> {
  assertAdmin(userId);
  const cur = await navyDb.surveyCounts.get(id);
  if (!cur || cur.ownerUserId !== userId || cur.voidedAt) return;
  const row: SurveyCountLocal = { ...cur, voidedAt: new Date().toISOString(), sync: 'pending', rev: cur.rev + 1, rejectReason: null };
  await navyDb.surveyCounts.put(row);
  upsertInState('counts', row);
  scheduleSync(userId);
}

// ------------------------------------------------------------------ sync

const postPayload = (p: SurveyPostLocal) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng });
const sessionPayload = (s: SurveySessionLocal) => ({
  id: s.id,
  post_id: s.postId,
  started_at: s.startedAt,
  ended_at: s.endedAt,
  dir_a: s.dirA,
  dir_b: s.dirB,
  note: s.note,
});
const countPayload = (c: SurveyCountLocal) => ({
  id: c.id,
  session_id: c.sessionId,
  post_id: c.postId,
  tapped_at: c.tappedAt,
  lat: c.lat,
  lng: c.lng,
  accuracy_m: c.accuracyM,
  free_seats: c.freeSeats,
  direction: c.direction,
  approx: c.approx,
  voided_at: c.voidedAt,
});

interface PushResult {
  accepted: { posts: string[]; sessions: string[]; counts: string[] };
  rejected: { kind: 'post' | 'session' | 'count'; id: string; reason: string }[];
}

async function markAfterPush(
  table: typeof navyDb.surveyPosts | typeof navyDb.surveySessions | typeof navyDb.surveyCounts,
  sent: { id: string; rev: number }[],
  accepted: string[],
  rejected: Map<string, string>
) {
  const ok = new Set(accepted);
  await navyDb.transaction('rw', table, async () => {
    for (const s of sent) {
      const cur = (await table.get(s.id)) as { rev: number } | undefined;
      // Changed while on its way: stays pending, the new version goes next time.
      if (!cur || cur.rev !== s.rev) continue;
      let sync: SurveySync | null = null;
      let reason: string | null = null;
      if (ok.has(s.id)) sync = 'sent';
      else if (rejected.has(s.id)) {
        sync = 'rejected';
        reason = rejected.get(s.id) ?? null;
      }
      if (sync) await (table as any).update(s.id, { sync, rejectReason: reason });
    }
  });
}

let syncInFlight: Promise<void> | null = null;

/** Send what is pending, then bring back what changed on the server. */
export function syncSurvey(userId: string): Promise<void> {
  if (!userId || state.userId !== userId || state.isAdmin !== true || !online()) return Promise.resolve();
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    set({ syncing: true });
    try {
      // 1. Push (posts and surveys first: counts refer to them).
      for (let round = 0; round < 50; round++) {
        const [posts, sessions, counts] = await Promise.all([
          navyDb.surveyPosts.filter((r) => r.ownerUserId === userId && r.sync === 'pending').toArray(),
          navyDb.surveySessions.filter((r) => r.ownerUserId === userId && r.sync === 'pending').toArray(),
          navyDb.surveyCounts.filter((r) => r.ownerUserId === userId && r.sync === 'pending').toArray(),
        ]);
        if (!posts.length && !sessions.length && !counts.length) break;
        const batchPosts = posts.slice(0, 100);
        const batchSessions = sessions.slice(0, 100);
        const batchCounts = counts.sort((a, b) => Date.parse(a.tappedAt) - Date.parse(b.tappedAt)).slice(0, COUNTS_PER_PUSH);
        const { data, error } = (await withTimeout(
          db.rpc('navy_survey_push', {
            p_posts: batchPosts.map(postPayload),
            p_sessions: batchSessions.map(sessionPayload),
            p_counts: batchCounts.map(countPayload),
          }) as Promise<any>,
          20000,
          'navy-survey-push'
        )) as any;
        if (error) throw error;
        const res = data as PushResult;
        const rej = (kind: string) => new Map(res.rejected.filter((r) => r.kind === kind).map((r) => [r.id, r.reason]));
        if (res.rejected.length) console.warn('⚠️ [navy-survey] rows refused by the server:', res.rejected);
        await markAfterPush(navyDb.surveyPosts, batchPosts, res.accepted.posts, rej('post'));
        await markAfterPush(navyDb.surveySessions, batchSessions, res.accepted.sessions, rej('session'));
        await markAfterPush(navyDb.surveyCounts, batchCounts, res.accepted.counts, rej('count'));
      }

      // 2. Pull what changed since the last pull.
      const sinceKv = await navyDb.kv.get(kvKey(userId, PULL_KEY));
      const since = typeof sinceKv?.value === 'string' ? (sinceKv.value as string) : null;
      const { data, error } = (await withTimeout(db.rpc('navy_survey_pull', { p_since: since }) as Promise<any>, 20000, 'navy-survey-pull')) as any;
      if (error) throw error;
      await applyPull(userId, data);

      await loadSurveyLocal(userId);
      set({ lastSyncAt: Date.now(), lastSyncError: null });
    } catch (err) {
      console.warn('⚠️ [navy-survey] sync deferred:', errText(err));
      await loadSurveyLocal(userId).catch(() => undefined);
      set({ lastSyncError: errText(err) });
    } finally {
      set({ syncing: false });
      syncInFlight = null;
    }
  })();
  return syncInFlight;
}

async function applyPull(userId: string, data: any) {
  const posts = (data?.posts ?? []) as any[];
  const sessions = (data?.sessions ?? []) as any[];
  const counts = (data?.counts ?? []) as any[];
  await navyDb.transaction('rw', navyDb.surveyPosts, navyDb.surveySessions, navyDb.surveyCounts, navyDb.kv, async () => {
    const keep = async <T extends { sync: SurveySync; rev: number; ownerUserId: string }>(table: any, id: string): Promise<T | undefined> => table.get(id);
    for (const p of posts) {
      const cur = await keep<SurveyPostLocal>(navyDb.surveyPosts, p.id);
      if (cur && cur.sync !== 'sent') continue;
      await navyDb.surveyPosts.put({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, createdAt: p.created_at, ownerUserId: userId, sync: 'sent', rev: cur?.rev ?? 0 });
    }
    for (const s of sessions) {
      const cur = await keep<SurveySessionLocal>(navyDb.surveySessions, s.id);
      if (cur && cur.sync !== 'sent') continue;
      await navyDb.surveySessions.put({
        id: s.id,
        postId: s.post_id,
        startedAt: s.started_at,
        endedAt: s.ended_at ?? null,
        dirA: s.dir_a,
        dirB: s.dir_b,
        note: s.note ?? null,
        ownerUserId: userId,
        sync: 'sent',
        rev: cur?.rev ?? 0,
      });
    }
    for (const c of counts) {
      const cur = await keep<SurveyCountLocal>(navyDb.surveyCounts, c.id);
      if (cur && cur.sync !== 'sent') continue;
      await navyDb.surveyCounts.put({
        id: c.id,
        sessionId: c.session_id,
        postId: c.post_id,
        tappedAt: c.tapped_at,
        lat: c.lat ?? null,
        lng: c.lng ?? null,
        accuracyM: c.accuracy_m ?? null,
        freeSeats: c.free_seats,
        direction: c.direction,
        approx: !!c.approx,
        voidedAt: c.voided_at ?? null,
        ownerUserId: userId,
        sync: 'sent',
        rev: cur?.rev ?? 0,
      });
    }
    if (typeof data?.server_time === 'string') {
      await navyDb.kv.put({ key: kvKey(userId, PULL_KEY), value: new Date(Date.parse(data.server_time) - PULL_OVERLAP_MS).toISOString() });
    }
  });
}

/** Rows still waiting for the server (or refused for good). */
export function pendingCounts(s: Pick<SurveyState, 'posts' | 'sessions' | 'counts'> = state) {
  const all = [...s.posts, ...s.sessions, ...s.counts];
  return { pending: all.filter((r) => r.sync === 'pending').length, rejected: all.filter((r) => r.sync === 'rejected').length };
}
