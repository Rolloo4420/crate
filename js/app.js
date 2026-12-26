import { errorText, $, here, view, paintTabs, sheetState, dropSheet, closeSheet, toast, afterIntro, btn } from './ui.js';
import { watchFit, refit } from './screenfit.js';
import * as store from './store.js';
import * as db from './db.js';
import { esc } from './ui.js';
import { PREVIEW } from './config.js';
import * as shelf from './screens/shelf.js';
import * as add from './screens/add.js';
import * as moods from './screens/moods.js';
import * as record from './screens/record.js';
import * as analyse from './screens/analyse.js';
import * as crates from './screens/crates.js';
import * as pairs from './screens/pairs.js';
import * as collection from './screens/collection.js';
import { wake } from './collection.js';
import { tv } from './player.js';
import { way } from './screens/where.js';
import * as safe from './screens/safe.js';

const R = [
  ['/', shelf.main], ['/search', shelf.searchScreen], ['/welcome', safe.welcome],
  ['/add', add.camera], ['/add/crop', add.crop], ['/add/read', add.readCode], ['/needs', add.needs], ['/add/find', add.find], ['/add/details', add.details], ['/add/stickers', add.stickers],
  ['/edit/:id', add.edit], ['/stickers/:id', add.recordStickers], ['/stickers/:id/:tid', add.recordStickers],
  ['/moods', moods.main], ['/mood/:id', moods.edit], ['/mood/:id/records', moods.records],
  ['/record/:id', record.main], ['/play/:id/:tid', record.play], ['/rescan/:id', add.rescan], ['/analyse/:id', analyse.main], ['/listen/:id/:tid', analyse.listen], ['/link/:id/:tid', record.link],
  ['/pair/:id/:tid', pairs.add], ['/crates', crates.main], ['/crate/:id', crates.crate], ['/crate/:id/fill', crates.fill], ['/crate/:id/ready', crates.ready], ['/crate/:id/order', crates.order],
  ['/more', safe.more], ['/backup', safe.backup], ['/restore', safe.restore], ['/health', safe.healthScreen], ['/shelves', safe.shelvesScreen], ['/split', safe.split], ['/pack/:id', safe.pack], ['/shelf/:id', safe.pickFor], ['/autofill', safe.autofill], ['/discogs', collection.main], ['/about', safe.about]
].map(([p, fn]) => { const keys = []; return { fn, keys, re: new RegExp('^' + p.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$') }; });

let cur = null, seq = 0; const scrolls = new Map();
const path = here;
export async function render(returning) {
  const p = path(), my = ++seq, from = cur?.path;
  if (cur) { scrolls.set(cur.path, view().scrollTop); cur.leave?.(); }
  if (!store.S.set.started && !/^\/(welcome|restore|add|discogs)/.test(p)) return go('/welcome', true);
  let hit; for (const r of R) { const m = r.re.exec(p); if (m) { hit = { fn: r.fn, q: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]])) }; break; } }
  if (!hit) return go('/', true);
  let s; try { s = await hit.fn(hit.q); } catch (e) { console.error(e); s = { html: `<div class="empty"><h1>Something went wrong</h1><p class="mut">${esc(e.message)}</p>${btn('Back to the shelf', 'home')}</div>`, acts: { home: () => go('/', true) } }; }
  if (my !== seq) { s?.leave?.(); return; }
  if (!s) return go('/', true);
  cur = { ...s, path: p }; const el = view(), dock = $('#dock'); el.innerHTML = s.html; const f = $('.foot', el), tab = $('[data-tab]', el);
  dock.replaceChildren(...(f ? [f] : [])); paintTabs(tab && !f ? tab.dataset.tab : ''); if (!$('#pl')) tv.hush(); s.after?.(el);
  el.scrollTop = s.top ? 0 : from === p || returning || s.keep ? scrolls.get(p) || 0 : 0; setTimeout(refit, 60);
  if (from !== undefined && from !== p) { const h = $('h1', el); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); document.title = h.textContent + (h.textContent === 'Crate' ? '' : ' · Crate'); } }
}
export function go(to, replace) {
  const d = history.state?.d || 0; if (to === here() && !replace) { view().scrollTo({ top: 0, behavior: 'smooth' }); return; }
  history[replace ? 'replaceState' : 'pushState']({ d: replace ? d : d + 1, p: to }, '', location.pathname + location.search); return render();
}
let backAt = 0, leaving = 0;
export function back(fallback = '/') { if ((history.state?.d || 0) > 0) { leaving = Date.now(); history.back(); } else go(fallback, true); }

