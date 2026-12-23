import { $, here, urlOf, sheetState, dropSheet, closeSheet, toast, btn } from './ui.js';
import * as store from './store.js';
import * as db from './db.js';
import { esc } from './ui.js';
import { PREVIEW } from './config.js';
import * as shelf from './screens/shelf.js';
import * as add from './screens/add.js';
import * as moods from './screens/moods.js';
import * as record from './screens/record.js';
import * as crates from './screens/crates.js';
import * as safe from './screens/safe.js';

const R = [
  ['/', shelf.main], ['/search', shelf.searchScreen], ['/welcome', safe.welcome],
  ['/add', add.camera], ['/add/crop', add.crop], ['/add/find', add.find], ['/add/details', add.details], ['/add/stickers', add.stickers],
  ['/edit/:id', add.edit], ['/stickers/:id', add.recordStickers], ['/stickers/:id/:tid', add.recordStickers],
  ['/moods', moods.main], ['/mood/:id', moods.edit],
  ['/record/:id', record.main], ['/play/:id/:tid', record.play], ['/link/:id/:tid', record.link],
  ['/crates', crates.main], ['/crate/:id', crates.crate], ['/crate/:id/fill', crates.fill], ['/crate/:id/ready', crates.ready], ['/crate/:id/order', crates.order],
  ['/more', safe.more], ['/backup', safe.backup], ['/restore', safe.restore], ['/health', safe.healthScreen], ['/shelves', safe.shelvesScreen], ['/split', safe.split], ['/pack/:id', safe.pack], ['/shelf/:id', safe.pickFor], ['/autofill', safe.autofill], ['/about', safe.about]
].map(([p, fn]) => { const keys = []; return { fn, keys, re: new RegExp('^' + p.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$') }; });

let cur = null, seq = 0; const scrolls = new Map();
const path = here;
export async function render() {
  const p = path(), my = ++seq, from = cur?.path;
  if (cur) { scrolls.set(cur.path, scrollY); cur.leave?.(); }
  if (!store.S.set.started && !/^\/(welcome|restore|add)/.test(p)) return go('/welcome', true);
  let hit; for (const r of R) { const m = r.re.exec(p); if (m) { hit = { fn: r.fn, q: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]])) }; break; } }
  if (!hit) return go('/', true);
  let s; try { s = await hit.fn(hit.q); } catch (e) { console.error(e); s = { html: `<div class="empty"><h1>Something went wrong</h1><p class="mut">${esc(e.message)}</p>${btn('Back to the shelf', 'home')}</div>`, acts: { home: () => go('/', true) } }; }
  if (my !== seq) { s?.leave?.(); return; }
  if (!s) return go('/', true);
  cur = { ...s, path: p }; const el = $('#app'); el.innerHTML = s.html; s.after?.(el);
  scrollTo(0, s.top ? 0 : from === p || history.state?.back ? scrolls.get(p) || 0 : s.keep ? scrolls.get(p) || 0 : 0);
  if (from !== undefined && from !== p) { const h = $('h1', el); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); document.title = h.textContent + (h.textContent === 'Crate' ? '' : ' · Crate'); } }
}
export function go(to, replace) {
  const d = history.state?.d || 0;
  history[replace ? 'replaceState' : 'pushState']({ d: replace ? d : d + 1, p: to }, '', urlOf(to)); return render();
}
export function back(fallback = '/') { if ((history.state?.d || 0) > 0) history.back(); else go(fallback, true); }

addEventListener('popstate', () => {
  if (sheetState.popping) { const r = sheetState.popping; sheetState.popping = null; r(); return; }
  if (sheetState.acts) { dropSheet(); return; }
  if (cur && cur.path === path()) return;
  render();
});
document.addEventListener('click', async e => {
  const veil = e.target.matches?.('[data-veil]'), c = e.target.closest('[data-close]'); if (veil || c) return closeSheet();
  const b = e.target.closest('[data-a],[data-go],[data-back]'); if (!b || b.disabled) return;
  if (b.hasAttribute('data-back')) return cur?.back ? cur.back() : back();
  if (b.dataset.go) { await closeSheet(); return go(b.dataset.go); }
  const acts = b.closest('#layer') ? sheetState.acts : cur?.acts, fn = acts?.[b.dataset.a];
  if (fn) { try { await fn(b, e); } catch (x) { fail(x); } }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetState.acts) closeSheet(); });
export function fail(x) {
  console.error(x);
  toast(x?.name === 'QuotaExceededError' ? 'This phone is out of space for Crate. Nothing was lost. Free some space or pack away a shelf.' : x?.message || 'That did not work.');
}

(async () => {
  try { await store.load(); } catch (e) { console.error(e); $('#app').innerHTML = `<div class="full" style="justify-content:center"><h1>Crate could not open your collection</h1><p class="mut lg">Close the app fully and open it again. If it keeps happening, your phone may be out of space.</p><p class="mut xs">${esc(e.message)}</p></div>`; return; }
  await add.loadDraft(); history.replaceState({ d: 0, p: here() }, ''); await render();
  if (db.temporary) toast('This browser is not letting Crate save. Anything you add here disappears when you close it.');
  safe.boot();
  if (!PREVIEW && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller; let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then(r => {
      const offer = w => toast('A new version of Crate is ready.', 'Update', () => w.postMessage('go'));
      if (r.waiting && had) offer(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offer(w)); });
    }).catch(() => { });
  }
})();
