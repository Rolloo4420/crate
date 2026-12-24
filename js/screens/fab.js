/* The round button on the player that puts stickers on the track that is playing. It can be dragged and rests at the side, never over the video. */
import { $, esc, ic, dot, btn, sheetHead, openSheet, closeSheet } from '../ui.js';
import { S, M, moods, saveRecord } from '../store.js';
import { underVideo } from './mix.js';
import { go } from '../app.js';

const W = 56, EDGE = 8, KEY = 'crate-fab'; // where it was left: which side, and how far down
const kept = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && Number.isFinite(x.y)) return { left: !!x.left, y: Math.min(1, Math.max(0, x.y)) }; } catch { } return { left: false, y: .72 }; };
export function fab(open) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fab rest'; b.setAttribute('aria-label', 'Stickers for this track'); b.innerHTML = ic('mood', 26);
  let at = kept(), x = 0, y = 0, from = null, moved = false, t;
  const room = () => { const v = $('#pl')?.getBoundingClientRect(), s = $('#shell').getBoundingClientRect(), top = (v?.bottom || 0) + EDGE; return { l: s.left + EDGE, r: s.right - W - EDGE, top, end: Math.max(top, s.bottom - W - 26) }; };
  const put = (nx, ny) => { const a = room(); x = Math.min(a.r, Math.max(a.l, nx)); y = Math.min(a.end, Math.max(a.top, ny)); b.style.transform = `translate(${x}px,${y}px)`; };
  const rest = () => { const a = room(); put(at.left ? a.l : a.r, a.top + at.y * (a.end - a.top)); };
  const calm = () => { clearTimeout(t); t = setTimeout(() => b.classList.add('rest'), 1500); };
  b.onpointerdown = e => { if (!e.isPrimary) return; from = { x: e.clientX, y: e.clientY, bx: x, by: y, id: e.pointerId }; moved = false; b.setPointerCapture(e.pointerId); b.classList.remove('rest'); clearTimeout(t); };
  b.onpointermove = e => { if (!from || e.pointerId !== from.id) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!moved && Math.hypot(dx, dy) < 8) return; if (!moved) { moved = true; b.classList.add('held'); } put(from.bx + dx, from.by + dy); };
  b.onpointerup = b.onpointercancel = e => {
    if (!from || e.pointerId !== from.id) return; from = null; b.classList.remove('held'); calm(); if (!moved) return;
    const a = room(); at = { left: x - a.l < a.r - x, y: a.end > a.top ? (y - a.top) / (a.end - a.top) : 0 }; try { localStorage.setItem(KEY, JSON.stringify(at)); } catch { } rest();
  };
  b.onclick = e => { e.stopPropagation(); if (moved) { moved = false; return; } open(); };
  $('#dock').append(b); rest(); addEventListener('resize', rest);
  return () => { removeEventListener('resize', rest); clearTimeout(t); b.remove(); };
}

/* One tap adds or removes a sticker and saves it. The player's page is not drawn again, because that would stop the video. */
export function stickerSheet(id, tid, player, changed) {
  const track = () => S.records.get(id)?.tracks.find(x => x.id === tid), t = track(); if (!t) return; let done, on = [...t.moods];
  const tiles = () => moods().map(m => `<button type="button" class="${on.includes(m.id) ? 'on' : ''}" aria-pressed="${on.includes(m.id)}" data-a="m" data-v="${esc(m.id)}">${dot(m, 34)}<span>${esc(m.name)}</span></button>`).join('');
  openSheet(`${sheetHead('Stickers for this track')}<p class="mut cut" style="margin-top:-10px">${esc(`${t.pos} ${t.title}`.trim())}</p>${moods().length ? `<div class="mg mini" id="fm">${tiles()}</div><p class="mut sm">Tap to add or remove. It is saved at once.</p>` : '<p class="mut">You have no moods yet. Make your first one, then put it on this track.</p>'}${btn('New mood', 'new', 'ghost s', 'plus')}`, {
    m: async b => {
      const v = b.dataset.v; on = on.includes(v) ? on.filter(x => x !== v) : [...on, v]; const has = on.includes(v); b.classList.toggle('on', has); b.setAttribute('aria-pressed', has);
      const c = structuredClone(S.records.get(id)), x = c.tracks.find(y => y.id === tid); x.moods = M(on).map(m => m.id); await saveRecord(c); changed();
    },
    new: async () => { await closeSheet(); go('/mood/new'); }
  }, s => { s.setAttribute('aria-label', 'Stickers for this track'); done = underVideo(s, player); }, () => done?.());
}
