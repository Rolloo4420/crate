/* Keeps the app itself on the phone so it opens without internet. Your records are not kept here. */
const V = 'crate-3.0.0';
const FILES = ['./', 'index.html', 'style.css', 'intro-full.js', 'intro-full.mp3', 'intro.js', 'intro.mp3', 'manifest.webmanifest', 'vendor/zxing.js', ...['app', 'ui', 'icons', 'config', 'db', 'store', 'photo', 'covers', 'dragsort', 'wheel', 'viewer', 'wave', 'draw', 'scan', 'lookup', 'paste', 'collection', 'label', 'reader-worker', 'screenfit', 'listen', 'keys', 'keyshow', 'tempo', 'tap', 'mix', 'mic-worklet', 'pile', 'updates', 'screens/stick', 'player', 'zip', 'backup', 'drive', 'samples', 'screens/shelf', 'screens/add', 'screens/moods', 'screens/record', 'screens/crates', 'screens/safe', 'screens/analyse', 'screens/collection', 'screens/pairs', 'screens/tapping', 'screens/hear', 'screens/mix', 'screens/where'].map(f => `js/${f}.js`), ...['inter-latin', 'inter-latin-ext', 'familjen-grotesk-latin', 'familjen-grotesk-latin-ext'].map(f => `fonts/${f}-wght-normal.woff2`), 'icons/crate-logo.svg', 'icons/crate-icon-180.png', 'icons/crate-icon-192.png', 'icons/crate-icon-512.png'];
/* One file at a time counts: what arrived stays, so a download that was cut off goes on where it stopped. The version in the address keeps older copies on the way out. */
async function keep(c, f) {
  if (await c.match(f)) return;
  for (let n = 1; ; n++) try { const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw Error(f); return await c.put(f, r); } catch (e) { if (n > 2) throw e; await new Promise(r => setTimeout(r, n * 1000)); }
}
addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => { const all = await Promise.allSettled(FILES.map(f => keep(c, f))), bad = all.find(x => x.reason); if (bad) throw bad.reason; })));
/* A new version waits until the person taps Update or opens Crate again. Taking over at once restarts the page under their finger. */
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('crate-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  /* the label reader is big, so it is kept from its first use on and stays when Crate updates; a new reader needs a new folder name */
  if (u.pathname.includes('/vendor/read/')) return e.respondWith(caches.open('reader-1').then(async c => { const h = await c.match(e.request, { ignoreSearch: true }); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()).catch(() => { }); return r; }));
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
