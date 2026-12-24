import { $, $$, plural, here, view, esc, ic, dot, ib, btn, head, field, seg, li, toast, uid, ask, closeSheet, openSheet, sheetHead } from '../ui.js';
import * as db from '../db.js';
import { S, blank, newTrack, saveRecord, sides, sideOf, cleanBpm, moods, thumbBlob, norm, list, M, matchesOf } from '../store.js';
import { makePhoto, loadImage } from '../photo.js';
import { find as lookup, details as getDetails, fromLink } from '../lookup.js';
import { readPaste, siteName } from '../paste.js';
import { read } from '../scan.js';
import { canRead, warm, readLabel, numbers, bigWords, identify } from '../label.js';
import { stickers as onCover, cover, fill } from '../covers.js';
import { go, back, render, fail } from '../app.js';
import { pairSheet } from './pairs.js';
import { keyName } from '../listen.js';
import { FROM, source, withValues, hunt } from '../tempo.js';
import { tapSheet } from './tapping.js';

/* The record being added or edited. New ones survive the app being closed halfway. */
let N = null, E = null, D = null, picURL = null, pending = null; // N: new one, E: edited one, D: the one on screen. {rec, pic, isNew, at, kind}
const use = d => { if (D !== d) { setPic(null); D = d; } return d; };
export async function loadDraft() { const d = await db.get('kv', 'draft').catch(() => null); if (d) N = { ...d, pic: d.pic ? { ...d.pic, photo: new Blob([d.pic.photo], { type: 'image/jpeg' }), thumb: new Blob([d.pic.thumb], { type: 'image/jpeg' }) } : null }; }
const keep = async at => { if (!D?.isNew) return; D.at = at; await db.put('kv', 'draft', { ...D, pic: D.pic ? { ...D.pic, photo: await D.pic.photo.arrayBuffer(), thumb: await D.pic.thumb.arrayBuffer() } : null }).catch(() => { }); };
export const hasDraft = () => N?.at && (N.pic || N.rec.title) ? N.at : null;
const drop = async () => { const n = D?.isNew; if (n) N = null; else E = null; use(null); if (n) await db.del('kv', 'draft').catch(() => { }); };
const setPic = b => { if (picURL) URL.revokeObjectURL(picURL); picURL = b ? URL.createObjectURL(b) : null; };
const startNew = () => { N = { rec: blank(), pic: null, isNew: true }; };
const myCover = (w, s) => { if (D.pic && !picURL) setPic(D.pic.photo); return `<div class="cw" style="width:${w}px">${picURL ? `<div class="cov"><img class="in-view" alt="Sleeve photo" src="${picURL}"></div>` : cover(D.rec)}${s ? onCover(D.rec.moods, s, 5) : ''}</div>`; };

