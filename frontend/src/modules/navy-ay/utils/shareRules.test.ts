import { describe, expect, it } from 'vitest';
import { shareText, shareUrl, smsUrl, whatsappUrl } from './shareRules';

const ME = 'user-1';
const row = (id: string, kind: 'epicier' | 'chauffeur', status: 'pending' | 'approved', user_id = ME) => ({
  id,
  user_id,
  kind,
  status,
});

describe('shareUrl', () => {
  it('gives the module home to a client without any partner profile', () => {
    expect(shareUrl([], ME)).toBe('https://1sakely.org/navy');
  });

  it('gives the public page to an approved grocer', () => {
    expect(shareUrl([row('g1', 'epicier', 'approved')], ME)).toBe('https://1sakely.org/navy/p/g1');
  });

  it('gives the module home to a driver still pending', () => {
    expect(shareUrl([row('d1', 'chauffeur', 'pending')], ME)).toBe('https://1sakely.org/navy');
  });

  it('prefers the active role when both profiles are approved', () => {
    const both = [row('g1', 'epicier', 'approved'), row('d1', 'chauffeur', 'approved')];
    expect(shareUrl(both, ME, 'chauffeur')).toBe('https://1sakely.org/navy/p/d1');
    expect(shareUrl(both, ME, 'client')).toBe('https://1sakely.org/navy/p/g1');
  });

  it("never uses another account's row, nor a signed-out one", () => {
    const other = [row('g2', 'epicier', 'approved', 'user-2')];
    expect(shareUrl(other, ME)).toBe('https://1sakely.org/navy');
    expect(shareUrl(other, undefined)).toBe('https://1sakely.org/navy');
  });

  it('gives the module home to an administrator holding an approved grocery (NAVY-CC-03)', () => {
    expect(shareUrl([row('g1', 'epicier', 'approved')], ME, 'epicier', true)).toBe('https://1sakely.org/navy');
  });

  it('gives the module home to an operator who is an approved driver', () => {
    expect(shareUrl([row('d1', 'chauffeur', 'approved')], ME, 'operatrice', true)).toBe('https://1sakely.org/navy');
  });

  it('still gives the public page to a real grocer outside the team', () => {
    expect(shareUrl([row('g1', 'epicier', 'approved')], ME, 'epicier', false)).toBe('https://1sakely.org/navy/p/g1');
  });
});

describe('message and links', () => {
  const text = shareText('https://1sakely.org/navy');

  it('is the exact text, without a long dash', () => {
    expect(text).toBe(
      "NAVY ay : envoyez un petit colis d'une épicerie à une autre à Nosy Be, avec un chauffeur identifié et un suivi jusqu'au retrait. Inscription gratuite : https://1sakely.org/navy"
    );
    expect(text).not.toContain('—');
  });

  it('encodes accents, apostrophes and the link for WhatsApp and SMS', () => {
    for (const link of [whatsappUrl(text), smsUrl(text)]) {
      expect(link).toContain('%C3%A9picerie');
      expect(link).toContain('https%3A%2F%2F1sakely.org%2Fnavy');
      expect(link).not.toContain(' ');
      expect(decodeURIComponent(link.slice(link.indexOf('=') + 1))).toBe(text);
    }
    expect(whatsappUrl(text).startsWith('https://wa.me/?text=')).toBe(true);
    expect(smsUrl(text).startsWith('sms:?body=')).toBe(true);
  });
});
