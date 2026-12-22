import { describe, expect, it } from 'vitest';
import { canAddReferrer, partnerIdFromLink } from './referralRules';
import { shareText } from './shareRules';

const ID = '27db5cf5-b2ca-4109-8cef-c90a2d9cc4f6';
const LINK = `https://1sakely.org/navy/p/${ID}`;

describe('partnerIdFromLink (NAVY-CC-04)', () => {
  it.each([
    ['the link', LINK],
    ['spaces around', `  ${LINK}\n`],
    ['upper case id', `https://1sakely.org/navy/p/${ID.toUpperCase()}`],
    ['no scheme', `1sakely.org/navy/p/${ID}`],
    ['trailing slash, query', `${LINK}/?utm=wa`],
    ['the whole shared message', shareText(LINK)],
  ])('accepts %s', (_, text) => expect(partnerIdFromLink(text)).toBe(ID));

  it.each([
    ['any text', 'bonjour'],
    ['empty', ''],
    ['bare id', ID],
    ['module home', 'https://1sakely.org/navy'],
    ['truncated id', LINK.slice(0, -3)],
    ['too long id', `${LINK}ab`],
    ['36 characters that are not an id', `https://1sakely.org/navy/p/${'-'.repeat(36)}`],
    ['another site', `https://exemple.org/navy/p/${ID}`],
    ['look-alike site', `https://faux1sakely.org/navy/p/${ID}`],
    ['our name as a subdomain', `https://1sakely.org.exemple.com/navy/p/${ID}`],
  ])('refuses %s', (_, text) => expect(partnerIdFromLink(text)).toBeNull());
});

describe('canAddReferrer', () => {
  const now = Date.parse('2026-12-22T10:00:00Z');
  const ref = (hasReferrer: boolean, canAddUntil: string | null) => ({ hasReferrer, referrerName: null, canAddUntil });
  it('only without referrer and before the limit', () => {
    expect(canAddReferrer(ref(false, '2026-12-27T10:00:00Z'), now)).toBe(true);
    expect(canAddReferrer(ref(false, '2026-12-22T09:59:59Z'), now)).toBe(false);
    expect(canAddReferrer(ref(false, null), now)).toBe(false);
    expect(canAddReferrer(ref(true, null), now)).toBe(false);
    expect(canAddReferrer(null, now)).toBe(false);
  });
});
