/* Tap to the beat: a round button to tap along with, and what to do with the BPM once it has settled. */
import { $, esc, btn, sheetHead, openSheet, ic } from '../ui.js';
import { tapper } from '../tap.js';
import { cleanBpm } from '../store.js';

const ENOUGH = 8;
const html = (cls, x = '') => `<div class="taps ${cls}" ${x}><div class="tapdo off"></div><button type="button" class="tapb" aria-label="Tap on the beat">${ic('tap', 34)}<span class="num" hidden></span><small>Tap the beat</small></button></div>`;
/* Taps are timed by the touch itself, not by when the page gets round to it. */
function start(el, save, close) {
  const box = $('.taps', el), b = $('.tapb', box), n = $('.num', b), say = $('small', b), icon = $('svg', b), panel = $('.tapdo', box), T = tapper(); let times = 1, now = null, drawn = ''; const shut = '<button type="button" class="btn ghost s" data-t="close">Close</button>';
  const value = () => now?.bpm ? cleanBpm(now.bpm * times) : null;
  const draw = () => {
    const v = value(), done = v && now.n >= ENOUGH; icon.style.display = now?.n ? 'none' : ''; n.hidden = !now?.n; n.textContent = v ? (now.n < 24 ? Math.round(v) : v) : now?.n || '';
    say.textContent = !now?.n ? 'Tap the beat' : !v ? 'Keep tapping' : !done || now.steady < .5 ? 'BPM, keep going' : 'BPM, steady'; panel.classList.toggle('off', !done && !close);
    if (!done) { if (close && drawn !== 'close') { drawn = 'close'; panel.innerHTML = shut; } return; }
    const base = times === 1 ? now.bpm : value(), show = now.n < 24 ? Math.round(v) : v, half = cleanBpm(base / 2), dbl = cleanBpm(base * 2), key = [show, times].join(); if (key === drawn) return; drawn = key;
    panel.innerHTML = `${btn(`Save ${show}`, '', 's', '', 'data-t="save"')}<div class="row" style="gap:8px">${half ? `<button type="button" class="btn ghost s" data-t="half" aria-label="Half, ${half}">½</button>` : ''}${dbl ? `<button type="button" class="btn ghost s" data-t="dbl" aria-label="Double, ${dbl}">×2</button>` : ''}</div><button type="button" class="btn ghost s" data-t="again">Start over</button>${close ? shut : ''}`;
  };
  const again = () => { T.clear(); now = null; times = 1; drawn = ''; draw(); };
  const hit = t => { const r = T.tap(t); if (r.n < (now?.n || 0) && r.n === 1) { times = 1; drawn = ''; } now = r; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); draw(); };
  b.addEventListener('pointerdown', e => { if (e.isPrimary) hit(e.timeStamp); });
  b.addEventListener('click', e => { if (e.detail === 0) hit(e.timeStamp); }); // keyboards and screen readers
  if (close) draw();
  panel.addEventListener('click', async e => {
    const x = e.target.closest('[data-t]'); if (!x) return; e.stopPropagation(); const d = x.dataset.t;
    if (d === 'close') close(); else if (d === 'again') again(); else if (d === 'save') { const v = now.n < 24 ? Math.round(value()) : value(); x.disabled = true; try { await save(v); again(); close?.(); } finally { x.disabled = false; } } else { times *= d === 'half' ? .5 : 2; draw(); }
  });
}
/* In the player: a small button beside the BPM (small) opens the full-size one (html), so the track list stays readable. */
export const floating = {
  small: () => `<button type="button" class="tapo" data-a="tap" aria-label="Tap the beat" aria-expanded="false">${ic('tap', 24)}</button>`,
  html: () => html('float', 'hidden'),
  start: (el, save) => start(el, save, () => floating.open(false)),
  open(on = $('.taps.float').hidden) { $('.taps.float').hidden = !on; $('#pg').classList.toggle('tapping', on); const b = $('.tapo'); b.setAttribute('aria-expanded', on); if (!on) b.focus({ preventScroll: true }); }
};
export function tapSheet(pos, title, save) {
  openSheet(`${sheetHead(`Tap to ${esc(pos)} ${esc(title)}`)}<p class="mut">Play the record and tap the circle on every beat. About 16 taps give a good BPM.</p>${html('')}`, {}, el => start(el, save));
}
