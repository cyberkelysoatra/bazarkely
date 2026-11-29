/**
 * NAVY ay - "Relevé d'occupation" (NAVY-CC-01): pure rules, tested in surveyRules.test.ts.
 *
 * - Time in Madagascar (Indian/Antananarivo = UTC+3 all year, no daylight saving): days,
 *   hours and slots never depend on the phone's own time zone.
 * - Slots: morning 6 h to 10 h, midday 10 h to 15 h, evening 15 h to 20 h, whole day.
 * - Passages per hour of a post = valid counts of the slot / hours really covered by the
 *   surveys of that post on that slot (overlapping surveys counted once).
 * - "Probant" = at least 20 valid counts on the post and the slot shown (decision Q1).
 * - Trip between two posts = the smaller of the two rates (prudent estimate).
 * - Position of a count: the last GPS fix when it is younger than 15 s and precise to 50 m
 *   or better, otherwise the post's position, marked approximate.
 */
import type { FreeSeats, SurveyCountLocal, SurveyPostLocal, SurveySessionLocal } from '../types/survey';

export const MG_OFFSET_MS = 3 * 3600 * 1000;
export const PROBANT_MIN = 20;
export const UNDO_MS = 8000;
export const FIX_MAX_AGE_MS = 15000;
export const FIX_MAX_ACCURACY_M = 50;
/** An open survey older than this is flagged as forgotten at the survey home. */
export const FORGOTTEN_OPEN_MS = 4 * 3600 * 1000;

export type SurveySlot = 'all' | 'matin' | 'midi' | 'soir';

export const SLOTS: Record<SurveySlot, { from: number; to: number; label: string; short: string }> = {
  all: { from: 0, to: 24, label: 'Toute la journée', short: 'Journée' },
  matin: { from: 6, to: 10, label: 'Matin 6 h à 10 h', short: 'Matin' },
  midi: { from: 10, to: 15, label: 'Midi 10 h à 15 h', short: 'Midi' },
  soir: { from: 15, to: 20, label: 'Soir 15 h à 20 h', short: 'Soir' },
};
export const SLOT_ORDER: SurveySlot[] = ['matin', 'midi', 'soir', 'all'];

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
const ms = (iso: string | number) => (typeof iso === 'number' ? iso : Date.parse(iso));

/** Madagascar clock of an instant. */
export function mgParts(t: string | number): { y: number; mo: number; d: number; h: number; mi: number; s: number; dayStartMs: number } {
  const x = new Date(ms(t) + MG_OFFSET_MS);
  const y = x.getUTCFullYear();
  const mo = x.getUTCMonth() + 1;
  const d = x.getUTCDate();
  return { y, mo, d, h: x.getUTCHours(), mi: x.getUTCMinutes(), s: x.getUTCSeconds(), dayStartMs: Date.UTC(y, mo - 1, d) - MG_OFFSET_MS };
}

/** Hour of the day in Madagascar, with minutes as a fraction (05:59 = 5.98). */
export function mgHour(t: string | number): number {
  const p = mgParts(t);
  return p.h + p.mi / 60 + p.s / 3600;
}

export const mgDate = (t: string | number) => {
  const p = mgParts(t);
  return `${pad(p.d)}/${pad(p.mo)}/${p.y}`;
};
export const mgTime = (t: string | number) => {
  const p = mgParts(t);
  return `${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`;
};
export const mgHm = (t: string | number) => {
  const p = mgParts(t);
  return `${pad(p.h)}:${pad(p.mi)}`;
};
export const mgDayKey = (t: string | number) => {
  const p = mgParts(t);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
};

export function inSlot(t: string | number, slot: SurveySlot): boolean {
  const h = mgHour(t);
  const s = SLOTS[slot];
  return h >= s.from && h < s.to;
}

/** Valid = not cancelled. */
export const isValid = (c: Pick<SurveyCountLocal, 'voidedAt'>) => !c.voidedAt;

/** Union length (hours) of [start, end] intervals in ms. */
function unionHours(intervals: [number, number][]): number {
  const list = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const [a, b] of list) {
    if (!cur || a > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [a, b];
    } else cur[1] = Math.max(cur[1], b);
  }
  if (cur) total += cur[1] - cur[0];
  return total / 3600000;
}

