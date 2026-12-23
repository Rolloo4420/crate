/* Keeps the app itself on the phone so it opens without internet. Your records are not kept here. */
const V = 'crate-1.7.1';
const FILES = ['./', 'index.html', 'style.css', 'intro.js', 'intro.mp3', 'manifest.webmanifest', 'vendor/zxing.js', ...['app', 'ui', 'icons', 'config', 'db', 'store', 'photo', 'covers', 'scan', 'lookup', 'paste', 'collection', 'screenfit', 'listen', 'tempo', 'mic-worklet', 'player', 'zip', 'backup', 'drive', 'samples', 'screens/shelf', 'screens/add', 'screens/moods', 'screens/record', 'screens/crates', 'screens/safe', 'screens/analyse', 'screens/collection', 'screens/pairs'].map(f => `js/${f}.js`), ...['inter-latin', 'inter-latin-ext', 'familjen-grotesk-latin', 'familjen-grotesk-latin-ext'].map(f => `fonts/${f}-wght-normal.woff2`), 'icons/crate-logo.svg', 'icons/crate-icon-180.png', 'icons/crate-icon-192.png', 'icons/crate-icon-512.png'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
/* for now a new version takes over at once, because 1.2.0 and older could hide the way to update */
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('crate-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
