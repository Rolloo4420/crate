/* Covers, stickers on covers, and the shelf grid that only draws what is on screen. */
import { esc, ic, dot, view } from './ui.js';
import { S, M, mainMoods, thumbURL, thumbNow, bpmOf } from './store.js';

/* A record without a photo shows itself: one colour for each label, with its catalogue number. */
const PAPER = ['#3f5a73', '#6b4a63', '#4c6350', '#75603a', '#50507e', '#7a4545', '#3d6668', '#5d5a54'];
function drawn(r) {
  const by = (r.label || r.artist || '').toLowerCase(), col = PAPER[[...by].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PAPER.length], all = (r.cat || '').split(',')[0].trim(), t = all.length > 13 ? all.slice(0, 12) + '…' : all;
  return `<svg class="rec" aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#0c0b0d"/><g fill="none" stroke="#3a353b" stroke-width=".9"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="34"/></g><circle cx="50" cy="50" r="29" fill="${col}"/><text x="50" y="42" text-anchor="middle" font-size="${Math.min(11.5, 74 / Math.max(1, t.length)).toFixed(1)}">${esc(t)}</text><circle cx="50" cy="51" r="3" fill="#0c0b0d"/></svg>`;
}
/* Takes a record, or the id of a photo. */
export const cover = (x, style = '', cls = '') => { const id = typeof x === 'string' ? x : x?.photo ? x.id : ''; return `<div class="cov ${cls}" style="${style}">${!id && x?.title ? drawn(x) : `<span class="ph">${ic('disc', 26)}</span>`}${id ? `<img alt="" data-t="${esc(id)}" ${thumbNow(id) ? `class="in-view" src="${thumbNow(id)}"` : ''}>` : ''}</div>`; };
export const small = (r, s = 52) => cover(r, `width:${s}px;border-radius:5px`);
/* One corner for every record, picked on the Moods page: bottom left, or 'tl' or 'br'. The top right belongs to the BPM. fixed: a tick needs the other corners. */
const LAP = -.56;
const pile = (m, s, at, lap) => m.length ? `<div class="stk ${at}"${lap ? ` style="--lap:${Math.round(lap)}px"` : ''}>${m.map(x => dot(x, s)).join('')}</div>` : '';
export const stickers = (ids, s = 20, max = 4, fixed = false) => pile(M(ids).slice(0, max), s, fixed ? '' : S.set.corner || '');
/* A record's own page: the same automatic choice as its cover on the shelf, just as tightly stacked. */
export const mainStickers = (r, s) => pile(mainMoods(r), s, S.set.corner || '', LAP * s);
export const dots = (ids, s = 14, max = 4) => { const m = M(ids); return m.length ? `<span class="dots">${m.slice(0, max).map(x => dot(x, s)).join('')}</span>` : ''; };
/* Stickers in a list of tracks overlap, so their colours are put as far apart as they go: no two greens side by side. */
const labs = new Map();
const lab = c => {
  if (labs.has(c)) return labs.get(c);
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92), f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089), v = [116 * y - 16, 500 * (x - y), 200 * (y - z)]; labs.set(c, v); return v;
};
const differ = (a, b) => Math.hypot(...lab(a.color).map((v, i) => v - lab(b.color)[i]));
const orders = a => a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map(y => [x, ...y]));
export function apart(ms) {
  if (ms.length < 3) return ms; let best = ms, most = -1;
  for (const o of orders(ms)) { const least = Math.min(...o.slice(1).map((m, i) => differ(m, o[i]))); if (least > most + .01) { most = least; best = o; } }
  return best;
}
export const trackDots = ids => { const m = apart(M(ids).slice(0, 4)); return m.length ? `<span class="dots">${m.map(x => dot(x, 14)).join('')}</span>` : ''; };
export function fill(el) {
  for (const i of el.querySelectorAll('img[data-t]:not([src])')) thumbURL(i.dataset.t).then(u => { if (u && i.isConnected) { i.onload = () => i.classList.add('in-view'); i.src = u; } });
}

export function grid(box, recs, { tap, picked, match, small } = {}) {
  const gap = 8, live = new Map(); let wide, cols, w, rh, st;
  const size = () => {
    wide = box.clientWidth; cols = wide >= 700 ? 6 : 4; w = Math.floor((wide - gap * (cols - 1)) / cols); rh = w + 5 + 16 + 14 + 13; st = Math.round(w * .24 * (small ? .8 : 1)); // small: the shelf, with little stickers tightly stacked, picked from the tracks, and no BPM
    if (small) box.style.setProperty('--lap', Math.round(st * LAP) + 'px');
    box.style.height = Math.ceil(recs.length / cols) * rh + 'px';
  };
  size();
  const cell = (r, i) => {
    const b = document.createElement('button'), bpm = small ? 0 : bpmOf(r), on = picked?.(r.id); b.type = 'button'; b.className = 'cell'; b.dataset.r = r.id;
    b.style.cssText = `width:${w}px;transform:translate(${(i % cols) * (w + gap)}px,${Math.floor(i / cols) * rh}px)`;
    if (picked) b.setAttribute('aria-pressed', !!on);
    b.innerHTML = `<div class="cw">${cover(r)}${small ? pile(mainMoods(r), st, S.set.corner || '') : stickers(r.moods, st, 3, !!(picked || match))}${bpm ? `<span class="tag num">${Math.round(bpm)}</span>` : ''}${on ? `<span class="tick">${ic('check', 18)}</span>` : match?.(r.id) ? `<span class="mixes" role="img" aria-label="Mixes well with a record in the crate">${ic('pair', 16)}</span>` : ''}</div><div class="t cut ${r.todo ? 'todo' : ''}">${esc(r.title || (r.todo ? 'Needs info' : 'Untitled'))}</div><div class="a cut">${esc(r.artist) || '&nbsp;'}</div>`;
    return b;
  };
  const paint = () => {
    const sc = view(), top = sc.getBoundingClientRect().top - box.getBoundingClientRect().top, a = Math.max(0, Math.floor(top / rh) - 3) * cols, z = Math.min(recs.length, (Math.ceil((top + sc.clientHeight) / rh) + 3) * cols);
    for (const [i, el] of live) if (i < a || i >= z) { el.remove(); live.delete(i); }
    const f = document.createDocumentFragment(); let n = 0;
    for (let i = a; i < z; i++) if (!live.has(i)) { const c = cell(recs[i], i); live.set(i, c); f.append(c); n++; }
    if (n) { box.append(f); fill(box); }
  };
  let raf = 0; const on = () => raf ||= requestAnimationFrame(() => { raf = 0; paint(); });
  box.onclick = e => { const b = e.target.closest('.cell'); if (b) tap(b.dataset.r, id => { const i = recs.findIndex(r => r.id === id); if (live.has(i)) { live.get(i).remove(); live.delete(i); paint(); } }); };
  const sc = view(); sc.addEventListener('scroll', on, { passive: true }); paint();
  /* a tablet that is turned, or a phone that is unfolded, gets covers in the new size */
  const turn = () => { if (!box.clientWidth) return; if (box.clientWidth !== wide) { for (const el of live.values()) el.remove(); live.clear(); size(); } on(); }; addEventListener('resize', turn);
  return () => { removeEventListener('resize', turn); sc.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
}