/** Hours of survey really covered on a slot (open surveys count up to `nowMs`). */
export function coveredHours(
  sessions: Pick<SurveySessionLocal, 'startedAt' | 'endedAt'>[],
  slot: SurveySlot,
  nowMs: number
): number {
  const s = SLOTS[slot];
  const parts: [number, number][] = [];
  for (const x of sessions) {
    const a = ms(x.startedAt);
    const b = x.endedAt ? ms(x.endedAt) : Math.max(a, nowMs);
    // A survey may run over midnight: every Madagascar day it touches.
    for (let day = mgParts(a).dayStartMs; day < b; day += 86400000) {
      parts.push([Math.max(a, day + s.from * 3600000), Math.min(b, day + s.to * 3600000)]);
    }
  }
  return unionHours(parts);
}

/** Under one minute of survey a rate means nothing (5 taps in 30 s = 600 per hour): unknown. */
export const MIN_RATE_HOURS = 1 / 60;

export function rate(n: number, hours: number): number | null {
  return hours >= MIN_RATE_HOURS ? n / hours : null;
}

export function meanFree(values: number[]): number | null {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

/** Share of full bajajs (0 free seat), 0 to 1. */
export function fullShare(values: number[]): number | null {
  return values.length ? values.filter((v) => v === 0).length / values.length : null;
}

export function distribution(values: number[]): [number, number, number, number] {
  const d: [number, number, number, number] = [0, 0, 0, 0];
  for (const v of values) if (v >= 0 && v <= 3) d[v] += 1;
  return d;
}

export function probantLabel(n: number, min = PROBANT_MIN): { probant: boolean; label: string } {
  return n >= min ? { probant: true, label: 'Probant' } : { probant: false, label: `À compléter (${n} sur ${min})` };
}

export interface PostStats {
  n: number;
  hours: number;
  rate: number | null;
  mean: number | null;
  fullShare: number | null;
  dist: [number, number, number, number];
  /** Madagascar hour (0-23) -> counts. */
  byHour: Record<number, number>;
  probant: boolean;
  probantLabel: string;
}

export function postStats(
  postId: string,
  counts: Pick<SurveyCountLocal, 'postId' | 'tappedAt' | 'freeSeats' | 'voidedAt'>[],
  sessions: Pick<SurveySessionLocal, 'postId' | 'startedAt' | 'endedAt'>[],
  slot: SurveySlot,
  nowMs: number
): PostStats {
  const mine = counts.filter((c) => c.postId === postId && isValid(c) && inSlot(c.tappedAt, slot));
  const values = mine.map((c) => c.freeSeats);
  const hours = coveredHours(sessions.filter((s) => s.postId === postId), slot, nowMs);
  const byHour: Record<number, number> = {};
  for (const c of mine) {
    const h = mgParts(c.tappedAt).h;
    byHour[h] = (byHour[h] ?? 0) + 1;
  }
  const p = probantLabel(mine.length);
  return { n: mine.length, hours, rate: rate(mine.length, hours), mean: meanFree(values), fullShare: fullShare(values), dist: distribution(values), byHour, probant: p.probant, probantLabel: p.label };
}

/** Summary of one survey (end screen): passages per hour over its own duration. */
export function sessionSummary(
  session: Pick<SurveySessionLocal, 'id' | 'startedAt' | 'endedAt'>,
  counts: Pick<SurveyCountLocal, 'sessionId' | 'freeSeats' | 'voidedAt'>[],
  nowMs: number
) {
  const values = counts.filter((c) => c.sessionId === session.id && isValid(c)).map((c) => c.freeSeats);
  const end = session.endedAt ? ms(session.endedAt) : nowMs;
  const hours = Math.max(0, (end - ms(session.startedAt)) / 3600000);
  return { n: values.length, hours, rate: rate(values.length, hours), fullShare: fullShare(values), mean: meanFree(values), dist: distribution(values) };
}

/** Trip between two posts: the smaller of the two rates; null when one is unknown. */
export function tripRate(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  return Math.min(a, b);
}

/** Pastille colour of a mean of free seats (red = full, green = empty), same scale as the prototype. */
export function meanColor(mean: number | null): string {
  if (mean === null) return '#9A968A';
  if (mean < 1) return '#C8452F';
  if (mean < 1.7) return '#E07B2C';
  if (mean < 2.3) return '#C9A100';
  return '#2E9E5B';
}

/** Pastille radius (px): grows with the number of counts, 12 to 30. */
export function pointRadius(n: number): number {
  return n ? Math.min(30, 12 + n / 28) : 12;
}

/** French number with one decimal ("1,8"). */
export function fr1(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '…';
  return (Math.round(x * 10) / 10).toString().replace('.', ',');
}

export function pct(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '…';
  return `${Math.round(x * 100)} %`;
}

// ------------------------------------------------------------------ position of a count

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  /** Time of the fix (ms). */
  at: number;
}

