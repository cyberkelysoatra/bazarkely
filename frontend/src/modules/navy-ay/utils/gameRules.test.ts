import { describe, expect, it } from 'vitest';
import { canOfferGame, showGameCard, type GameOfferInput } from './gameRules';

const ME = 'me';
const NOW = Date.parse('2027-01-01T12:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

function input(over: Partial<GameOfferInput> = {}): GameOfferInput {
  return {
    userId: ME,
    profile: { userId: ME, partnersKnown: true, partners: [] },
    driver: { userId: null, status: null },
    parcels: { userId: ME, loaded: true, rows: [] },
    now: NOW,
    ...over,
  };
}
const driverProfile: GameOfferInput['profile'] = { userId: ME, partnersKnown: true, partners: [{ kind: 'chauffeur', status: 'approved' }] };
const off = { userId: ME, status: { available: false, clientAt: ago(10) } };
const on = { userId: ME, status: { available: true, clientAt: ago(10) } };

describe('canOfferGame (C10)', () => {
  it('simple client: yes', () => {
    expect(canOfferGame(input())).toBe(true);
  });
  it('partner who is not an approved driver: yes', () => {
    expect(canOfferGame(input({ profile: { ...driverProfile, partners: [{ kind: 'epicier', status: 'approved' }, { kind: 'chauffeur', status: 'pending' }] } }))).toBe(true);
  });
  it('driver not available and without a course: yes', () => {
    expect(canOfferGame(input({ profile: driverProfile, driver: off }))).toBe(true);
  });
  it('driver whose availability has expired (3 h): yes', () => {
    expect(canOfferGame(input({ profile: driverProfile, driver: { userId: ME, status: { available: true, clientAt: ago(181) } } }))).toBe(true);
  });
  it('available driver: no', () => {
    expect(canOfferGame(input({ profile: driverProfile, driver: on }))).toBe(false);
  });
  it.each(['chauffeur_trouve', 'pris_en_charge'] as const)('driver in a course (%s), even "not available": no', (status) => {
    expect(canOfferGame(input({ profile: driverProfile, driver: off, parcels: { userId: ME, loaded: true, rows: [{ driver_user_id: ME, status }] } }))).toBe(false);
  });
  it('finished course, or course of another driver: yes', () => {
    const rows = [
      { driver_user_id: ME, status: 'arrive' as const },
      { driver_user_id: 'other', status: 'pris_en_charge' as const },
    ];
    expect(canOfferGame(input({ profile: driverProfile, driver: off, parcels: { userId: ME, loaded: true, rows } }))).toBe(true);
  });
  it('driver in an unknown state: no', () => {
    expect(canOfferGame(input({ profile: driverProfile }))).toBe(false);
    expect(canOfferGame(input({ profile: driverProfile, driver: { userId: ME, status: null } }))).toBe(false);
    expect(canOfferGame(input({ profile: driverProfile, driver: { ...off, userId: 'previous account' } }))).toBe(false);
    expect(canOfferGame(input({ profile: driverProfile, driver: off, parcels: { userId: ME, loaded: false, rows: [] } }))).toBe(false);
    expect(canOfferGame(input({ profile: driverProfile, driver: off, parcels: { userId: null, loaded: true, rows: [] } }))).toBe(false);
  });
  it('account whose partner profile is not known yet, or nobody signed in: no', () => {
    expect(canOfferGame(input({ profile: { userId: ME, partnersKnown: false, partners: [] } }))).toBe(false);
    expect(canOfferGame(input({ profile: { userId: null, partnersKnown: true, partners: [] } }))).toBe(false);
    expect(canOfferGame(input({ userId: undefined }))).toBe(false);
  });
});

type P = Parameters<typeof showGameCard>[0];
const parcel = (over: Partial<P> = {}): P => ({
  status: 'pris_en_charge',
  sender_id: ME,
  recipient_user_id: 'you',
  search_state: null,
  counter_state: null,
  payment_method: 'orange_money',
  payment_status: 'paye',
  supplement_status: null,
  return_of: null,
  return_confirmed_at: null,
  departure_mode: 'epicier',
  photo_path: null,
  client_handover_at: null,
  ...over,
});

describe('showGameCard (C11)', () => {
  it.each(['commande', 'depose', 'chauffeur_trouve', 'pris_en_charge'] as const)('shown to the sender and the recipient: %s', (status) => {
    expect(showGameCard(parcel({ status }), ME, false)).toBe(true);
    expect(showGameCard(parcel({ status }), 'you', false)).toBe(true);
  });
  it.each(['arrive', 'retire', 'annule', 'retourne'] as const)('hidden once the wait is over: %s', (status) => {
    expect(showGameCard(parcel({ status }), ME, false)).toBe(false);
    expect(showGameCard(parcel({ status }), 'you', false)).toBe(false);
  });
  it('hidden to anybody else (driver, operator)', () => {
    expect(showGameCard(parcel(), 'driver', false)).toBe(false);
    expect(showGameCard(parcel({ recipient_user_id: null }), 'driver', false)).toBe(false);
  });
  it('hidden on a parcel just created (?nouveau)', () => {
    expect(showGameCard(parcel({ status: 'commande' }), ME, true)).toBe(false);
  });
  const expected: [string, Partial<P>][] = [
    ['needChoice', { status: 'depose', search_state: 'attente_client' }],
    ['needCounter (commande)', { status: 'commande', counter_state: 'propose' }],
    ['needCounter (depose)', { status: 'depose', counter_state: 'propose' }],
    ['needReturnChoice', { status: 'commande', return_of: 'p0' }],
    ['choix_apres_refus', { status: 'depose', search_state: 'choix_apres_refus', departure_mode: 'remise', photo_path: 'x' }],
    ['payment to do', { status: 'commande', payment_status: 'attente_reference' }],
    ['payment refused', { status: 'depose', payment_status: 'refuse' }],
    ['supplement to pay', { status: 'depose', supplement_status: 'attente_reference' }],
    ['supplement refused', { status: 'depose', supplement_status: 'refuse' }],
    ['photo of a direct hand-over', { status: 'depose', departure_mode: 'remise' }],
    ['hand-over to confirm', { status: 'chauffeur_trouve', departure_mode: 'remise', photo_path: 'x' }],
  ];
  it.each(expected)('hidden while the sender has something to do: %s', (_name, over) => {
    expect(showGameCard(parcel(over), ME, false)).toBe(false);
  });
  it('those gestures are the sender’s: the recipient keeps the card', () => {
    expect(showGameCard(parcel({ status: 'depose', search_state: 'attente_client' }), 'you', false)).toBe(true);
  });
  it('comes back once the gesture is done', () => {
    expect(showGameCard(parcel({ status: 'commande', return_of: 'p0', return_confirmed_at: 'x' }), ME, false)).toBe(true);
    expect(showGameCard(parcel({ status: 'chauffeur_trouve', departure_mode: 'remise', photo_path: 'x', client_handover_at: 'x' }), ME, false)).toBe(true);
    expect(showGameCard(parcel({ status: 'depose', payment_status: 'a_verifier' }), ME, false)).toBe(true);
  });
});
