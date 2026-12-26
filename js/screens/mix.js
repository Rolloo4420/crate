/* Mix next: a panel that slides in from the right, only when asked for, with what mixes well after a track. */
import { keyTag } from '../keyshow.js';
import { $, esc, ic, openSheet, closeSheet, still, btn } from '../ui.js';
import { S, M, setting } from '../store.js';
import { small, dots, fill } from '../covers.js';
import { suggest, moodsOf, pitch, REACH } from '../mix.js';
import { go } from '../app.js';

const ROOM = 230; // the least height, in pixels, that still shows a suggestion
const RULES = [['mood', 'Stickers'], ['bpm', 'BPM'], ['key', 'Key']];
const rules = () => ({ mood: true, bpm: true, key: true, ...S.set.mix?.use });
const words = xs => xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

/* Why a track is suggested, in words, for screen readers: "1 BPM slower, same key, both Deep". */
export function because(from, x) {
  const out = [], p = x.why.bpm;
  if (p) { const d = Math.round((x.t.bpm * p.times - from.bpm) * 10) / 10; out.push((d ? `${Math.abs(d)} BPM ${d > 0 ? 'faster' : 'slower'}` : 'same BPM') + (p.times === 1 ? '' : p.times === 2 ? ' at double time' : ' at half time')); }
  if (x.why.key) out.push(x.why.key === 1 ? 'same key' : 'key fits');
  if (x.why.mood?.length) out.push('both ' + words(M(x.why.mood).map(m => m.name)));
  const s = out.join(', '); return s && s[0].toUpperCase() + s.slice(1);
}
/* BPM as the difference to the track that is playing, and the key. Green fits; grey does not. A rule that is switched off is not shown. */
function facts(from, x, use, short) {
  const out = [], p = pitch(from.bpm, x.t?.bpm), one = (text, fits) => out.push(`<span class="${fits ? 'fit' : ''}">${text}</span>`);
  if (use.bpm && x.t?.bpm) { const d = p && Math.round((x.t.bpm * p.times - from.bpm) * 10) / 10; one(p ? `${d > 0 ? '+' : ''}${d ? String(d).replace('-', '−') : 'Same'}${short ? '' : ' BPM'}` : `${x.t.bpm}${short ? '' : ' BPM'}`, p && Math.abs(p.by) <= REACH); }
  if (use.key && x.t?.key) one(esc(keyTag(x.t.key)), x.why.key > 0);
  return `<span class="facts num">${out.join('')}</span>`;
}
const item = (from, x, k, use, grid) => {
  const name = esc(x.t?.title || x.r.title || 'Untitled'), worn = use.mood ? dots(moodsOf(x.r, x.t), grid ? 14 : 16, 3) : '', pair = x.pair ? `<span class="pr">${ic('pair', grid ? 13 : 15)}</span>` : '', sr = `<span class="sr">${name}. ${x.pair ? 'You saved this pair. ' : ''}${esc(because(from, x))}</span>`, open = `<button type="button" class="mixr" data-a="pick" data-v="${k}">${sr}`;
  return grid ? `${open}<span class="face" aria-hidden="true">${small(x.r, 83)}${pair}${worn}</span><span class="b cut" aria-hidden="true">${name}</span><span aria-hidden="true">${facts(from, x, use, true)}</span></button>`
    : `${open}${small(x.r, 42)}<span class="col grow" aria-hidden="true"><span class="b cut">${name}</span><span class="mut cut">${esc([x.t?.title ? x.r.title : '', x.r.artist].filter(Boolean).join(', '))}</span></span>${pair}${worn}${facts(from, x, use)}</button>`;
};