const TIP = { sleeve: 'Line up the sleeve inside the corners', label: 'Take a photo of the round label in the middle of the record. Crate reads the catalogue number and finds the record for you.', code: 'Point at the barcode on the back' };
/* mode stays as it was left, because records are often added one after another. label is what was read from the last label photo. */
let mode = 'sleeve', label = null;
export function camera() {
  const forEdit = pending?.edit; if (forEdit) mode = 'sleeve'; let stream, dead = false, asking = false, watch, scan = !forEdit && mode === 'code', lit = false;
  const off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; }, stop = () => { dead = true; scan = false; off(); document.removeEventListener('visibilitychange', watch); };
  const html = `<main class="cam"><div class="row" style="padding:8px 18px 14px">${ib('x', 'Close', 'data-back')}<h1 class="grow" style="font-size:21px">${forEdit ? 'New photo' : 'Add a record'}</h1><span id="fl" hidden>${ib('flash', 'Light', 'data-a="flash"')}</span></div>
  <div class="view"><video playsinline muted autoplay></video><div class="guide ${mode}"><i></i><i></i><i></i><i></i></div><div id="no" class="empty" hidden style="position:absolute;inset:0;justify-content:center;background:#17151a"></div></div>
  <div style="padding:18px 18px var(--bot);display:flex;flex-direction:column;gap:16px;align-items:center"><p id="tip" class="center" aria-live="polite">${TIP[mode]}</p>${forEdit ? '' : `<p id="once" class="center mut sm" style="margin-top:-10px" hidden>The first time downloads about 17 MB</p><div class="seg" id="md" style="width:100%">${modes()}</div>`}
  <div class="row" style="gap:44px"><button type="button" class="sq" aria-label="Choose from photos" data-a="pick">${ic('photo')}</button><button type="button" class="shut" aria-label="Take photo" data-a="shoot" disabled></button><span style="width:52px;flex:none"></span></div>
  ${forEdit ? '' : `<div class="row" style="gap:10px;width:100%">${btn('Search instead', 'find', 'ghost', '', 'style="font-size:15px"')}${btn('Type it myself', 'type', 'ghost', '', 'style="font-size:15px"')}</div>`}</div>
  <input type="file" accept="image/*" id="file" hidden></main>`;
  /* the guide square, in the video's own pixels */
  const boxOf = (v, g) => { const a = v.getBoundingClientRect(), b = g.getBoundingClientRect(), k = Math.max(a.width / v.videoWidth, a.height / v.videoHeight), ox = (a.width - v.videoWidth * k) / 2, oy = (a.height - v.videoHeight * k) / 2; return { x: (b.left - a.left - ox) / k, y: (b.top - a.top - oy) / k, w: b.width / k, h: b.height / k }; };
  const got = async (src, box) => { const read = mode === 'label' && !forEdit ? await square(src, box) : null, pic = await makePhoto(src, box); await took(pic, read); };
  const loop = async () => {
    const c = document.createElement('canvas');
    while (scan && !dead) {
      const v = $('video'); if (v?.videoWidth) {
        const b = boxOf(v, $('.guide')); c.width = Math.min(1000, Math.round(b.w)); c.height = Math.round(c.width * b.h / b.w); c.getContext('2d', { willReadFrequently: true }).drawImage(v, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
        const code = await read(c); if (code && scan && !dead) { scan = false; navigator.vibrate?.(60); startNewIfNone(); D.rec.barcode = code; label = null; findQ = code; await keep('/add/find'); return go('/add/find'); }
      }
      await new Promise(r => setTimeout(r, 180));
    }
  };
  /* Opens by itself. The phone asks for permission the first time; if it was refused, a button asks again. */
  const start = async () => {
    if (asking || dead || stream) return; asking = true; const v = $('.view video'), n = $('#no'), shut = $('.shut'), tip = $('#tip'); n.hidden = true; shut.disabled = true; tip.textContent = 'Opening the camera. Tap Allow if your phone asks.';
    try {
      const md = navigator.mediaDevices; if (!md?.getUserMedia) throw new Error('none');
      const size = { width: { ideal: 1920 }, height: { ideal: 1440 } };
      let s; try { s = await md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } }); } catch (e) { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; s = await md.getUserMedia({ audio: false, video: true }); }
      if (dead || document.hidden) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; v.muted = true; v.playsInline = true; v.onloadeddata = () => { shut.disabled = false; tip.textContent = TIP[mode]; if (scan) loop(); }; v.srcObject = s; v.play().catch(() => { });
      const track = s.getVideoTracks()[0]; track.onended = () => { if (stream === s) { off(); if (!dead && !document.hidden) start(); } }; $('#fl').hidden = !track.getCapabilities?.().torch;
    } catch (e) {
      if (dead) return; const no = e.name === 'NotAllowedError'; tip.textContent = ''; n.hidden = false;
      n.innerHTML = `<h2>${no ? 'The camera is off for Crate' : e.name === 'NotReadableError' ? 'Another app is using the camera' : 'No camera here'}</h2><p class="mut">${no ? 'Tap the button and choose Allow. If nothing happens, allow the camera for Crate in your phone settings.' : 'You can still add a picture you already have.'}</p><div class="col" style="gap:10px;width:260px">${btn('Turn on the camera', 'on', 's')}${btn('Choose from photos', 'pick', 'ghost s')}</div>`;
    } finally { asking = false; }
  };
  return {
    html, leave: () => { stop(); if (here() !== '/add/crop') pending = null; }, back: () => { const e = pending?.edit; pending = null; back(e ? '/edit/' + e : '/'); },
    after: async el => {
      const pickFile = async i => { const f = i.files[0]; i.value = ''; if (!f) return; try { pending = { ...pending, img: await loadImage(f) }; go('/add/crop'); } catch (e) { fail(e); } };
      $('#file', el).onchange = e => pickFile(e.target);
      watch = () => { if (document.hidden) off(); else if (!dead && !stream) start(); }; document.addEventListener('visibilitychange', watch);
      if (scan) $('.shut', el).style.visibility = 'hidden'; if (mode === 'label') getReader();
      return start();
    },
    acts: {
      pick: () => $('#file').click(), on: () => { asking = false; return start(); },
      shoot: async b => { const v = $('video'); if (!v.videoWidth) return; b.disabled = true; try { const x = boxOf(v, $('.guide')); scan = false; await got(v, { x: x.x, y: x.y + (x.h - x.w) / 2, s: x.w }); } catch (e) { fail(e); } finally { b.disabled = false; } },
      flash: async () => { lit = !lit; await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: lit }] }); },
      mode: b => { mode = b.dataset.v; const was = scan; scan = mode === 'code'; $('#md').innerHTML = modes(); $('.guide').className = 'guide ' + mode; $('.shut').style.visibility = scan ? 'hidden' : ''; if (stream) $('#tip').textContent = TIP[mode]; if (mode !== 'label') $('#once').hidden = true; if (scan && !was && stream) loop(); if (mode === 'label') getReader(); },
      find: () => { startNewIfNone(); findQ = ''; label = null; go('/add/find'); }, type: () => { startNewIfNone(); label = null; go('/add/details'); }
    }
  };
}
const startNewIfNone = () => { if (!N) startNew(); use(N); };
const modes = () => [['sleeve', 'Sleeve'], ['label', 'Label'], ['code', 'Barcode']].filter(([v]) => v !== 'label' || canRead()).map(([v, l]) => `<button type="button" data-a="mode" data-v="${v}" class="${v === mode ? 'on' : ''}" aria-pressed="${v === mode}">${l}${v === 'label' ? ' <small class="beta">Beta</small>' : ''}</button>`).join('');
async function getReader() {
  try { if (!await caches.has('reader-1') && mode === 'label' && $('#once')) $('#once').hidden = false; } catch { }
  warm().then(() => { if ($('#once')) $('#once').hidden = true; }, () => { });
}
/* The label at the size the reader likes, taken before the photo is made smaller for the shelf. */
async function square(src, b) { const n = Math.round(Math.min(1300, b.s)), c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(src, b.x, b.y, b.s, b.s, 0, 0, n, n); return createImageBitmap(c); }
async function took(pic, read) {
  const e = pending?.edit, home = pending?.d; pending = null;
  if (e) { if (E?.rec.id !== e) return go('/'); use(E); D.pic = pic; setPic(pic.photo); return history.go(home - history.state.d); }
  startNewIfNone(); const known = read ? '' : D.rec.title; if (!read || !D.pic) { D.pic = pic; setPic(pic.photo); } findQ = ''; label = read ? { img: read } : null; await keep(known ? '/add/details' : '/add/find'); go(known ? '/add/details' : '/add/find', true);
}

