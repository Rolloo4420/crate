/* Mix next: a panel that slides in from the right, only when asked for, with what mixes well after a track. */
import { keyTag } from '../keyshow.js';
import { $, esc, ic, sheetHead, openSheet, closeSheet, btn } from '../ui.js';
import { S, M, setting } from '../store.js';
import { small, fill } from '../covers.js';
import { suggest, crateNow, moodsOf, pitch, REACH } from '../mix.js';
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
/* Three marks: sticker, BPM and key. Green fits; grey does not, or is not known. A rule that is switched off has no mark. */
function marks(from, x, use) {
  const mark = (text, fits) => `<span class="${fits ? 'fit' : ''}">${text}</span>`, out = [], p = pitch(from.bpm, x.t?.bpm);
  if (x.pair) out.push('<span class="pr">Pair</span>');
  if (use.mood) { const both = M(x.why.mood), m = both[0] || M(moodsOf(x.r, x.t))[0]; out.push(mark(m ? `<span class="cut">${esc(m.name)}</span>${both.length > 1 ? ` +${both.length - 1}` : ''}` : 'No sticker', both.length)); }
  if (use.bpm) { const d = p && Math.round((x.t.bpm * p.times - from.bpm) * 10) / 10; out.push(mark(p ? `${d > 0 ? '+' : ''}${d ? String(d).replace('-', '−') : 'Same'} BPM` : x.t?.bpm ? `${x.t.bpm} BPM` : 'No BPM', p && Math.abs(p.by) <= REACH)); }
  if (use.key) out.push(mark(x.t?.key ? esc(keyTag(x.t.key)) : 'No key', x.why.key > 0));
  return `<span class="marks num" aria-hidden="true">${out.join('')}</span>`;
}

const row = (from, x, k, use) => `<button type="button" class="mixr" data-a="pick" data-v="${k}"><span class="row" style="gap:12px">${small(x.r, 52)}<span class="col grow"><span class="b cut">${esc(x.t?.title || x.r.title || 'Untitled')}</span><span class="mut sm cut">${esc([x.t?.title ? x.r.title : '', x.r.artist].filter(Boolean).join(', '))}</span></span>${x.marked ? `<span class="warn" role="img" aria-label="Marked in the crate">${ic('star', 16)}</span>` : ''}</span>${marks(from, x, use)}<span class="sr">${x.pair ? 'You saved this pair. ' : ''}${esc(because(from, x))}</span></button>`;

/* pick is called with the chosen record and track once the panel has closed. */
export function mixPanel(rid, tid, pick, player) {
  const r = S.records.get(rid), crate = crateNow(); if (!r) return;
  let t = r.tracks.find(x => x.id === tid) || r.tracks.find(x => crate?.items.some(i => i.rid === rid && i.marks.includes(x.id))) || r.tracks.find(x => x.bpm) || r.tracks[0] || null, found = [], done;
  let where = crate && S.set.mix?.where !== 'all' ? 'crate' : 'all';
  const body = () => {
    const use = rules(), from = t || {}; found = suggest(rid, t?.id, { use, crate: where === 'crate' ? crate : null });
    const bare = !moodsOf(r, t).length && !from.bpm && !from.key;
    return found.length ? `<p class="mut sm">Green fits this track.</p>${found.map((x, k) => row(from, x, k, use)).join('')}` : `<div class="empty" style="padding:26px 0"><p class="mut">${bare ? 'Crate knows nothing about this track yet. Give it a sticker or a BPM, and suggestions appear here.' : !(use.mood || use.bpm || use.key) ? 'Turn on stickers, BPM or key to see suggestions.' : where === 'crate' ? `Nothing in ${esc(crate.name)} fits this track.` : 'Nothing on your shelf fits this track yet.'}</p>${bare && t ? btn('Open track info', 'info', 's') : where === 'crate' ? btn('Look in all records', 'all', 's') : ''}</div>`;
  };
  const top = () => `${sheetHead('Mix next')}${tid || r.tracks.length < 2 ? '' : `<div class="chips slim" role="group" aria-label="Track playing now">${r.tracks.map(x => `<button type="button" class="chip ${x.id === t?.id ? 'on' : ''}" aria-pressed="${x.id === t?.id}" data-a="tr" data-v="${esc(x.id)}"><span>${esc(`${x.pos} ${x.title}`.trim())}</span></button>`).join('')}</div>`}
    <div class="row" style="gap:8px" role="group" aria-label="What counts">${RULES.map(([k, n]) => `<button type="button" class="chip grow use ${rules()[k] ? 'on' : ''}" aria-pressed="${rules()[k]}" data-a="use" data-v="${k}">${n}</button>`).join('')}</div>
    ${crate ? `<div class="seg"><button type="button" class="${where === 'crate' ? 'on' : ''}" aria-pressed="${where === 'crate'}" data-a="where" data-v="crate"><span class="cut">${esc(crate.name)}</span></button><button type="button" class="${where === 'all' ? 'on' : ''}" aria-pressed="${where === 'all'}" data-a="where" data-v="all">All records</button></div>` : ''}`;
  const paint = () => { const a = $('#mixt'), b = $('#mixb'); if (!a) return; const x = $('.chips', a)?.scrollLeft; a.innerHTML = top(); if (x) $('.chips', a).scrollLeft = x; b.innerHTML = body(); b.scrollTop = 0; fill(b); };
  const set = async patch => { await setting({ mix: { use: rules(), where, ...patch } }); paint(); };
  openSheet(`<div id="mixt" class="col" style="gap:14px"></div><div id="mixb"></div>`, {
    use: b => set({ use: { ...rules(), [b.dataset.v]: !rules()[b.dataset.v] } }), where: b => { where = b.dataset.v; return set({ where }); }, all: () => { where = 'all'; return set({ where }); },
    tr: b => { t = r.tracks.find(x => x.id === b.dataset.v); paint(); }, info: async () => { await closeSheet(); go(`/stickers/${rid}/${t.id}`); },
    pick: async b => { const x = found[+b.dataset.v]; pick.now(x.r, x.t); await closeSheet(); return pick.then(x.r, x.t); }
  }, s => {
    s.setAttribute('aria-label', 'Mix next'); done = underVideo(s, player); paint();
  }, () => done?.());
}

/* Turns a panel into one that slides in from the right. In the player it starts under the video, which must stay visible while it plays.
   Returns what to do when it closes. */
export function underVideo(s, player) {
  const veil = s.parentElement, video = $('#pl'); veil.classList.add('side'); swipe(s); if (!video) return;
  let held = false;
  const place = () => {
    if ($('#upright')?.offsetHeight) return; // the phone was only tilted: the music plays on
    const y = Math.round(video.getBoundingClientRect().bottom), room = innerHeight - y >= ROOM;
    veil.classList.toggle('under', room); veil.style.top = room ? y + 'px' : '';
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
