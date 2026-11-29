import { describe, expect, it } from 'vitest';
import type { SurveyCountLocal } from '../types/survey';
import {
  buildCsv,
  choosePosition,
  coveredHours,
  CSV_HEADER,
  distribution,
  fr1,
  fullShare,
  inSlot,
  meanColor,
  meanFree,
  mgDate,
  mgHour,
  mgTime,
  postStats,
  probantLabel,
  rate as rateOf,
  sessionSummary,
  tripRate,
} from './surveyRules';

/** ISO instant of a Madagascar clock time (UTC+3). */
const mg = (day: string, hm: string) => new Date(`${day}T${hm}:00+03:00`).toISOString();
const DAY = '2026-12-03';

function count(id: string, tappedAt: string, freeSeats: 0 | 1 | 2 | 3, extra: Partial<SurveyCountLocal> = {}): SurveyCountLocal {
  return {
    id,
    sessionId: 's1',
    postId: 'p1',
    tappedAt,
    lat: -13.4,
    lng: 48.27,
    accuracyM: 8,
    freeSeats,
    direction: 0,
    approx: false,
    voidedAt: null,
    ownerUserId: 'u',
    sync: 'sent',
    rev: 1,
    ...extra,
  };
}

describe('Madagascar time and slots', () => {
  it('reads the hour in Madagascar whatever the phone time zone', () => {
    expect(mgHour(mg(DAY, '05:59'))).toBeCloseTo(5 + 59 / 60, 5);
    expect(mgDate(mg(DAY, '23:30'))).toBe('03/12/2026');
    expect(mgTime(mg(DAY, '07:05'))).toBe('07:05:00');
  });

  it('a count at 05:59 is not in "Matin", at 06:00 it is', () => {
    expect(inSlot(mg(DAY, '05:59'), 'matin')).toBe(false);
    expect(inSlot(mg(DAY, '06:00'), 'matin')).toBe(true);
    expect(inSlot(mg(DAY, '09:59'), 'matin')).toBe(true);
    expect(inSlot(mg(DAY, '10:00'), 'matin')).toBe(false);
    expect(inSlot(mg(DAY, '10:00'), 'midi')).toBe(true);
    expect(inSlot(mg(DAY, '15:00'), 'soir')).toBe(true);
    expect(inSlot(mg(DAY, '20:00'), 'soir')).toBe(false);
    expect(inSlot(mg(DAY, '21:00'), 'all')).toBe(true);
  });
});