/* Drag and pinch a picked photo until the sleeve fills the square. */
export function crop() {
  const img = pending?.img; if (!img) return null; let x = 0, y = 0, k = 1, min = 1, W = 0; const pts = new Map(); let c;
  const put = () => { k = Math.max(min, Math.min(min * 6, k)); x = Math.min(0, Math.max(W - img.naturalWidth * k, x)); y = Math.min(0, Math.max(W - img.naturalHeight * k, y)); c.style.transform = `translate(${x}px,${y}px) scale(${k * img.naturalWidth / c.width})`; };
  const zoom = (f, cx, cy) => { const n = Math.max(min, Math.min(min * 6, k * f)); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; put(); };
  return {
    html: `<main class="page foot1">${head(mode === 'label' ? 'Fit the label' : 'Fit the sleeve', true)}<div class="crop" id="cr"><canvas></canvas></div><p class="mut center">Drag to move. Pinch or use the slider to zoom.</p><input type="range" id="z" aria-label="Zoom" min="0" max="100" value="0" style="accent-color:var(--o);height:32px"></main><div class="foot">${btn('Use this photo', 'use')}</div>`,
    after: el => {
      const b = $('#cr', el), z = $('#z', el); c = $('canvas', el); W = b.clientWidth; const m = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = img.naturalWidth * m; c.height = img.naturalHeight * m; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      k = min = W / Math.min(img.naturalWidth, img.naturalHeight); x = (W - img.naturalWidth * k) / 2; y = (W - img.naturalHeight * k) / 2; put();
      const sync = () => z.value = Math.log(k / min) / Math.log(6) * 100;
      b.onpointerdown = e => { b.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); };
      b.onpointermove = e => { if (!pts.has(e.pointerId)) return; const o = pts.get(e.pointerId), r = b.getBoundingClientRect(); if (pts.size === 1) { x += e.clientX - o[0]; y += e.clientY - o[1]; put(); } else { const p = [...pts].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(o[0] - p[0], o[1] - p[1]), d1 = Math.hypot(e.clientX - p[0], e.clientY - p[1]); if (d0 > 5) zoom(d1 / d0, (e.clientX + p[0]) / 2 - r.left, (e.clientY + p[1]) / 2 - r.top); sync(); } pts.set(e.pointerId, [e.clientX, e.clientY]); };
      b.onpointerup = b.onpointercancel = e => pts.delete(e.pointerId); b.onwheel = e => { e.preventDefault(); const r = b.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.08 : .92, e.clientX - r.left, e.clientY - r.top); sync(); };
      z.oninput = () => zoom(min * 6 ** (z.value / 100) / k, W / 2, W / 2);
    },
    acts: { use: async b => { b.disabled = true; try { const box = { x: -x / k, y: -y / k, s: W / k }, read = mode === 'label' && !pending?.edit ? await square(img, box) : null; await took(await makePhoto(img, box), read); } finally { b.disabled = false; } } }
  };
}