/* pick is called with the chosen record and track once the panel has closed. */
export function mixPanel(rid, tid, pick, player) {
  const r = S.records.get(rid); if (!r) return;
  let t = r.tracks.find(x => x.id === tid) || r.tracks.find(x => x.bpm) || r.tracks[0] || null, found = [], done;
  const grid = () => S.set.mix?.view === 'grid';
  const body = () => {
    const use = rules(), from = t || {}; found = suggest(rid, t?.id, { use });
    const bare = !moodsOf(r, t).length && !from.bpm && !from.key;
    return found.length ? `<div class="${grid() ? 'mixg' : `mixl ${use.bpm ? '' : use.key && found.some(x => x.t?.key) ? 'nobpm' : 'bare'}`}">${found.map((x, k) => item(from, x, k, use, grid())).join('')}</div>` : `<div class="empty" style="padding:26px 0"><p class="mut">${bare ? 'Crate knows nothing about this track yet. Give it a sticker or a BPM, and suggestions appear here.' : !(use.mood || use.bpm || use.key) ? 'Turn on stickers, BPM or key to see suggestions.' : 'Nothing on your shelf fits this track yet.'}</p>${bare && t ? btn('Open track info', 'info', 's') : ''}</div>`;
  };
  const top = () => `<div class="mixtop"><h2>Mix next</h2>${RULES.map(([k, n]) => `<button type="button" class="use ${rules()[k] ? 'on' : ''}" aria-pressed="${rules()[k]}" data-a="use" data-v="${k}">${n}</button>`).join('')}<button type="button" class="rnd" data-a="view" aria-label="${grid() ? 'Show as a list' : 'Show as a gallery'}">${ic(grid() ? 'list' : 'grid', 18)}</button><button type="button" class="rnd" data-close aria-label="Close">${ic('x', 18)}</button></div>
    ${tid || r.tracks.length < 2 ? '' : `<div class="chips slim" role="group" aria-label="Track playing now">${r.tracks.map(x => `<button type="button" class="chip ${x.id === t?.id ? 'on' : ''}" aria-pressed="${x.id === t?.id}" data-a="tr" data-v="${esc(x.id)}"><span>${esc(`${x.pos} ${x.title}`.trim())}</span></button>`).join('')}</div>`}`;
  const paint = () => { const a = $('#mixt'), b = $('#mixb'); if (!a) return; const x = $('.chips', a)?.scrollLeft; a.innerHTML = top(); if (x) $('.chips', a).scrollLeft = x; b.innerHTML = body(); b.scrollTop = 0; fill(b); };
  const set = async patch => { await setting({ mix: { use: rules(), view: S.set.mix?.view || 'list', ...patch } }); paint(); };
  openSheet(`<div id="mixt" class="col" style="gap:4px"></div><div id="mixb"></div>`, {
    use: b => set({ use: { ...rules(), [b.dataset.v]: !rules()[b.dataset.v] } }), view: () => set({ view: grid() ? 'list' : 'grid' }),
    tr: b => { t = r.tracks.find(x => x.id === b.dataset.v); paint(); }, info: async () => { await closeSheet(); go(`/stickers/${rid}/${t.id}`); },
    pick: async b => { const x = found[+b.dataset.v]; pick.now(x.r, x.t); await closeSheet(); return pick.then(x.r, x.t); }
  }, s => {
    s.setAttribute('aria-label', 'Mix next'); done = underVideo(s, player); paint();
  }, () => done?.());
}

/* Turns a panel into one that slides in from the right. In the player it starts under the video, which must stay visible while it plays.
   Returns what to do when it closes. */
export function underVideo(s, player) {
  const veil = s.parentElement, video = $('#pl'); veil.classList.add('side'); swipe(s);
  s.addEventListener('scroll', () => { if (s.scrollLeft) s.scrollLeft = 0; }); // an iPhone can push a panel aside when something in it is brought into view
  if (!video) return;
  let held = false;
  const place = () => {
    if ($('#upright')?.offsetHeight) return; // the phone was only tilted: the music plays on
    const y = Math.round(video.getBoundingClientRect().bottom), room = innerHeight - y >= ROOM;
    veil.classList.toggle('under', room); still(true, room); veil.style.top = room ? y + 'px' : '';
    /* no room under the video, for example in a split screen: the panel takes the whole screen and the video waits */
    if (!room && !held) { held = true; player?.pause(); } else if (room && held) { held = false; player?.resume(); }
  };
  place(); addEventListener('resize', place); return () => { removeEventListener('resize', place); if (held) player?.resume(); };
}

/* Swiping the panel to the right closes it. */
function swipe(s) {
  let x0, y0, dx = 0, on = false;
  s.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; on = !e.target.closest('.chips'); }, { passive: true });
  s.addEventListener('touchmove', e => {
    if (!on) return; const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
    if (!dx && Math.abs(y) > Math.abs(x)) { on = false; return; }
    dx = Math.max(0, x); s.style.transition = 'none'; s.style.transform = dx > 8 ? `translateX(${dx}px)` : '';
  }, { passive: true });
  const end = () => { if (dx > 90) closeSheet(); else { s.style.transition = ''; s.style.transform = ''; } dx = 0; on = false; };
  s.addEventListener('touchend', end); s.addEventListener('touchcancel', () => { dx = 0; end(); });
}
