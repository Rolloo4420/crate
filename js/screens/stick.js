/* The panel on the player that puts stickers on the track that is playing. */
import { esc, dot, btn, sheetHead, openSheet, closeSheet } from '../ui.js';
import { S, M, moods, saveRecord } from '../store.js';
import { underVideo } from './mix.js';
import { go } from '../app.js';

/* One tap adds or removes a sticker and saves it. The player's page is not drawn again, because that would stop the video. */
export function stickerSheet(id, tid, player, changed) {
  const track = () => S.records.get(id)?.tracks.find(x => x.id === tid), t = track(); if (!t) return; let done, on = [...t.moods];
  const tiles = () => moods().map(m => `<button type="button" class="${on.includes(m.id) ? 'on' : ''}" aria-pressed="${on.includes(m.id)}" data-a="m" data-v="${esc(m.id)}">${dot(m, 27)}<span>${esc(m.name)}</span></button>`).join('');
  openSheet(`${sheetHead('Stickers for this track')}<p class="mut cut" style="margin-top:-10px">${esc(`${t.pos} ${t.title}`.trim())}</p>${moods().length ? `<div class="mg mini" id="fm">${tiles()}</div><p class="mut sm">Tap to add or remove. It is saved at once.</p>` : '<p class="mut">You have no moods yet. Make your first one, then put it on this track.</p>'}${btn('New mood', 'new', 'ghost s', 'plus')}`, {
    m: async b => {
      const v = b.dataset.v; on = on.includes(v) ? on.filter(x => x !== v) : [...on, v]; const has = on.includes(v); b.classList.toggle('on', has); b.setAttribute('aria-pressed', has);
      const c = structuredClone(S.records.get(id)), x = c.tracks.find(y => y.id === tid); x.moods = M(on).map(m => m.id); await saveRecord(c); changed();
    },
    new: async () => { await closeSheet(); go('/mood/new'); }
  }, s => { s.setAttribute('aria-label', 'Stickers for this track'); done = underVideo(s, player); }, () => done?.());
}