let findQ = '', picked = null; // picked: the match chosen last, kept for when you come back to it
/* Sites that do not let another web app read them: open their own search instead. */
const LOOK = {
  discogs: ['Discogs', q => q ? `https://www.discogs.com/search/?type=release&q=${q}` : 'https://www.discogs.com/search/'],
  bandcamp: ['Bandcamp', q => q ? `https://bandcamp.com/search?q=${q}` : 'https://bandcamp.com/'],
  deejay: ['deejay.de', q => q ? `https://www.deejay.de/${q}` : 'https://www.deejay.de/'],
  beatport: ['Beatport', q => q ? `https://www.beatport.com/search?q=${q}` : 'https://www.beatport.com/']
};
/* Look a saved record up again. What it finds goes into the edit screen, to check before saving. */
export function rescanSheet(id, before) {
  const step = to => async () => { if (before && !await before(to)) return; fromEdit = !!before; await closeSheet(); go(to + id, !!before); };
  openSheet(`${sheetHead('Rescan this record')}<div>${li('search', 'Title, tracks and genre', 'Looks the record up online', 'data-a="info"')}${li('mic', 'BPM and key', 'Listens while you play the record', 'data-a="ear"')}</div>`, { info: step('/rescan/'), ear: step('/analyse/') });
}
let fromEdit = false;
const looksLikeNumber = s => /^[\p{L}]{1,12}[\s\-_.]*\d{1,6}[\p{L}]{0,3}$/u.test(s.trim());
export function rescan({ id }) {
  const r = S.records.get(id); if (!r) return null; E = fresh(r); use(E);
  const e = E.rec; if (findFor !== id) { findFor = id; findQ = e.cat || (looksLikeNumber(e.title) ? e.title : [e.artist, e.title].filter(Boolean).join(' - ')) || e.barcode; }
  const s = findScreen(false), leave = s.leave; s.leave = () => { leave(); if (!['/edit/', '/rescan/'].some(p => here() === p + id) && here() !== '/autofill') { findFor = null; E = null; } };
  if (fromEdit) s.back = () => { fromEdit = false; go('/edit/' + id, true); }; return s;
}
/* Found tracks take the place of what was typed, but keep each track's own BPM, key, stickers and link. */
function mergeTracks(old, found) {
  const left = [...old], take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; }, got = found.map(t => [t, take(o => o.title.trim() && norm(o.title).trim() === norm(t.title).trim())]);
  const out = got.map(([t, o]) => { o = o || take(x => x.pos && x.pos.toUpperCase() === t.pos.toUpperCase()); return { ...(o || newTrack(t.pos)), pos: t.pos, title: t.title }; });
  return [...out, ...left.filter(o => o.title.trim() || o.bpm || o.key || o.link || o.note || o.moods.length)];
}
let findFor = null;
export function find() { findFor = null; return use(N) ? findScreen(true) : null; }
function findScreen(isNew) {
   let hits = [], sel = -1, info = null, run = 0;
  const cardHTML = () => { const h = hits[sel] || {}; return `<div class="row" style="gap:16px;align-items:flex-start"><div style="width:112px">${D.pic || D.rec.photo ? myCover(112) : info?.image || h.thumb ? `<div class="cov"><img class="in-view" alt="" src="${esc(info?.image || h.thumb)}" referrerpolicy="no-referrer"></div>` : cover('')}</div><div class="col grow">${info ? `<span class="fam" style="font-size:21px">${esc(info.title)}</span><span style="font-size:16px" class="mut">${esc(info.artist)}</span><span class="mut sm" style="margin-top:6px">${esc([info.label, info.cat].filter(Boolean).join(', '))}</span><span class="mut sm">${esc([info.year, info.format, plural(info.tracks.length, "track")].filter(Boolean).join(', '))}</span>` : '<div class="spin" style="margin-top:36px"></div>'}</div></div>
    ${info?.tracks.length ? `<div class="card" style="padding:4px 16px;gap:0">${info.tracks.map((t, i, a) => `<div class="track" style="min-height:46px${i === a.length - 1 ? ';border:0' : ''}"><span class="p">${esc(t.pos)}</span><span class="n">${esc(t.title)}</span></div>`).join('')}</div>` : ''}`; };
  const others = () => hits.length > (sel < 0 ? 0 : 1) ? `<div class="lab">${sel < 0 ? 'Closest matches' : 'Other matches'}</div><div role="radiogroup">${hits.map((h, i) => i === sel ? '' : `<button type="button" class="li" role="radio" aria-checked="false" data-a="sel" data-v="${i}" style="min-height:58px"><span class="col grow"><span class="b cut">${esc(h.name)}</span><span class="mut sm">${esc([h.sub, h.cat].filter(Boolean).join(' · '))}</span></span><span style="width:26px;height:26px;border-radius:50%;border:2px solid var(--mut)"></span></button>`).join('')}</div>` : '';
  const show = (h, foot = '') => { const r = $('#res'); if (!r) return; r.innerHTML = h + elsewhere(); $('#ft').innerHTML = (foot || '') + btn(hits.length ? 'None of these, type it' : 'Type it myself', 'type', 'ghost'); };
  const pick = async i => { sel = i; if (hits[i]) picked = { q: findQ, id: hits[i].id }; info = null; const my = ++run, h = hits[i]; draw(); try { const d = await getDetails(h); if (my !== run) return; info = d; draw(); } catch (e) { if (my === run) show(`<p class="mut lg">${esc(e.message)}</p>${others()}`); } };
  const draw = () => { $('h1').textContent = 'Is this the one?'; show(`${cardHTML()}${info?.url && siteName(info.src) ? `<p class="mut xs">${info.src === 'discogs' ? 'Data provided by' : 'Release data from'} <a href="${esc(info.url)}" target="_blank" rel="noopener" style="color:inherit">${siteName(info.src)}</a></p>` : ''}${others()}`, info ? btn('Yes, fill it in', 'yes') : ''); };
  const elsewhere = () => `${S.set.discogs ? '' : `<div class="card"><span class="b lg">Turn on Discogs</span><span class="mut sm">It lists far more underground vinyl than the free search Crate uses now. It takes a free account and about two minutes.</span><button type="button" class="btn s" data-go="/autofill">Turn it on</button></div>`}
    <div class="lab">Look on</div><div class="row" style="gap:8px;flex-wrap:wrap">${Object.entries(LOOK).map(([k, [n]]) => `<a class="chip" data-look="${k}" href="${LOOK[k][1]('')}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>
    <p class="mut sm">Found it there? Copy the link or the tracklist, then come back.</p>${btn('Paste a link or tracklist', 'paste', 'ghost s')}`;
  const paste = () => openSheet(`${sheetHead('Paste what you found')}<textarea class="in" id="px" rows="7" autofocus aria-label="Link or tracklist" placeholder="A link, or tracks like&#10;A1 First track&#10;B1 Second track" style="height:auto;padding:12px 14px;line-height:1.5;resize:none"></textarea><p class="mut sm" id="pe" role="status"></p>${btn('Read it', 'read')}`, {
    read: async () => {
      const t = $('#px').value.trim(), say = m => { const e = $('#pe'); if (e) e.textContent = m; }; if (!t) return say('Paste a link or a tracklist first.');
      const p = readPaste(t); let d = null;
      if (p.link?.id) { say('Reading it...'); try { d = await fromLink(p.link); } catch (e) { if (!p.tracks.length) return say(e.message); } }
      const ask4 = !d && !p.tracks.length && (p.link?.cat || p.title);
      if (ask4) { say('Looking it up...'); const h = await lookup(ask4).catch(() => []); if (!$('#px')) return; if (h[0]?.sure) { await closeSheet(); $('#q').value = ask4; return goFind(); } }
      if (!$('#px')) return;
      if (!d) { if (!p.tracks.length && !p.title) return say(p.link ? 'Crate cannot read that page. Copy its tracklist and paste that instead.' : 'No tracks found in that. Put each track on its own line.'); d = { pasted: true, src: p.link?.src || 'link', id: '', url: p.link?.url || '', title: p.title, artist: p.artist, label: '', cat: p.link?.cat || '', year: '', genre: '', format: '', videos: [], image: '', tracks: p.tracks }; }
      else if (p.tracks.length && !d.tracks.length) d.tracks = p.tracks;
      await closeSheet(); run++; sel = -1; info = d; view().scrollTop = 0; draw();
    }
  });
  /* From a label photo: read it, then look the numbers up one by one. */
  const fromLabel = async () => {
    const my = ++run, say = t => { if (my === run) show(`<div class="col center" style="align-items:center;gap:14px;padding:24px 0"><div class="spin"></div><p class="mut" role="status">${t}</p></div>`); };
    try {
      if (label.img) { say('Reading the label. The first time takes longer, because Crate fetches its reader.'); const img = label.img; label.img = null; try { label.lines = await readLabel(img); } catch (e) { console.error(e); label = null; if (my === run) show(`<p class="mut lg">The label reader did not start. ${navigator.onLine ? 'Try again, or type' : 'It needs the internet the first time. For now, type'} the catalogue number above.</p>`); return; } label.nums = numbers(label.lines); }
      if (my !== run) return; $('#q').value = findQ = label.nums[0] || bigWords(label.lines).slice(0, 2).join(' ');
      if (!findQ) return show(`<p class="mut lg">Crate could not read this label. Handwriting and fancy lettering are hard for it. Get closer and avoid glare, or type the number above.</p>${btn('Take it again', 'scan', 'ghost s')}`);
      say(`Read <b>${esc(findQ)}</b>. Looking it up…`); const r = await identify(label.lines); if (my !== run) return; hits = r; sel = -1;
      if (r[0]?.sure) { $('#q').value = findQ = r[0].q; return pick(0); }
      $('h1').textContent = r.length ? 'Is it one of these?' : 'Not found yet';
      show(r.length ? `${chips()}<p class="mut">Crate is not sure. Check before you pick one.</p>${others()}` : `${chips()}<p class="mut lg">Crate read the label but found no record for it. Tap another number, or correct it above.</p>`);
    } catch (e) { if (my === run) show(`${label?.nums ? chips() : ''}<p class="mut lg">${esc(e.message)}</p>`); }
  };
  /* What was found belongs to the text it was found with: once that changes it must go, or the wrong record could be filled in. */
  const typed = () => { const t = $('#q').value.trim(); if (t === findQ && (info || hits.length)) return; run++; hits = []; sel = -1; info = null; findQ = ''; $('h1').textContent = 'Fill it in for me'; show('', t ? btn('Find', 'go') : ''); };
  const chips = () => label?.nums?.length ? `<div class="lab">Read on the label</div><div class="row" style="gap:8px;flex-wrap:wrap">${label.nums.map(n => `<button type="button" class="chip" data-a="num" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '';
  const goFind = async () => {
    const t = $('#q').value.trim(); if (!t) return; findQ = t; const my = ++run; hits = []; sel = -1; show('<div class="spin" style="margin-top:30px"></div>'); $('#q').blur();
    try { const r = await lookup(t); if (my !== run) return; hits = r; const was = picked?.q === t ? r.findIndex(h => h.id === picked.id) : -1; if (was >= 0) return pick(was); if (r[0]?.sure) return pick(0); $('h1').textContent = r.length ? 'Is it one of these?' : 'Not found yet'; if (r.length) return show(`<p class="mut">Crate is not sure which one it is. Tap yours.</p>${others()}`); show(`<div class="empty" style="padding:24px 0"><h2>No match found</h2><p class="mut">${S.set.discogs ? 'Try the catalogue number printed on the spine or label, or the artist and title.' : 'Try the artist and title, or one of the sites below.'}</p></div>`); }
    catch (e) { if (my === run) show(`<div class="empty" style="padding:24px 0"><p class="mut lg">${esc(e.message)}</p>${btn('Try again', 'go', 'ghost s', '', 'style="width:auto"')}</div>`); }
  };
  return {
    html: `<main class="page foot2">${head(findQ ? 'Is this the one?' : 'Fill it in for me', true, isNew ? ib('photo', 'Back to the camera', 'data-a="scan"') : '')}
    <form class="row" style="gap:10px"><input class="in grow" id="q" style="height:50px" aria-label="Barcode, catalogue number or title" placeholder="Catalogue no., barcode or title" value="${esc(findQ)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="btn" style="width:auto;min-height:50px;border-radius:12px">Find</button></form>
    <div id="res" class="col" style="gap:16px"><div class="row" style="gap:16px;align-items:flex-start">${D.pic || D.rec.photo ? myCover(112) : ''}<p class="mut grow">The catalogue number is printed on the spine and the record's label, like <b>NV 007</b>. It gives the best match.</p></div>${elsewhere()}</div></main><div class="foot" id="ft">${btn('Type it myself', 'type', 'ghost')}</div>`,
    after: el => { fill(el); $('form', el).onsubmit = e => { e.preventDefault(); goFind(); }; $('#q', el).oninput = typed; const aim = e => { const a = e.target.closest('[data-look]'); if (a) a.href = LOOK[a.dataset.look][1](encodeURIComponent($('#q').value.trim() || findQ)); }; $('main', el).addEventListener('pointerdown', aim); $('main', el).addEventListener('click', aim); if (label && isNew && (label.img || label.lines && !findQ)) fromLabel(); else if (findQ) goFind(); }, leave: () => run++,
    acts: {
      paste, num: b => { $('#q').value = b.dataset.v; goFind(); }, go: goFind, sel: b => { view().scrollTop = 0; pick(+b.dataset.v); }, scan: () => go('/add'), type: () => { if (isNew && label?.nums?.[0] && !D.rec.cat) D.rec.cat = $('#q').value.trim() || label.nums[0]; return isNew ? go('/add/details') : go('/edit/' + D.rec.id, true); },
      yes: async () => {
        const r = D.rec, d = info; const got = { title: d.title, artist: d.artist, label: d.label, cat: d.cat, year: d.year, genre: d.genre, format: d.format };
        for (const k in got) if (got[k] || (isNew && !d.pasted)) r[k] = got[k]; if (isNew || d.videos?.length) r.videos = d.videos || []; if (d.url || isNew) r.ref = d.url ? { src: d.src, id: String(d.id || ''), url: d.url } : null;
        if (d.tracks.length) r.tracks = isNew ? d.tracks.map(t => ({ ...newTrack(t.pos), title: t.title })) : mergeTracks(r.tracks, d.tracks);
        if (!isNew) { await go('/edit/' + r.id, true); return toast('Filled in. Check it, then save.'); }
        await keep('/add/details'); go('/add/details');
      }
    }
  };
}

const nextPos = (rec, side) => side + (Math.max(0, ...rec.tracks.filter(t => sideOf(t.pos) === side).map(t => parseInt(t.pos.slice(side.length), 10) || 1)) + 1);
function detailsScreen(isNew) {
  const r = D.rec, sideHTML = ([k, ts], i) => `<div class="row"><h2 class="grow">${k ? 'Side ' + esc(k) : 'Tracks'}</h2>${i === 0 ? '<span class="mut sm center" style="width:70px">BPM</span>' : ''}</div>${ts.map(t => `<div class="row" style="gap:8px" data-t="${esc(t.id)}"><input class="in" data-f="pos" aria-label="Position" value="${esc(t.pos)}" maxlength="6" style="width:50px;padding:0 4px;text-align:center;border-color:transparent;color:var(--mut)" autocapitalize="characters"><input class="in grow" data-f="title" aria-label="${esc(t.pos)} title" placeholder="Track name" value="${esc(t.title)}" autocomplete="off"><input class="in bpm num" data-f="bpm" aria-label="${esc(t.pos)} BPM" inputmode="decimal" placeholder="BPM" value="${t.bpm || ''}"></div>`).join('')}<button type="button" class="link sm" style="margin:-8px 0" data-a="track" data-v="${esc(k)}">${ic('plus', 18)}Add a track${k ? ' to side ' + esc(k) : ''}</button>`;
  const more = r.label || r.cat || r.year || r.genre || r.barcode;
  const read1 = el => { $$('[data-t]', el).forEach(x => { const t = r.tracks.find(y => y.id === x.dataset.t); if (!t) return; t.pos = $('[data-f=pos]', x).value.trim().toUpperCase(); t.title = $('[data-f=title]', x).value; const b = cleanBpm($('[data-f=bpm]', x).value); if (b !== t.bpm) { const x = withValues(t, { bpm: b }, 'typed'); delete t.at; Object.assign(t, x); }; }); for (const k of ['title', 'artist', 'label', 'cat', 'year', 'genre', 'barcode']) r[k] = $('#' + k, el).value.trim(); };
  const app = () => $('#app'); let t;
  const dirty = () => { read1(app()); const j = x => JSON.stringify([x.title, x.artist, x.label, x.cat, x.year, x.genre, x.barcode, x.tracks.map(t => [t.pos, t.title, t.bpm])]); return !!D.pic || j(S.records.get(r.id)) !== j(r); };
  const check = () => {
    const bad = $$('.bpm', app()).find(i => i.value.trim() && !cleanBpm(i.value)); if (bad) { bad.focus(); toast('BPM should be a number from 40 to 300.'); return false; }
    read1(app()); if (!r.title) { $('#title').focus(); toast('Give the record a title first.'); return false; } return true;
  };
  return {
    html: `<main class="page foot1" style="gap:15px">${head(isNew ? 'Details' : 'Edit record', true)}<div class="row" style="gap:14px;align-items:flex-end"><div class="grow col" style="gap:12px">${field('Title', 'title', r.title)}${field('Artist', 'artist', r.artist)}</div><button type="button" class="col center" style="gap:6px;align-items:center" data-a="photo">${myCover(112)}<span class="sm" style="text-decoration:underline">${D.pic || r.photo ? 'Change photo' : 'Add a photo'}</span></button></div>
    ${sides(r).map(sideHTML).join('')}<button type="button" class="link" data-a="side">${ic('plus', 20)}Add a side</button>
    <details ${more ? 'open' : ''}><summary class="b" style="min-height:44px;display:list-item;padding:10px 0;cursor:pointer">Label, year and genre</summary><div class="col" style="gap:12px;padding-top:4px"><div class="row" style="gap:10px">${field('Label', 'label', r.label)}${field('Catalogue no.', 'cat', r.cat)}</div><div class="row" style="gap:10px">${field('Year', 'year', r.year, 'inputmode="numeric" maxlength="4"')}${field('Genre', 'genre', r.genre)}</div>${field('Barcode', 'barcode', r.barcode, 'inputmode="numeric"')}</div></details>
    <p class="mut xs">Leave a track name empty and it is dropped when you save.</p>${isNew ? '' : btn('Rescan', 'scan', 'ghost', 'search') + btn('Delete this record', 'del', 'none', 'trash')}</main><div class="foot">${isNew ? btn('Next: stickers', 'next') : btn('Save changes', 'save')}</div>`,
    after: el => { fill(el); el.oninput = () => { clearTimeout(t); t = setTimeout(() => { if (D && $('#title')) { read1(el); keep('/add/details'); } }, 400); }; }, leave: () => { clearTimeout(t); app().oninput = null; if (D && $('#title')) { read1(app()); if (isNew) keep('/add/details'); } },
    acts: {
      scan: () => rescanSheet(r.id, async to => { if (to === '/rescan/') { read1(app()); return true; } if (!dirty()) { await drop(); return true; } if (!check()) return false; await saveRecord(r, D.pic); await drop(); toast('Changes saved'); return true; }),
      photo: () => { pending = isNew ? null : { edit: r.id, d: history.state.d }; read1(app()); go('/add'); },
      track: b => { read1(app()); const s = b.dataset.v, x = newTrack(s ? nextPos(r, s) : String(r.tracks.length + 1)), at = r.tracks.findLastIndex(y => sideOf(y.pos) === s); r.tracks.splice(at + 1, 0, x); render().then(() => $(`[data-t="${x.id}"] [data-f=title]`)?.focus()); },
      side: () => { read1(app()); const used = sides(r).map(s => s[0]), k = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(c => !used.includes(c)) || 'Z'; const x = newTrack(k + '1'); r.tracks.push(x); render().then(() => $(`[data-t="${x.id}"] [data-f=title]`)?.focus()); },
      next: async () => { if (!check()) return; const same = list('records').find(x => x.id !== r.id && ((r.barcode && x.barcode === r.barcode) || (norm(x.title) === norm(r.title) && norm(x.artist) === norm(r.artist)))); await keep('/add/stickers'); await go('/add/stickers'); if (same) toast('You already have this one on your shelf.'); },
      save: async () => { if (!check()) return; const id = r.id; await saveRecord(r, D.pic); await drop(); toast('Saved'); back('/record/' + id); },
      del: async () => { if (!await ask('Delete this record?', `${esc(r.title)} will also leave any crate it is in. A backup you made earlier still has it.`, 'Delete it', true)) return; const { deleteRecord } = await import('../store.js'); await deleteRecord(r.id); await drop(); await go('/', true); toast('Deleted'); }
    },
    back: isNew ? undefined : async () => { if (dirty() && !await ask('Leave without saving?', 'Your changes to this record would be lost.', 'Leave', true)) return; await drop(); back('/record/' + r.id); }
  };
}
/* keeps edits in progress, unless the record was saved somewhere else since */
const fresh = r => E?.kind === 'edit' && E.rec.id === r.id && E.rec.updated === r.updated ? E : { rec: structuredClone(r), pic: null, kind: 'edit' };
export function details() { return use(N) ? detailsScreen(true) : null; }
export function edit({ id }) { const r = S.records.get(id); if (!r) return null; E = fresh(r); use(E); return detailsScreen(false); }

/* ---- one track: what is known about it, finding more, and a note ---- */
let tid = null, noteT;
const sayFrom = s => FROM[s] ? FROM[s][0].toUpperCase() + FROM[s].slice(1) : '';
function trackInfo(t) {
  const n = matchesOf(D.rec.id, t.id).length;
  const cell = (label, value, sub, name) => `<button type="button" class="card" data-a="type" aria-label="${name}. Change it" style="flex:1;min-width:0;gap:2px;text-align:left;align-items:flex-start"><span class="mut sm">${label}</span><span class="fam num" style="font-size:30px;line-height:1.15">${value || '–'}</span><span class="mut xs">${sub}</span></button>`;
  const heard = t.at && (source(t, 'bpm') === 'mic' || source(t, 'key') === 'mic') ? `<p class="mut sm" style="margin-top:-8px">Heard at ${esc(t.at.rpm)}, pitch ${t.at.pitch > 0 ? '+' : ''}${t.at.pitch}%.</p>` : '';
  return `<div class="row" style="gap:10px;flex-wrap:wrap"><span class="mut">Mood</span>${t.moods.length ? M(t.moods).map(m => `<span class="row" style="gap:6px">${dot(m, 16)}<span class="b">${esc(m.name)}</span></span>`).join('') : '<span>None yet, pick a sticker below</span>'}</div>
    <div class="row" style="gap:12px;align-items:stretch">${cell('BPM', t.bpm, t.bpm ? sayFrom(source(t, 'bpm')) : 'Not known yet', `BPM ${t.bpm || 'not known'}`)}${cell('Key', esc(t.key || ''), t.key ? `${esc(keyName(t.key))}<br>${sayFrom(source(t, 'key'))}` : 'Not known yet', `Key ${t.key ? esc(t.key) : 'not known'}`)}</div>${heard}
    <div class="row" style="gap:10px">${btn('Rescan', 're', 'ghost s', 'search')}${btn('Tap the beat', 'tap', 'ghost s', 'tap')}</div>${S.records.has(D.rec.id) ? btn(n ? `Mixes well with ${n}` : 'Add a track that mixes well', 'mix', 'ghost', 'pair', `data-v="${esc(t.id)}"`) : ''}`;
}
/* Notes, BPM and key are kept at once. On a saved record that must not also save stickers still being tried out. */
async function keepTrack(r, t, isNew) {
  const i = r.tracks.findIndex(x => x.id === t.id); if (i >= 0) r.tracks[i] = t; if (isNew) return keep('/add/stickers');
  const old = S.records.get(r.id); if (!old) return;
  await saveRecord({ ...old, tracks: old.tracks.map(x => { if (x.id !== t.id) return x; const y = { ...x, bpm: t.bpm }; for (const f of ['key', 'at', 'src', 'note']) if (t[f]) y[f] = t[f]; else delete y[f]; return y; }) });
}
async function saveNote(r, isNew) {
  if (isNew) { if (D?.rec === r) await keep('/add/stickers'); return; }
  const old = S.records.get(r.id); if (!old) return; const ch = r.tracks.some(t => { const o = old.tracks.find(x => x.id === t.id); return o && (o.note || '') !== (t.note || ''); }); if (!ch) return;
  await saveRecord({ ...old, tracks: old.tracks.map(x => { const n = r.tracks.find(t => t.id === x.id)?.note, y = { ...x }; if (n) y.note = n; else delete y.note; return y; }) });
}
const setValues = async (r, t, v, from, isNew) => { await keepTrack(r, withValues(t, v, from), isNew); await closeSheet(); const y = view().scrollTop; await render(); view().scrollTop = y; toast(`${t.pos || 'Track'} updated`); };
function typeValues(r, t, isNew) {
  const keys = Array.from({ length: 24 }, (_, i) => (i >> 1) + 1 + 'AB'[i % 2]);
  openSheet(`${sheetHead('BPM and key')}${field('BPM', 'tb', t.bpm || '', 'inputmode="decimal"')}<div class="field"><label for="tk">Key</label><select class="in" id="tk"><option value="">Not known</option>${keys.map(k => `<option value="${k}" ${k === t.key ? 'selected' : ''}>${k}, ${esc(keyName(k))}</option>`).join('')}</select></div>${btn('Save', 'ok')}`, {
    ok: async () => { const raw = $('#tb').value.trim(), bpm = cleanBpm(raw), key = $('#tk').value, v = {}; if (raw && !bpm) return toast('BPM should be a number from 40 to 300.'); if (bpm !== (t.bpm || null)) v.bpm = bpm; if (key !== (t.key || '')) v.key = key; if (!Object.keys(v).length) return closeSheet(); await setValues(r, t, v, 'typed', isNew); }
  });
}
function rescanTrack(r, t, isNew) {
  let hits = [];
  openSheet(`${sheetHead(`Rescan ${esc(t.pos)} ${esc(t.title)}`)}<div>${li('mic', 'Listen with the microphone', isNew ? 'Ready once the record is on your shelf' : 'Play the record near your phone for 30 seconds', `data-a="ear" ${isNew ? 'disabled' : ''}`)}</div><div id="rs" class="col" style="gap:4px" role="status"><div class="spin"></div></div><div>${li('out', 'Search the web', 'Opens a search for its BPM and key', 'data-a="web"')}${li('edit', 'Type them in', '', 'data-a="type"')}</div>`, {
    use: b => { const h = hits[+b.dataset.v]; return setValues(r, t, { ...(h.bpm ? { bpm: h.bpm } : {}), ...(h.key ? { key: h.key } : {}) }, h.from, isNew); },
    setup: async () => { await closeSheet(); go('/autofill'); },
    ear: async () => { await saveRecord(r, D?.pic); await closeSheet(); history.replaceState({ ...history.state, p: `/stickers/${r.id}/${t.id}` }, '', location.pathname + location.search); go(`/listen/${r.id}/${t.id}`); },
    web: () => { window.open('https://www.google.com/search?' + new URLSearchParams({ q: `${r.artist} "${t.title}" BPM key` }), '_blank', 'noopener'); },
    type: async () => { await closeSheet(); typeValues(r, t, isNew); }
  });
  hunt(r.artist, t.title).then(x => {
    const el = $('#rs'); if (!el) return; hits = x.hits; const where = [x.rb && 'your rekordbox', x.web && 'GetSongBPM'].filter(Boolean).join(' and ');
    el.innerHTML = hits.map((h, i) => li('check', [h.bpm && h.bpm + ' BPM', h.key && `${h.key}, ${esc(keyName(h.key))}`].filter(Boolean).join(' · '), `${sayFrom(h.from)}: ${esc(h.artist)}, ${esc(h.title)}`, `data-a="use" data-v="${i}"`, '<span class="b" style="color:var(--o)">Use</span>')).join('')
      + (hits.some(h => h.from === 'web') ? '<p class="mut xs">BPM and key data from <a href="https://getsongbpm.com" target="_blank" rel="noopener" style="color:inherit">GetSongBPM</a></p>' : '')
      + (!hits.length && where && !x.error ? `<p>This track is not in ${where}. Listening is the surest way for vinyl.</p>` : '') + (x.error ? `<p class="warn">${esc(x.error)}</p>` : '')
      + (!x.web ? li('search', 'Look it up online', 'Connect GetSongBPM, free', 'data-a="setup"') : '');
  }).catch(fail);
}
function stickerScreen(isNew) {
  const r = D.rec; if (tid && !r.tracks.some(t => t.id === tid)) tid = null;
  const named = r.tracks.filter(t => t.title.trim()), tr = r.tracks.find(t => t.id === tid), on = (tr || r).moods;
  const save = async () => { const x = await saveRecord(r, D.pic); await drop(); tid = null; return x; };
  return {
    html: `<main class="page ${isNew ? 'foot2' : 'foot1'}" style="gap:18px">${head(tr ? 'Track' : 'Stickers', true)}${tr ? `<div class="row" style="gap:16px">${myCover(84, 18)}<div class="col grow" style="min-width:0"><span class="fam" style="font-size:22px;overflow-wrap:anywhere">${esc(tr.title)}</span><span class="mut cut">${esc([tr.pos, r.artist].filter(Boolean).join(', '))}</span></div></div>` : `<div style="display:flex;justify-content:center">${myCover(200, 38)}</div>`}
    ${named.length ? seg([['rec', 'Whole record'], ['track', 'One track']], tr ? 'track' : 'rec', 'mode') : ''}
    ${tr ? `<div class="chips">${named.map(t => `<button type="button" class="chip ${t.id === tid ? 'on' : ''}" data-a="tr" data-v="${esc(t.id)}" aria-pressed="${t.id === tid}"><b>${esc(t.pos)}</b><span style="max-width:170px">${esc(t.title)}</span>${M(t.moods).map(m => dot(m, 14)).join('')}</button>`).join('')}</div>` : ''}
    ${tr ? trackInfo(tr) : ''}
    <div class="row"><h2 class="grow">${tr ? 'Mood stickers' : 'Your moods'}</h2><button type="button" class="link" data-a="new">New mood</button></div>
    <div class="mg ${tr ? 'mini' : ''}">${moods().map(m => `<button type="button" class="${on.includes(m.id) ? 'on' : ''}" aria-pressed="${on.includes(m.id)}" data-a="m" data-v="${esc(m.id)}">${dot(m, tr ? 26 : 44)}<span>${esc(m.name)}</span></button>`).join('')}</div>${tr ? `<div class="field"><label for="nt">Your note on this track</label><textarea class="in" id="nt" rows="3" maxlength="2000" placeholder="Like: long intro, mix out before the break">${esc(tr.note || '')}</textarea><span class="mut sm">Saved as you type</span></div>` : ''}</main>
    <div class="foot">${isNew ? btn('Save to shelf', 'save') + btn('Save and add another', 'again', 'ghost') : btn('Save', 'save')}</div>`,
    after: el => { fill(el); const nt = $('#nt', el); if (nt) nt.oninput = () => { if (nt.value.trim()) tr.note = nt.value; else delete tr.note; clearTimeout(noteT); noteT = setTimeout(() => saveNote(r, isNew), 500); }; $('.chip.on', el)?.scrollIntoView({ block: 'nearest', inline: 'center' }); },
    leave: () => { clearTimeout(noteT); if (tr) saveNote(r, isNew); },
    acts: {
      mix: b => pairSheet(r.id, b.dataset.v), re: () => rescanTrack(r, tr, isNew), tap: () => tapSheet(tr.pos, tr.title, bpm => setValues(r, tr, { bpm }, 'tap', isNew)), type: () => typeValues(r, tr, isNew),
      m: async b => { const o = tr || r, v = b.dataset.v; o.moods = o.moods.includes(v) ? o.moods.filter(x => x !== v) : [...o.moods, v]; const y = view().scrollTop; await render(); view().scrollTop = y; $(`.mg [data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); keep('/add/stickers'); },
      mode: b => { tid = b.dataset.v === 'track' ? named[0].id : null; render(); }, tr: b => { tid = b.dataset.v; render(); }, new: () => { keep('/add/stickers'); go('/mood/new'); },
      save: async b => { b.disabled = true; try { await save(); if (isNew) { await go('/', true); view().scrollTop = 0; toast('On your shelf'); } else back('/'); } finally { b.disabled = false; } },
      again: async b => { b.disabled = true; try { await save(); await go('/add', true); toast('On your shelf. Next one.'); } finally { b.disabled = false; } }
    }
  };
}
export function stickers() { return use(N)?.rec.title ? stickerScreen(true) : null; }
export function recordStickers({ id, tid: t }) { const r = S.records.get(id); if (!r) return null; if (E?.kind !== 'stick' || E.rec.id !== id) { E = { rec: structuredClone(r), pic: null, kind: 'stick' }; } if (E.from !== (t || null)) tid = E.from = t || null; use(E); const s = stickerScreen(false), leave = s.leave; s.leave = () => { leave(); if (!/^\/(stickers|mood|pair)\//.test(here())) E = null; }; return s; }
