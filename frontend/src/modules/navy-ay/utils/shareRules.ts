/**
 * NAVY-CC-02: rules of the "Partager NAVY ay" entry of the account menu. Pure, no import
 * of any service, so it is testable on its own.
 */
import type { NavyPartnerRow, NavyRole } from '../types/partner';

export const NAVY_SHARE_ORIGIN = 'https://1sakely.org';

/**
 * Link to share. An APPROVED partner (grocer or driver) shares their public page, so the
 * referral is recorded by it; every other account shares the module home.
 * NAVY-CC-03: a team account (administrator, operator) always shares the module home, its
 * partner profiles are only used for trials.
 */
export function shareUrl(
  partners: ReadonlyArray<Pick<NavyPartnerRow, 'id' | 'user_id' | 'kind' | 'status'>>,
  userId: string | null | undefined,
  activeRole?: NavyRole | null,
  isTeamAccount = false
): string {
  const approved = userId && !isTeamAccount ? partners.filter((p) => p.user_id === userId && p.status === 'approved') : [];
  const row = approved.find((p) => p.kind === activeRole) ?? approved[0];
  return row ? `${NAVY_SHARE_ORIGIN}/navy/p/${encodeURIComponent(row.id)}` : `${NAVY_SHARE_ORIGIN}/navy`;
}

export function shareText(url: string): string {
  return `NAVY ay : envoyez un petit colis d'une épicerie à une autre à Nosy Be, avec un chauffeur identifié et un suivi jusqu'au retrait. Inscription gratuite : ${url}`;
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const smsUrl = (text: string) => `sms:?body=${encodeURIComponent(text)}`;
