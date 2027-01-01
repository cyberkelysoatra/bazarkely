/**
 * "NAVY ay, la course" (/jeu/, NAVY-CC-05): who is offered the game, and where. Pure rules.
 *
 * Opening /jeu/ leaves the NAVY ay page, which stops the sending of the driver's position
 * on the site: the game is NEVER offered to an approved driver who is available or in a
 * course, nor while his state is not known yet. Same calculation as NavyDriverLiveSync
 * (trackingMode, isLocalAvailable), from the same stores: no request of its own.
 */
import type { NavyParcelRow } from '../types/parcel';
import type { DriverStatusLocal, NavyPartnerRow } from '../types/partner';
import { trackingMode } from './backgroundRules';
import { isLocalAvailable } from './geo';

export const GAME_PATH = '/jeu/';

export interface GameOfferInput {
  userId: string | null | undefined;
  profile: { userId: string | null; partnersKnown: boolean; partners: Pick<NavyPartnerRow, 'kind' | 'status'>[] };
  driver: { userId: string | null; status: Pick<DriverStatusLocal, 'available' | 'clientAt'> | null };
  parcels: { userId: string | null; loaded: boolean; rows: Pick<NavyParcelRow, 'driver_user_id' | 'status'>[] };
  now?: number;
}

/** True only when it is certain that no position has to be sent for this account. */
export function canOfferGame({ userId, profile, driver, parcels, now = Date.now() }: GameOfferInput): boolean {
  if (!userId || profile.userId !== userId || !profile.partnersKnown) return false;
  const approved = profile.partners.some((p) => p.kind === 'chauffeur' && p.status === 'approved');
  if (!approved) return true;
  if (driver.userId !== userId || !driver.status || parcels.userId !== userId || !parcels.loaded) return false;
  const inCourse = parcels.rows.some((p) => p.driver_user_id === userId && (p.status === 'chauffeur_trouve' || p.status === 'pris_en_charge'));
  return trackingMode({ approved, available: isLocalAvailable(driver.status, now), inCourse }) === 'off';
}

const WAITING: NavyParcelRow['status'][] = ['commande', 'depose', 'chauffeur_trouve', 'pris_en_charge'];

type WaitingParcel = Pick<
  NavyParcelRow,
  | 'status'
  | 'sender_id'
  | 'recipient_user_id'
  | 'search_state'
  | 'counter_state'
  | 'payment_method'
  | 'payment_status'
  | 'supplement_status'
  | 'return_of'
  | 'return_confirmed_at'
  | 'departure_mode'
  | 'photo_path'
  | 'client_handover_at'
>;

/** A payment that this page asks the sender for (same condition as its reference form). */
function paymentExpected(p: WaitingParcel): boolean {
  const open = ['attente_reference', 'refuse'];
  return (
    (p.payment_method === 'orange_money' && open.includes(p.payment_status)) || p.payment_status === 'refuse' || open.includes(p.supplement_status ?? '')
  );
}

/**
 * "En attendant votre colis" card of the parcel tracking: sender or recipient, while the
 * parcel is on its way, and never when a useful gesture is expected from that person.
 */
export function showGameCard(p: WaitingParcel, userId: string | null | undefined, justCreated: boolean): boolean {
  if (!userId || justCreated || !WAITING.includes(p.status)) return false;
  const isSender = p.sender_id === userId;
  if (!isSender) return p.recipient_user_id === userId;
  // Choices: another driver, counter-proposal, after a refusal, return grocer.
  if (p.search_state === 'attente_client' && p.status === 'depose') return false;
  if (p.counter_state === 'propose' && ['commande', 'depose'].includes(p.status)) return false;
  if (p.search_state === 'choix_apres_refus') return false;
  if (p.return_of && !p.return_confirmed_at && p.status === 'commande') return false;
  if (paymentExpected(p)) return false;
  // Direct hand-over: photo of the content, then "remis au chauffeur".
  if (p.departure_mode === 'remise' && !p.client_handover_at && p.status !== 'pris_en_charge' && (!p.photo_path || p.status === 'chauffeur_trouve')) return false;
  return true;
}