describe('statistics', () => {
  it('12 valid counts over 1 h 30 of covered survey = 8 passages per hour', () => {
    const session = { id: 's1', postId: 'p1', startedAt: mg(DAY, '07:00'), endedAt: mg(DAY, '08:30') };
    // One every 7 minutes from 07:05 to 08:22.
    const counts = Array.from({ length: 12 }, (_, i) => count(`c${i}`, new Date(Date.parse(mg(DAY, '07:05')) + i * 7 * 60000).toISOString(), 2));
    // A cancelled count never counts.
    counts.push(count('void', mg(DAY, '07:02'), 0, { voidedAt: mg(DAY, '07:02') }));
    const st = postStats('p1', counts, [session], 'matin', Date.parse(mg(DAY, '12:00')));
    expect(st.hours).toBeCloseTo(1.5, 6);
    expect(st.n).toBe(12);
    expect(st.rate).toBeCloseTo(8, 6);
    const sum = sessionSummary(session, counts, Date.parse(mg(DAY, '12:00')));
    expect(sum.n).toBe(12);
    expect(sum.rate).toBeCloseTo(8, 6);
  });

  it('under one minute of survey the rate is unknown, not an absurd figure', () => {
    const session = { id: 's1', postId: 'p1', startedAt: mg(DAY, '07:00'), endedAt: new Date(Date.parse(mg(DAY, '07:00')) + 30000).toISOString() };
    const counts = [0, 1, 2, 3, 3].map((f, i) => count(`q${i}`, new Date(Date.parse(mg(DAY, '07:00')) + i * 5000).toISOString(), f as 0 | 1 | 2 | 3));
    expect(postStats('p1', counts, [session], 'all', Date.parse(mg(DAY, '12:00'))).rate).toBeNull();
    expect(sessionSummary(session, counts, Date.parse(mg(DAY, '12:00'))).rate).toBeNull();
    expect(rateOf(1, 1 / 60)).toBe(60);
  });

  it('covered hours: only the part of the survey inside the slot, overlaps counted once', () => {
    const now = Date.parse(mg(DAY, '20:00'));
    const a = { startedAt: mg(DAY, '09:00'), endedAt: mg(DAY, '11:00') };
    const b = { startedAt: mg(DAY, '09:30'), endedAt: mg(DAY, '10:30') };
    expect(coveredHours([a], 'matin', now)).toBeCloseTo(1, 6);
    expect(coveredHours([a], 'midi', now)).toBeCloseTo(1, 6);
    expect(coveredHours([a, b], 'all', now)).toBeCloseTo(2, 6);
    // An open survey counts up to now.
    expect(coveredHours([{ startedAt: mg(DAY, '16:00'), endedAt: null }], 'soir', Date.parse(mg(DAY, '17:30')))).toBeCloseTo(1.5, 6);
  });

  it('mean of free seats of [0,1,2,3,3] = 1,8', () => {
    expect(meanFree([0, 1, 2, 3, 3])).toBeCloseTo(1.8, 6);
    expect(fr1(meanFree([0, 1, 2, 3, 3]))).toBe('1,8');
    expect(meanFree([])).toBeNull();
  });

  it('share of full bajajs of [0,0,1,3] = 50 %', () => {
    expect(fullShare([0, 0, 1, 3])).toBe(0.5);
    expect(distribution([0, 0, 1, 3])).toEqual([2, 1, 0, 1]);
  });

  it('19 counts = "À compléter (19 sur 20)", 20 = "Probant"', () => {
    expect(probantLabel(19)).toEqual({ probant: false, label: 'À compléter (19 sur 20)' });
    expect(probantLabel(20)).toEqual({ probant: true, label: 'Probant' });
  });

  it('trip rate = the smaller of the two rates', () => {
    expect(tripRate(8, 5.5)).toBe(5.5);
    expect(tripRate(3, 12)).toBe(3);
    expect(tripRate(null, 4)).toBeNull();
  });

  it('pastille colour follows the mean (red full, green empty)', () => {
    expect(meanColor(0.4)).toBe('#C8452F');
    expect(meanColor(1.2)).toBe('#E07B2C');
    expect(meanColor(2)).toBe('#C9A100');
    expect(meanColor(2.8)).toBe('#2E9E5B');
    expect(meanColor(null)).toBe('#9A968A');
  });
});

describe('position of a count', () => {
  const post = { lat: -13.4054, lng: 48.2743 };
  const now = 1_000_000;
  it('uses the last fix when younger than 15 s and precise to 50 m', () => {
    expect(choosePosition({ lat: -13.41, lng: 48.28, accuracy: 8, at: now - 3000 }, post, now)).toEqual({ lat: -13.41, lng: 48.28, accuracyM: 8, approx: false });
    expect(choosePosition({ lat: -13.41, lng: 48.28, accuracy: 50, at: now - 14999 }, post, now).approx).toBe(false);
  });
  it('falls back on the post position, approximate, when the fix is weak, old or missing', () => {
    expect(choosePosition({ lat: -13.41, lng: 48.28, accuracy: 65, at: now - 1000 }, post, now)).toEqual({ ...post, accuracyM: null, approx: true });
    expect(choosePosition({ lat: -13.41, lng: 48.28, accuracy: 5, at: now - 15000 }, post, now).approx).toBe(true);
    expect(choosePosition(null, post, now)).toEqual({ ...post, accuracyM: null, approx: true });
  });
});

describe('CSV export', () => {
  it('has the agreed header, Madagascar time, no cancelled count', () => {
    const counts = [
      count('c2', mg(DAY, '07:10'), 3, { approx: true, accuracyM: null, direction: 1 }),
      count('c1', mg(DAY, '07:05'), 0),
      count('c3', mg(DAY, '07:20'), 1, { voidedAt: mg(DAY, '07:20') }),
    ];
    const csv = buildCsv(counts, [{ id: 's1', dirA: 'Vers Hell-Ville', dirB: 'Vers Madirokely' }], [{ id: 'p1', name: 'Marché; centre' }]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(CSV_HEADER);
    expect(CSV_HEADER).toBe('session;poste;sens;date;heure;lat;lng;precision_m;places_libres;approximatif');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('s1;"Marché; centre";Vers Hell-Ville;03/12/2026;07:05:00;-13.400000;48.270000;8;0;0');
    expect(lines[2]).toBe('s1;"Marché; centre";Vers Madirokely;03/12/2026;07:10:00;-13.400000;48.270000;;3;1');
  });
});