addEventListener('popstate', () => {
  leaving = 0;
  if (sheetState.popping) { const r = sheetState.popping; sheetState.popping = null; r(); return; }
  if (sheetState.acts) { dropSheet(); return; }
  if (cur && cur.path === path()) return;
  render(true);
});
/* The second half of a double tap must not press whatever has just opened in the same place. */
let tap = { t: 0 };
function strayTap(e) {
  if (!e.detail) return false; // keyboards and screen readers have no place on the screen
  const on = here() + (sheetState.acts ? ' panel' : ''), stray = e.timeStamp - tap.t < 300 && on !== tap.on && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
  if (!stray) tap = { t: e.timeStamp, x: e.clientX, y: e.clientY, on }; return stray;
}
let clicked = 0;
document.addEventListener('click', e => { clicked = Date.now(); if (strayTap(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
/* A finger that comes down and up again on a button of a panel is a press, also when the phone sends no click for it. */
let down = null;
document.addEventListener('touchstart', e => { const p = e.touches[0], b = e.touches.length === 1 && e.target.closest?.('#layer button'); down = b ? { b, x: p.clientX, y: p.clientY, t: Date.now() } : null; }, { capture: true, passive: true });
document.addEventListener('touchend', e => {
  const d = down, p = e.changedTouches[0], now = Date.now(); down = null; if (!d || now - d.t > 700 || Math.hypot(p.clientX - d.x, p.clientY - d.y) > 10) return;
  setTimeout(() => { if (clicked < now && d.b.isConnected && !d.b.disabled && !document.hidden) d.b.click(); }, 450);
}, { capture: true, passive: true });
document.addEventListener('touchcancel', () => { down = null; }, { capture: true, passive: true });
document.addEventListener('click', async e => {
  const veil = e.target.matches?.('[data-veil]'), c = e.target.closest('[data-close]'); if (veil || c) return closeSheet();
  const b = e.target.closest('[data-a],[data-go],[data-back]'); if (!b || b.disabled) return;
  if (Date.now() - leaving < 600 && !b.closest('#layer')) return; // this page is on its way out: a second tap on Save must not save again
  if (b.hasAttribute('data-back')) { // a quick double tap on Back counts once, or it would skip a page or leave the app
    if (Date.now() - backAt < 350) return; backAt = Date.now(); return cur?.back ? cur.back() : back();
  }
  if (b.dataset.go) { await closeSheet(); return go(b.dataset.go); }
  const acts = b.closest('#layer') ? sheetState.acts : cur?.acts, fn = acts?.[b.dataset.a];
  if (fn && !b.dataset.busy) { b.dataset.busy = 1; try { await fn(b, e); } catch (x) { fail(x); } finally { delete b.dataset.busy; } }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetState.acts) closeSheet(); });
watchFit();
/* Two fingers do not zoom the whole app, only photos. iPhone may ignore the page's own wish, so it is told here too. */
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false }); // some iPhones zoom on a double tap even when the style says not to
export function fail(x) {
  console.error(x);
  toast(x?.name === 'QuotaExceededError' ? 'This phone is out of space for Crate. Nothing was lost. Free some space or pack away a shelf.' : errorText(x));
}

(async () => {
  try { await store.load(); } catch (e) { console.error(e); $('#app').innerHTML = `<div class="full" style="justify-content:center"><h1>Crate could not open your collection</h1><p class="mut lg">Close the app fully and open it again. If it keeps happening, your phone may be out of space.</p><p class="mut xs">${esc(e.message)}</p></div>`; return; }
  await add.loadDraft(); history.replaceState({ d: 0, p: here() }, '', location.pathname + location.search); await render();
  if (db.temporary) toast('This browser is not letting Crate save. Anything you add here disappears when you close it.');
  safe.boot(); wake();
  /* the video player is made ready now, so that the first Listen does not have to wait for it */
  if (!PREVIEW) afterIntro(() => setTimeout(() => { if (store.S.records.size && ['', 'yt'].includes(way()) && !navigator.connection?.saveData) tv.warm(); }, 800));
  if (!PREVIEW && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller; let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; afterIntro(() => location.reload()); } });
    navigator.serviceWorker.register('sw.js').then(r => {
      const offer = w => toast('A new version of Crate is ready.', 'Update', () => w.postMessage('go'));
      /* just opened, so nothing is in progress: take a waiting version straight away */
      if (r.waiting && had) { if (here() === '/' && !sheetState.acts) r.waiting.postMessage('go'); else offer(r.waiting); }
      let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden || Date.now() - seen < 60000) return; seen = Date.now(); if (r.waiting) offer(r.waiting); else r.update().catch(() => { }); });
      r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offer(w)); });
    }).catch(() => { });
  }
})();
