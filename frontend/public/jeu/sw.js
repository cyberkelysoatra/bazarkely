/* "NAVY ay, la course" service worker (scope /jeu/, NAVY-CC-05). Hand-written, no Workbox.
 * - VERSION = APP_VERSION of src/constants/appVersion.ts (updated by scripts/bump-version.js, checked by
 *   src/modules/navy-ay/utils/gameFiles.test.ts). One cache per version: page AND files come from it,
 *   so two versions are never mixed.
 * - install: downloads every file of the game in the background, no skipWaiting: a new version takes over
 *   at the next opening, never during a race
 * - activate: removes only the other jeu-* caches
 * - an HTML answer is never kept in place of a file (P48); navigations to a file address are not answered
 * - other origins are never touched */
const VERSION = '3.162.0';
const CACHE = 'jeu-' + VERSION;
const PAGE = '/jeu/';
// Every file of public/jeu/ except this one and the link preview image.
const FICHIERS = ['/jeu/index.html', '/jeu/jeu.css', '/jeu/three.min.js', '/jeu/donnees.js', '/jeu/jeu.js'];
// Logo already served by NAVY ay.
const PARTAGES = ['/navy-ay/NAVYay_long_couleur.svg'];
// index.html is kept under the address of the page (Cloudflare redirects /jeu/index.html to /jeu/).
const cle = (f) => (f === '/jeu/index.html' ? PAGE : f);
const GARDES = [...FICHIERS, ...PARTAGES].map(cle);

function estHtml(reponse) {
  return /text\/html/i.test(reponse.headers.get('Content-Type') || '');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        GARDES.map(async (adresse) => {
          // ?v= : never an older copy kept by a server on the way.
          const reponse = await fetch(adresse + '?v=' + VERSION, { cache: 'reload' });
          if (!reponse.ok || estHtml(reponse) !== (adresse === PAGE)) throw new Error('jeu: ' + adresse + ' ' + reponse.status);
          await cache.put(adresse, reponse);
        })
      );
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((noms) => Promise.all(noms.filter((n) => n.startsWith('jeu-') && n !== CACHE).map((n) => caches.delete(n))))
  );
});

async function depuisCache(adresse, request) {
  const garde = await caches.match(adresse, { cacheName: CACHE, ignoreVary: true });
  return garde || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (url.pathname.startsWith(PAGE) && !/\.[a-z0-9]+$/i.test(url.pathname)) event.respondWith(depuisCache(PAGE, request));
    return;
  }
  if (url.pathname !== PAGE && GARDES.includes(url.pathname)) event.respondWith(depuisCache(url.pathname, request));
});