export function isUsableFix(fix: Fix | null | undefined, nowMs: number): fix is Fix {
  return !!fix && nowMs - fix.at < FIX_MAX_AGE_MS && fix.accuracy <= FIX_MAX_ACCURACY_M;
}

export function choosePosition(
  fix: Fix | null | undefined,
  post: Pick<SurveyPostLocal, 'lat' | 'lng'>,
  nowMs: number
): { lat: number; lng: number; accuracyM: number | null; approx: boolean } {
  if (isUsableFix(fix, nowMs)) return { lat: fix.lat, lng: fix.lng, accuracyM: Math.round(fix.accuracy), approx: false };
  return { lat: post.lat, lng: post.lng, accuracyM: null, approx: true };
}

/** Distance in metres (haversine). */
export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `à ${Math.round(m)} m` : `à ${fr1(m / 1000)} km`;
}

/** Nosy Be frame accepted by the server for a post (same bounds as the NAVY map). */
export function inNosyBe(lat: number, lng: number): boolean {
  return lat >= -13.75 && lat <= -12.95 && lng >= 47.85 && lng <= 48.7;
}

// ------------------------------------------------------------------ labels

export function freeLabel(f: FreeSeats | number): string {
  return f === 0 ? 'plein' : f === 3 ? 'vide' : f === 1 ? '1 libre' : `${f} libres`;
}

export function freeLong(f: FreeSeats | number): string {
  return f === 0 ? '0 place libre (plein)' : f === 1 ? '1 place libre' : f === 3 ? '3 places libres (vide)' : `${f} places libres`;
}

// ------------------------------------------------------------------ CSV export

export const CSV_HEADER = 'session;poste;sens;date;heure;lat;lng;precision_m;places_libres;approximatif';

function csvField(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One line per valid count, in time order, Madagascar date and time. */
export function buildCsv(
  counts: SurveyCountLocal[],
  sessions: Pick<SurveySessionLocal, 'id' | 'dirA' | 'dirB'>[],
  posts: Pick<SurveyPostLocal, 'id' | 'name'>[]
): string {
  const sById = new Map(sessions.map((s) => [s.id, s]));
  const pById = new Map(posts.map((p) => [p.id, p]));
  const lines = [CSV_HEADER];
  for (const c of counts.filter(isValid).sort((a, b) => ms(a.tappedAt) - ms(b.tappedAt))) {
    const s = sById.get(c.sessionId);
    lines.push(
      [
        csvField(c.sessionId),
        csvField(pById.get(c.postId)?.name ?? c.postId),
        csvField(s ? (c.direction === 0 ? s.dirA : s.dirB) : c.direction),
        mgDate(c.tappedAt),
        mgTime(c.tappedAt),
        c.lat === null ? '' : c.lat.toFixed(6),
        c.lng === null ? '' : c.lng.toFixed(6),
        c.accuracyM === null ? '' : String(Math.round(c.accuracyM)),
        String(c.freeSeats),
        c.approx ? '1' : '0',
      ].join(';')
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function csvFileName(nowMs: number): string {
  const p = mgParts(nowMs);
  return `releve-occupation-${p.y}${pad(p.mo)}${pad(p.d)}-${pad(p.h)}${pad(p.mi)}.csv`;
}
