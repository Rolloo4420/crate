import { $, toast, toastUp, hideToast, afterIntro, here, sheetState } from './ui.js';
/* New versions of Crate. One is fetched in the background and then waits, until the person taps Update or opens Crate again.
   It is offered again each time they come back, because a message is easy to miss. */
let reg, had, offered = 0, checked = 0, opening = false;
const NEWS = 'A new version of Crate is ready.';
const take = w => w.postMessage('go');
export const updateReady = () => !!(had && reg?.waiting);
export const takeUpdate = () => reg?.waiting && take(reg.waiting);
/* asks at most once a minute; a download that was cut off goes on from where it stopped */
function checkUpdate() { if (!reg || Date.now() - checked < 60000) return; checked = Date.now(); reg.update().catch(() => { }); }
/* the More page opens: its card says it now */
export function moreOpened() { if ($('#toast').textContent.startsWith(NEWS)) hideToast(); checkUpdate(); }
function offer() {
  if (!updateReady() || document.hidden || here() === '/more') return; // More has its own card, which the message would cover
  if (toastUp()) return void setTimeout(offer, 1000); // two messages at once would hide one
  offered = Date.now(); toast(NEWS, 'Update', takeUpdate);
}
function ready() {
  if (!updateReady()) return;
  document.documentElement.classList.add('upd'); // shows the card in More and the dot on its tab
  document.querySelector('#tabs [data-l=More]')?.setAttribute('aria-label', 'More, a new version is ready');
  if (opening) take(reg.waiting); else offer(); // while the opening film plays nothing is in progress, so it can go straight in
}
const watch = w => w?.addEventListener('statechange', () => { if (w.state === 'installed') setTimeout(ready); });
export async function startUpdates() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const sw = navigator.serviceWorker; had = !!sw.controller; let once = false;
  if (document.getElementById('intro')) { opening = true; afterIntro(() => { opening = false; }); }
  sw.addEventListener('controllerchange', () => { if (had && !once) { once = true; afterIntro(() => location.reload()); } else had = true; });
  try { reg = await sw.register('sw.js'); } catch { } if (!reg) return;
  checked = Date.now(); reg.addEventListener('updatefound', () => watch(reg.installing)); watch(reg.installing);
  /* just opened, so nothing is in progress: take a waiting version straight away */
  if (updateReady()) { if (here() === '/' && !sheetState.acts) take(reg.waiting); else ready(); }
  const back = () => { if (document.hidden) return; if (updateReady()) { if (Date.now() - offered > 60000) offer(); } else checkUpdate(); };
  document.addEventListener('visibilitychange', back); addEventListener('pageshow', back); addEventListener('online', back);
}
