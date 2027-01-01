/** Offline copy of the game (public/jeu/sw.js, NAVY-CC-05): exact list of files, same version as the app. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../../constants/appVersion';

const DIR = join(process.cwd(), 'public', 'jeu');
const sw = readFileSync(join(DIR, 'sw.js'), 'utf8');
const walk = (dir: string, base = '/jeu/'): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n), `${base}${n}/`) : [base + n]));

describe('service worker of the game', () => {
  it('keeps exactly the files of public/jeu/ (except itself and the link preview image)', () => {
    const list = [...sw.match(/const FICHIERS = \[([^\]]*)\]/)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const files = walk(DIR).filter((f) => f !== '/jeu/sw.js' && !/^\/jeu\/og-jeu-v\d+\.jpg$/.test(f));
    expect([...list].sort()).toEqual(files.sort());
  });
  it('has the version of the app (npm run version:* updates both)', () => {
    expect(sw.match(/const VERSION = '([^']+)'/)![1]).toBe(APP_VERSION);
  });
  it('the page only loads files that are kept', () => {
    const page = readFileSync(join(DIR, 'index.html'), 'utf8');
    const used = [...page.matchAll(/<(?:script|img|link rel="stylesheet")[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(3);
    for (const u of used) expect(sw).toContain(`'${u.split('?')[0]}'`);
    // Files of the game are asked with the version of the app; the browser may keep them for hours.
    expect(used.filter((u) => u.startsWith('/jeu/') && !u.endsWith(`?v=${APP_VERSION}`))).toEqual([]);
  });
});
