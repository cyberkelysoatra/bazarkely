/** NAVY-CC-04: referral rules on the phone. Pure, no import of any service. */
import type { MyReferral } from '../services/referralService';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const LINK_RE = new RegExp(`(?:^|[\\s/(<:"'])(?:www\\.)?1sakely\\.org/navy/p/(${UUID})(?![0-9a-z-])`, 'i');

/**
 * Partner id of a pasted link, else null. The link may sit inside a whole message
 * (people paste the WhatsApp text), but only an address of 1sakely.org counts.
 */
export function partnerIdFromLink(text: string): string | null {
  const m = LINK_RE.exec(text);
  return m ? m[1].toLowerCase() : null;
}

/** "Qui m'a invité ?" is offered only to an account without referrer, still in its 7 days. */
export function canAddReferrer(referral: MyReferral | null, now = Date.now()): boolean {
  if (!referral || referral.hasReferrer || !referral.canAddUntil) return false;
  return Date.parse(referral.canAddUntil) > now;
}
