import { errorText, $, $$, plural, here, view, esc, ic, dot, ib, btn, head, field, seg, li, toast, uid, ask, closeSheet, openSheet, sheetHead, showChip } from '../ui.js';
import * as db from '../db.js';
import { S, blank, newTrack, saveRecord, sides, sideOf, cleanBpm, moods, thumbBlob, photoBlob, norm, list, M, matchesOf } from '../store.js';
import { makePhoto, loadImage, sharp } from '../photo.js';
import { find as lookup, findMore, suggest, busy, details as getDetails, fromLink } from '../lookup.js';
import * as pile from '../pile.js';
import { readPaste, siteName } from '../paste.js';
import { read } from '../scan.js';
import { canRead, warm, readLabel, numbers, bigWords, identify } from '../label.js';
import { stickers as onCover, cover, fill } from '../covers.js';
import { go, back, render, fail } from '../app.js';
import { pairSheet } from './pairs.js';
import { heardFrom, hearIt } from './record.js';
import { keyName } from '../listen.js';
import { keyTag, keyFull, byName } from '../keyshow.js';
import { FROM, source, withValues, hunt } from '../tempo.js';
import { tapSheet } from './tapping.js';

/* The record being added or edited. New ones survive the app being closed halfway. */
let N = null, E = null, D = null, picURL = null, pending = null; // N: new one, E: edited one, D: the one on screen. {rec, pic, isNew, at, kind}
const use = d => { if (D !== d) { setPic(null); D = d; } return d; };
export async function loadDraft() { await pile.load().catch(() => { }); const d = await db.get('kv', 'draft').catch(() => null); if (d) N = { ...d, pic: d.pic ? { ...d.pic, photo: new Blob([d.pic.photo], { type: 'image/jpeg' }), thumb: new Blob([d.pic.thumb], { type: 'image/jpeg' }) } : null }; }
const keep = async at => { if (!D?.isNew) return; D.at = at; await db.put('kv', 'draft', { ...D, pic: D.pic ? { ...D.pic, photo: await D.pic.photo.arrayBuffer(), thumb: await D.pic.thumb.arrayBuffer() } : null }).catch(() => { }); };
export const hasDraft = () => N?.at && (N.pic || N.rec.title) ? N.at : null;
const drop = async () => { const n = D?.isNew; if (n) N = null; else E = null; use(null); if (n) await db.del('kv', 'draft').catch(() => { }); };
const setPic = b => { if (picURL) URL.revokeObjectURL(picURL); picURL = b ? URL.createObjectURL(b) : null; };
const startNew = () => { N = { rec: blank(), pic: null, isNew: true }; };
const myCover = (w, s) => { if (D.pic && !picURL) setPic(D.pic.photo); return `<div class="cw" style="width:${w}px">${picURL ? `<div class="cov"><img class="in-view" alt="Sleeve photo" src="${picURL}"></div>` : cover(D.rec)}${s ? onCover(D.rec.moods, s, 5) : ''}</div>`; };

const TIP = { sleeve: 'Line up the sleeve inside the corners', label: 'Take a photo of the round label in the middle of the record. Crate reads the words on it and shows records that match.', code: 'Point at the barcode on the back' };
/* mode stays as it was left, because records are often added one after another. label is what was read from the last label photo. */
let mode = 'sleeve', label = null, asked = 0, retake = false, swap = null, via = null, at = null, paint = null; // swap: the waiting photo that is taken again. via: where the page with all photos was opened from. at: the photo to show there. paint: draws the page again after an Undo.
// asked: how many photos were just added, so ask what is next. retake: the photo of the record being filled in is taken again
export function camera() {
  const forEdit = pending?.edit, one = () => forEdit || retake || swap; if (forEdit || swap) mode = 'sleeve'; if (one()) asked = 0; let stream, dead = false, asking = false, watch, scan = !forEdit && mode === 'code', lit = false;
  const off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; }, stop = () => { dead = true; scan = false; off(); document.removeEventListener('visibilitychange', watch); };
  const html = `<main class="cam"><div class="row" style="padding:8px 18px 14px"><span id="cx">${closer()}</span><h1 class="grow" style="font-size:21px">${one() ? 'New photo' : 'Add a record'}</h1><span id="fl" hidden>${ib('flash', 'Light', 'data-a="flash"')}</span></div>
  <div class="view"><video playsinline muted autoplay></video><div class="guide ${mode}"><i></i><i></i><i></i><i></i></div><div id="no" class="empty" hidden style="position:absolute;inset:0;justify-content:center;background:#17151a"></div></div>
  <div id="bx" style="padding:18px 18px var(--bot);display:flex;flex-direction:column;gap:16px;align-items:center">${controls(forEdit)}</div>
  <input type="file" accept="image/*" id="file" hidden></main>`;
  /* A photo of a sleeve joins the others, and Crate asks what is next. A label photo, or a new photo for one record, goes straight on. */
  const joins = () => !one() && mode !== 'label' && !N?.rec.title;
  const redraw = () => { $('#cx').innerHTML = closer(); $('#bx').innerHTML = controls(forEdit); const b = $('.shut'); if (b) { b.disabled = !(stream && $('.view video').videoWidth); if (scan) b.style.visibility = 'hidden'; } };
  /* the guide square, in the video's own pixels */
  const boxOf = (v, g) => { const a = v.getBoundingClientRect(), b = g.getBoundingClientRect(), k = Math.max(a.width / v.videoWidth, a.height / v.videoHeight), ox = (a.width - v.videoWidth * k) / 2, oy = (a.height - v.videoHeight * k) / 2; return { x: (b.left - a.left - ox) / k, y: (b.top - a.top - oy) / k, w: b.width / k, h: b.height / k }; };
  const got = async (src, box) => { const raw = await sharp(src); if (swap) { await swapIn(await makePhoto(src, box), raw); return history.back(); } if (joins()) return onPile(await makePhoto(src, box), raw); const read = mode === 'label' && !forEdit ? await square(src, box) : null, pic = await makePhoto(src, box); await took(pic, read, raw); };
  const onPile = async (pic, raw) => { await join(pic, raw); asked = 1; if (dead) return; navigator.vibrate?.(30); redraw(); };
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
    if (asking || dead || stream) return; asking = true; const v = $('.view video'), n = $('#no'), say = t => { const e = $('#tip'); if (e && !asked && !dead) e.textContent = t; }, shut = off => { const b = $('.shut'); if (b) b.disabled = off; }; n.hidden = true; shut(true); say('Opening the camera. Tap Allow if your phone asks.');
    try {
      const md = navigator.mediaDevices; if (!md?.getUserMedia) throw new Error('none');
      const size = { width: { ideal: 1920 }, height: { ideal: 1440 } };
      let s; try { s = await md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } }); } catch (e) { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; s = await md.getUserMedia({ audio: false, video: true }); }
      if (dead || document.hidden) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; v.muted = true; v.playsInline = true; v.onloadeddata = () => { shut(false); say(TIP[mode]); if (scan) loop(); }; v.srcObject = s; v.play().catch(() => { });
      const track = s.getVideoTracks()[0]; track.onended = () => { if (stream === s) { off(); if (!dead && !document.hidden) start(); } }; $('#fl').hidden = !track.getCapabilities?.().torch;
    } catch (e) {
      if (dead) return; const no = e.name === 'NotAllowedError'; say(''); n.hidden = false;
      n.innerHTML = `<h2>${no ? 'The camera is off for Crate' : e.name === 'NotReadableError' ? 'Another app is using the camera' : 'No camera here'}</h2><p class="mut">${no ? 'Tap the button and choose Allow. If nothing happens, allow the camera for Crate in your phone settings.' : 'You can still add a picture you already have.'}</p><div class="col" style="gap:10px;width:260px">${btn('Turn on the camera', 'on', 's')}${btn('Choose from photos', 'pick', 'ghost s')}</div>`;
    } finally { asking = false; }
  };
  const next = () => { asked = 0; redraw(); if (mode === 'code' && stream) { scan = true; redraw(); loop(); } };
  return {
    html, leave: () => { stop(); paint = null; if (here() !== '/add/crop') { pending = null; retake = false; swap = null; asked = 0; } }, back: () => { if (asked && pile.count() && !one()) return next(); const e = pending?.edit; pending = null; back(e ? '/edit/' + e : swap ? '/add/photos' : '/'); },
    after: async el => {
      paint = () => { if (!one()) asked = 1; redraw(); };
      const pickFile = async i => {
        const fs = [...i.files], f = fs[0]; i.value = ''; if (!f) return;
        if (fs.length > 1 && joins()) { let bad = 0; for (const x of fs) try { const m = await loadImage(x), w = m.naturalWidth, h = m.naturalHeight, s = Math.min(w, h); await onPile(await makePhoto(m, { x: (w - s) / 2, y: (h - s) / 2, s }), await sharp(m)); } catch (e) { bad++; } asked = fs.length - bad; if (!dead) redraw(); if (bad) toast(`${plural(bad, 'picture')} could not be opened`); return; }
        try { pending = { ...pending, img: await loadImage(f) }; go('/add/crop'); } catch (e) { fail(e); } };
      /* Back from filling one in without choosing anything: its photo goes back to the others. */
      if (joins() && N?.pic) { await putBack(); asked = 1; if (dead) return; redraw(); }
      $('#file', el).onchange = e => pickFile(e.target);
      watch = () => { if (document.hidden) off(); else if (!dead && !stream) start(); }; document.addEventListener('visibilitychange', watch);
      if (scan && $('.shut', el)) $('.shut', el).style.visibility = 'hidden'; if (mode === 'label') getReader();
      return start();
    },
    acts: {
      pick: () => { const f = $('#file'); f.multiple = joins(); f.click(); },
      next, waiting: () => { via = 'camera'; at = null; return go('/add/photos'); },
      again: async () => { const undo = await pile.remove(pile.last().id); asked = 0; redraw(); gone(undo); },
      fill: b => fillIn(b, pile.last().id),
      done: b => savePile(b), on: () => { asking = false; return start(); },
      shoot: async b => { const v = $('video'); if (!v.videoWidth) return; b.disabled = true; try { const x = boxOf(v, $('.guide')); scan = false; await got(v, { x: x.x, y: x.y + (x.h - x.w) / 2, s: x.w }); } catch (e) { fail(e); } finally { b.disabled = false; } },
      flash: async () => { lit = !lit; await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: lit }] }); },
      mode: b => { mode = b.dataset.v; const was = scan; scan = mode === 'code'; $('#md').innerHTML = modes(); $('.guide').className = 'guide ' + mode; $('.shut').style.visibility = scan ? 'hidden' : ''; if (stream) $('#tip').textContent = TIP[mode]; if (mode !== 'label') $('#once').hidden = true; if (scan && !was && stream) loop(); if (mode === 'label') getReader(); },
      find: () => { startNewIfNone(); findQ = ''; label = null; go('/add/find'); }, type: () => { startNewIfNone(); label = null; go('/add/details'); }
    }
  };
}
const closer = () => asked && pile.count() ? ib('back', 'Back to the camera', 'data-back') : ib('x', 'Close', 'data-back');
const swapIn = async (pic, raw) => { const id = swap; swap = null; at = id; await pile.replace(id, pic, raw); };
/* Says that a photo is deleted, and brings it back when that was a mistake. */
const gone = (undo, id) => toast('Photo deleted', 'Undo', async () => { await undo(); if (id) at = id; if (paint) await paint(); else if (here() === '/') render(); });
/* Goes on with one of the waiting photos. A record that was being filled in and has a photo waits in its place. */
async function fillIn(b, id) {
  b.disabled = true; if (N?.pic && N.rec.title) await pile.add(N.pic, null, N.rec);
  const x = await pile.open(id); N = { ...x, isNew: true }; use(N); findQ = ''; label = null; await keep('/add/find'); await pile.forget(id); await go('/add/find');
}
export const fromShelf = () => { via = 'shelf'; at = null; };
/* The photos that wait, one at a time: swipe to the others, delete one, take it again or fill it in. */
export async function photos() {
  await putBack(); if (!pile.count()) return null; let i = 0, big = new Map(), dead = false;
  const w2 = 'style="font-size:15px"', P = pile.all, reel = () => $('.reel'), step = () => { const r = reel(), a = r.children; return a.length > 1 ? a[1].offsetLeft - a[0].offsetLeft : 1; };
  /* The one on screen and its neighbours are shown sharp, the rest small, so that a big pile stays light. */
  const sharpen = async () => {
    const near = P().slice(Math.max(0, i - 1), i + 2).map(x => x.id);
    for (const [id, u] of big) if (!near.includes(id)) { const m = $(`[data-p="${id}"]`), x = P().find(y => y.id === id); if (m && x) m.src = x.url; if (u) URL.revokeObjectURL(u); big.delete(id); }
    for (const id of near) if (!big.has(id)) { big.set(id, ''); const x = await pile.open(id).catch(() => null), m = $(`[data-p="${id}"]`); if (!x || !m || dead || !big.has(id)) continue; const u = URL.createObjectURL(x.pic.photo); big.set(id, u); m.src = u; }
  };
  const tell = () => { const n = P().length; $('h1').textContent = `Photo ${i + 1} of ${n}`; [...reel().children].forEach((x, k) => x.classList.toggle('on', k === i)); at = P()[i].id; sharpen(); };
  const place = () => { const r = reel(); if (r) r.scrollLeft = i * step(); };
  const fillReel = () => {
    const n = P().length, k = P().findIndex(x => x.id === at); i = k < 0 ? n - 1 : k; for (const u of big.values()) if (u) URL.revokeObjectURL(u); big.clear();
    reel().innerHTML = P().map((x, k) => `<img alt="Photo ${k + 1}" data-p="${x.id}" src="${x.url}" draggable="false">`).join(''); $('#sw').style.visibility = n > 1 ? '' : 'hidden'; $('[data-a=done] span').textContent = `Save ${plural(n, 'record')}`; place(); tell();
  };
  const camera = () => via === 'camera' ? back('/add') : go('/add', via === 'shelf');
  return {
    html: `<main class="cam"><div class="row" style="padding:8px 18px 14px">${ib('back', 'Back', 'data-back')}<h1 class="grow" style="font-size:21px" aria-live="polite">Photos</h1></div>
  <div class="reelb"><div class="reel" tabindex="0" role="group" aria-label="Your photos"></div></div>
  <div style="padding:14px 18px var(--bot);display:flex;flex-direction:column;gap:12px"><p id="sw" class="center mut sm">Swipe to see the others</p>
  <div class="row" style="gap:10px">${btn('Delete', 'bin', 'ghost', 'trash', w2)}${btn('Take again', 'again', 'ghost', '', w2)}</div>${btn('Fill in now', 'fill', 'ghost', '', w2)}
  <div class="row" style="gap:10px">${btn('Next photo', 'next', 'ghost', '', w2)}${btn('Save', 'done', '', '', w2)}</div></div></main>`,
    leave: () => { dead = true; paint = null; removeEventListener('resize', place); for (const u of big.values()) if (u) URL.revokeObjectURL(u); },
    after: el => {
      paint = fillReel; fillReel(); addEventListener('resize', place); const r = reel();
      r.onscroll = () => { const k = Math.max(0, Math.min(P().length - 1, Math.round(r.scrollLeft / step()))); if (k !== i && P().length) { i = k; tell(); } };
      r.onclick = e => { const k = [...r.children].indexOf(e.target); if (k >= 0 && k !== i) r.scrollTo({ left: k * step(), behavior: 'smooth' }); };
    },
    acts: {
      bin: async b => { b.disabled = true; try { const { id } = P()[i], undo = await pile.remove(id); if (P().length) { at = P()[Math.min(i, P().length - 1)].id; fillReel(); } else await camera(); gone(undo, id); } finally { b.disabled = false; } },
      again: () => { swap = P()[i].id; return go('/add'); }, fill: b => fillIn(b, P()[i].id), next: camera, done: b => savePile(b)
    }
  };
}
/* What is under the camera: the shutter, or what to do with the photo that was just taken. */
const controls = forEdit => {
  const n = pile.count(), wide = 'style="font-size:15px"';
  if (asked && n && !forEdit) return `<p id="tip" class="center" aria-live="polite">${asked > 1 ? `${asked} photos are added` : `Photo ${n} is taken`}</p>
  <div class="row" style="gap:16px;width:100%"><button type="button" class="row grow" style="gap:16px" data-a="waiting" aria-label="See ${n === 1 ? 'the photo' : `all ${n} photos`}"><img alt="" class="lastp" src="${pile.last().url}"><span class="col grow"><span class="b lg">What next?</span><span class="mut sm num">${plural(n, 'photo')} waiting</span></span></button>${asked > 1 ? '' : '<button type="button" class="link sm" data-a="again">Take again</button>'}</div>
  <div class="row" style="gap:10px;width:100%">${asked > 1 ? '' : btn('Fill in now', 'fill', 'ghost', '', wide)}${btn('Next photo', 'next', '', '', wide)}</div>${btn(`Save ${plural(n, 'record')}`, 'done', 'ghost')}`;
  return `<p id="tip" class="center" aria-live="polite">${TIP[mode]}</p>${forEdit || retake || swap ? '' : `<p id="once" class="center mut sm" style="margin-top:-10px" hidden>The first time downloads about 17 MB</p><div class="seg" id="md" style="width:100%">${modes()}</div>`}
  <div class="row" style="gap:36px"><button type="button" class="sq" style="margin:0 6px" aria-label="Choose from photos" data-a="pick">${ic('photo')}</button><button type="button" class="shut" aria-label="Take photo" data-a="shoot" disabled></button><span style="width:64px;flex:none">${n && !forEdit && !retake && !swap ? `<button type="button" class="held-n" data-a="waiting" aria-label="${plural(n, 'photo')} waiting. See ${n === 1 ? 'it' : 'them'}"><img alt="" src="${pile.last().url}"><b class="num">${n}</b></button>` : ''}</span></div>
  ${forEdit || retake || swap ? '' : `<div class="row" style="gap:10px;width:100%">${btn('Search instead', 'find', 'ghost', '', wide)}${btn('Type it myself', 'type', 'ghost', '', wide)}</div>`}`;
};
/* The photos wait in the pile, also when Crate is closed, until this button is pressed. */
async function savePile(b) {
  b.disabled = true; const say = $('span', b), n = pile.count();
  try { await pile.save(i => { if (say) say.textContent = `Saving ${i} of ${n}`; }); } catch (e) { b.disabled = false; throw e; }
  asked = 0; await go('/', true); view().scrollTop = 0; toast(`${plural(n, 'record')} saved. Fill them in when you like.`);
}
/* From any page of adding a record: keep the photo now, fill in the rest another time. */
const canSkip = isNew => isNew && !!D.pic;
async function skipInfo() { await pile.add(D.pic, null, D.rec); await drop(); retake = false; asked = 1; await go('/add'); }
const startNewIfNone = () => { if (!N) startNew(); use(N); };
const modes = () => [['sleeve', 'Sleeve'], ['label', 'Label'], ['code', 'Barcode']].filter(([v]) => v !== 'label' || canRead()).map(([v, l]) => `<button type="button" data-a="mode" data-v="${v}" class="${v === mode ? 'on' : ''}" aria-pressed="${v === mode}">${l}${v === 'label' ? ' <small class="beta">Beta</small>' : ''}</button>`).join('');
async function getReader() {
  try { if (!await caches.has('reader-1') && mode === 'label' && $('#once')) $('#once').hidden = false; } catch { }
  warm().then(() => { if ($('#once')) $('#once').hidden = true; }, () => { });
}
/* The label at the size the reader likes, taken before the photo is made smaller for the shelf. */
async function square(src, b) { const n = Math.round(Math.min(1300, Math.max(640, b.s))), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, b.x, b.y, b.s, b.s, 0, 0, n, n); return createImageBitmap(c); }
/* A photo that was being filled in, but has no title yet, waits with the others. It goes in first, so that the newest photo is always the last one. */
const putBack = async () => { if (!N?.pic || N.rec.title) return; const n = N; use(n); await pile.add(n.pic, null, n.rec); await drop(); };
const join = async (pic, raw) => { await putBack(); await pile.add(pic, raw); };

async function took(pic, read, raw) { retake = false;
  const e = pending?.edit, home = pending?.d; pending = null;
  if (e) { if (E?.rec.id !== e) return go('/'); use(E); D.pic = pic; setPic(pic.photo); if (raw && E.rec.todo) await pile.keepSharp(e, raw); return history.go(home - history.state.d); }
  startNewIfNone(); const known = read ? '' : D.rec.title; if (!read || !D.pic) { D.pic = pic; setPic(pic.photo); if (raw) await pile.keepSharp(D.rec.id, raw).catch(() => { }); } findQ = ''; label = read ? { img: read, id: D.rec.id } : null; await keep(known ? '/add/details' : '/add/find'); go(known ? '/add/details' : '/add/find', true);
}

/* Drag and pinch a picked photo until the sleeve fills the square. */
export function crop() {
  const img = pending?.img; if (!img) return null;
  return zoomScreen(img, mode === 'label' ? 'Fit the label' : 'Fit the sleeve', 'Drag to move. Pinch or use the slider to zoom.', 'Use this photo', async box => { const read = mode === 'label' && !pending?.edit ? await square(img, box) : null; const pic = await makePhoto(img, box), raw = await sharp(img); if (swap) { await swapIn(pic, raw); pending = null; return history.go(-2); } if (!pending?.edit && !retake && mode !== 'label' && !N?.rec.title) { await join(pic, raw); pending = null; asked = 1; return back('/add'); } await took(pic, read, raw); });
}
/* Zoom in on the label in the photo that was taken, as sharp as it was, and read only that part. */
export async function readCode() {
  if (!D || !canRead()) return null; const id = D.rec.id, b = await pile.sharpOf(id) || D.pic?.photo || await photoBlob(id); if (!b) return null; const img = await loadImage(b); warm().catch(() => { });
  return zoomScreen(img, 'Zoom in on the label', 'Drag and pinch until the label fills the square. The first time downloads about 17 MB.', 'Read it', async box => { label = { img: await square(img, box), id }; findQ = ''; back(); });
}
function zoomScreen(img, title, tip, ok, use) {
  let x = 0, y = 0, k = 1, min = 1, W = 0; const pts = new Map(); let c;
  const put = () => { k = Math.max(min, Math.min(min * 6, k)); x = Math.min(0, Math.max(W - img.naturalWidth * k, x)); y = Math.min(0, Math.max(W - img.naturalHeight * k, y)); c.style.transform = `translate(${x}px,${y}px) scale(${k * img.naturalWidth / c.width})`; };
  const zoom = (f, cx, cy) => { const n = Math.max(min, Math.min(min * 6, k * f)); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; put(); };
  return {
    html: `<main class="page foot1">${head(title, true)}<div class="crop" id="cr"><canvas></canvas></div><p class="mut center">${tip}</p><input type="range" id="z" aria-label="Zoom" min="0" max="100" value="0" style="accent-color:var(--o);height:32px"></main><div class="foot">${btn(ok, 'use')}</div>`,
    after: el => {
      const b = $('#cr', el), z = $('#z', el); c = $('canvas', el); W = b.clientWidth; const m = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = img.naturalWidth * m; c.height = img.naturalHeight * m; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      k = min = W / Math.min(img.naturalWidth, img.naturalHeight); x = (W - img.naturalWidth * k) / 2; y = (W - img.naturalHeight * k) / 2; put();
      const sync = () => z.value = Math.log(k / min) / Math.log(6) * 100;
      b.onpointerdown = e => { b.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); };
      b.onpointermove = e => { if (!pts.has(e.pointerId)) return; const o = pts.get(e.pointerId), r = b.getBoundingClientRect(); if (pts.size === 1) { x += e.clientX - o[0]; y += e.clientY - o[1]; put(); } else { const p = [...pts].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(o[0] - p[0], o[1] - p[1]), d1 = Math.hypot(e.clientX - p[0], e.clientY - p[1]); if (d0 > 5) zoom(d1 / d0, (e.clientX + p[0]) / 2 - r.left, (e.clientY + p[1]) / 2 - r.top); sync(); } pts.set(e.pointerId, [e.clientX, e.clientY]); };
      b.onpointerup = b.onpointercancel = e => pts.delete(e.pointerId); b.onwheel = e => { e.preventDefault(); const r = b.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.08 : .92, e.clientX - r.left, e.clientY - r.top); sync(); };
      z.oninput = () => zoom(min * 6 ** (z.value / 100) / k, W / 2, W / 2);
    },
    acts: { use: async b => { b.disabled = true; try { await use({ x: -x / k, y: -y / k, s: W / k }); } finally { b.disabled = false; } } }
  };
}

let findQ = '', byWord = false, picked = null; // byWord: found while typing. picked: the match chosen last, kept for when you come back to it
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
  const s = findScreen(false), leave = s.leave; s.leave = () => { leave(); if (!['/edit/', '/rescan/'].some(p => here() === p + id) && !['/autofill', '/add/read'].includes(here())) { findFor = null; E = null; } };
  if (fromEdit) s.back = () => { fromEdit = false; go('/edit/' + id, true); }; return s;
}
/* Found tracks take the place of what was typed, but keep each track's own BPM, key, stickers and link. */
function mergeTracks(old, found) {
  const left = [...old], take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; }, got = found.map(t => [t, take(o => o.title.trim() && norm(o.title).trim() === norm(t.title).trim())]);
  const out = got.map(([t, o]) => { o = o || take(x => x.pos && x.pos.toUpperCase() === t.pos.toUpperCase()); return { ...(o || newTrack(t.pos)), pos: t.pos, title: t.title, ...(t.len && !o?.typed ? { len: t.len } : {}) }; });
  return [...out, ...left.filter(o => o.title.trim() || o.bpm || o.key || o.link || o.note || o.moods.length)];
}
let findFor = null;
export function find() { findFor = null; return use(N) ? findScreen(true) : null; }
function findScreen(isNew) {
   let hits = [], sel = -1, info = null, run = 0, more = false, timer = 0, shown = 0; const todo = !isNew && D.rec.todo, mine = () => label?.id === D.rec.id;
  const reader = () => canRead() && (D.pic || D.rec.photo) ? btn('Read the label in my photo', 'eye', 'ghost s', 'search') : '';
  const cardHTML = () => { const h = hits[sel] || {}; return `<div class="row" style="gap:16px;align-items:flex-start"><div style="width:112px">${D.pic || D.rec.photo ? myCover(112) : info?.image || h.thumb ? `<div class="cov"><img class="in-view" alt="" src="${esc(info?.image || h.thumb)}" referrerpolicy="no-referrer"></div>` : cover('')}</div><div class="col grow">${info ? `<span class="fam" style="font-size:21px">${esc(info.title)}</span><span style="font-size:16px" class="mut">${esc(info.artist)}</span><span class="mut sm" style="margin-top:6px">${esc([info.label, info.cat].filter(Boolean).join(', '))}</span><span class="mut sm">${esc([info.year, info.format, plural(info.tracks.length, "track")].filter(Boolean).join(', '))}</span>` : '<div class="spin" style="margin-top:36px"></div>'}</div></div>
    ${info?.tracks.length ? `<div class="card" style="padding:4px 16px;gap:0">${info.tracks.map((t, i, a) => `<div class="track" style="min-height:46px${i === a.length - 1 ? ';border:0' : ''}"><span class="p">${esc(t.pos)}</span><span class="n">${esc(t.title)}</span></div>`).join('')}</div>` : ''}`; };
  const others = () => (hits.length > (sel < 0 ? 0 : 1) ? `<div class="lab">${sel < 0 ? 'Matches' : 'Other matches'}</div><div id="hits">${hits.map((h, i) => i === sel ? '' : `<div class="hit"><button type="button" class="row grow" data-a="sel" data-v="${i}" aria-label="See ${esc(h.name)}"><span class="cov" style="width:60px;flex:none;border-radius:5px"><span class="ph">${ic('disc', 24)}</span>${h.thumb ? `<img alt="" class="in-view" loading="lazy" referrerpolicy="no-referrer" src="${esc(h.thumb)}">` : ''}</span><span class="col grow">${h.best ? '<span class="best sm">Best match</span>' : ''}<span class="b two">${esc(h.name)}</span><span class="mut sm">${esc([h.cat, h.sub].filter(Boolean).join(', '))}</span></span></button><button type="button" class="add1" data-a="add" data-v="${i}" aria-label="Add ${esc(h.name)}">Add</button></div>`).join('')}</div>${sel < 0 && hits.some(h => h.src === 'discogs') ? '<p class="mut xs">Data provided by <a href="https://www.discogs.com" target="_blank" rel="noopener" style="color:inherit">Discogs</a></p>' : ''}` : '')
    + (S.set.discogs && !more && findQ ? btn('Show more from Discogs', 'wide', 'ghost s') : '');
  const show = (h, foot = '') => { const r = $('#res'); if (!r) return; r.innerHTML = h + elsewhere(); $('#ft').innerHTML = (foot || '') + low(); };
  const low = () => canSkip(isNew) ? `<div class="row" style="gap:10px">${btn('Type it myself', 'type', 'ghost s')}${btn('Skip info', 'skip', 'ghost s')}</div>` : btn('Type it myself', 'type', 'ghost');
  const pick = async i => { sel = i; if (hits[i]) picked = { q: findQ, id: hits[i].id }; info = null; const my = ++run, h = hits[i]; draw(); try { const d = await getDetails(h); if (my !== run) return; info = d; draw(); } catch (e) { if (my === run) show(`<p class="mut lg">${esc(errorText(e))}</p>${others()}`); } };
  const draw = () => { $('h1').textContent = 'Is this the one?'; show(`${cardHTML()}${info?.url && siteName(info.src) ? `<p class="mut xs">${info.src === 'discogs' ? 'Data provided by' : 'Release data from'} <a href="${esc(info.url)}" target="_blank" rel="noopener" style="color:inherit">${siteName(info.src)}</a></p>` : ''}${others()}`, info ? btn(isNew || todo ? 'Add this one' : 'Yes, fill it in', 'yes') : ''); };
  const elsewhere = () => `${S.set.discogs ? '' : `<div class="card"><span class="b lg">Turn on Discogs</span><span class="mut sm">It lists far more underground vinyl than the free search Crate uses now. It takes a free account and about two minutes.</span><button type="button" class="btn s" data-go="/autofill">Turn it on</button></div>`}
    <div class="lab">Look on</div><div class="row" style="gap:8px;flex-wrap:wrap">${Object.entries(LOOK).filter(([k]) => k !== 'discogs' || !S.set.discogs).map(([k, [n]]) => `<a class="chip" data-look="${k}" href="${LOOK[k][1]('')}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>
    <p class="mut sm">Found it there? Copy the link or the tracklist, then come back.</p>${btn('Paste a link or tracklist', 'paste', 'ghost s')}`;
  const paste = () => openSheet(`${sheetHead('Paste what you found')}<textarea class="in" id="px" rows="7" autofocus aria-label="Link or tracklist" placeholder="A link, or tracks like&#10;A1 First track&#10;B1 Second track" style="height:auto;padding:12px 14px;line-height:1.5;resize:none"></textarea><p class="mut sm" id="pe" role="status"></p>${btn('Read it', 'read')}`, {
    read: async () => {
      const t = $('#px').value.trim(), say = m => { const e = $('#pe'); if (e) e.textContent = m; }; if (!t) return say('Paste a link or a tracklist first.');
      const p = readPaste(t); let d = null;
      if (p.link?.id) { say('Reading it...'); try { d = await fromLink(p.link); } catch (e) { if (!p.tracks.length) return say(errorText(e)); } }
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
      if (label.img) { say('Reading the label. The first time takes longer, because Crate fetches its reader.'); const img = label.img; label.img = null; try { label.lines = await readLabel(img); } catch (e) { console.error(e); label = null; if (my === run) show(`<p class="mut lg">The label reader did not start. ${navigator.onLine ? 'Try again, or type' : 'It needs the internet the first time. For now, type'} words from the label above.</p>`); return; } label.nums = numbers(label.lines); }
      if (my !== run) return; label.words = bigWords(label.lines); findQ = label.nums[0] || label.words.slice(0, 2).join(' '); $('#q').value = '';
      if (!findQ) return show(`<p class="mut lg">Crate could not read this label. Handwriting and fancy lettering are hard for it. Get closer and avoid glare, or type any word you can read above.</p>${reader()}${isNew ? btn('Take it again', 'scan', 'ghost s') : ''}`);
      say(`Read ${[...label.nums.slice(0, 1), ...label.words.slice(0, 3)].map(x => `<b>${esc(x)}</b>`).join(', ')}. Looking for records with these words…`); const r = await identify(label.lines); if (my !== run) return; hits = r; sel = -1; byWord = false;
      $('h1').textContent = r.length ? 'Is it one of these?' : 'Not found yet';
      show(r.length ? `${others()}${chips()}` : `<p class="mut lg">Crate read the label but found no record for it.</p>${chips()}${reader()}${others()}`);
    } catch (e) { if (my === run) show(`${label?.nums ? chips() : ''}<p class="mut lg">${esc(errorText(e))}</p>`); }
  };
  /* Matches appear while someone types. The old ones fade and cannot be pressed until the new ones are there, so the wrong record is never added. */
  const intro = () => `<div class="row" style="gap:16px;align-items:flex-start">${D.pic || D.rec.photo ? myCover(112) : ''}<p class="mut grow">Type any words you can read on the record: the artist, a track, the label or the number. Matches appear as you type.</p></div>${reader()}`;
  const typed = () => {
    const t = $('#q').value.trim(); if (t === findQ && hits.length && sel < 0) return; run++; clearTimeout(timer); findQ = ''; more = false; $('h1').textContent = 'Fill it in for me';
    if (t.length < 3) { hits = []; sel = -1; info = null; return show(`${label?.words && mine() ? chips() : intro()}`); }
    const old = $('#hits'); if (old && sel < 0) { old.inert = true; old.classList.add('wait'); } else { hits = []; show('<div class="spin" style="margin-top:20px"></div>'); } sel = -1; info = null;
    timer = setTimeout(live, !S.set.discogs ? 1100 : busy() ? 3000 : 500);
  };
  const live = async () => {
    const box = $('#q'); if (!box) return; const t = box.value.trim(), my = ++run; if (t.length < 3) return;
    try { const r = await suggest(t); if (my !== run) return; hits = r; findQ = t; byWord = true; sel = -1; info = null; shown = Date.now(); $('h1').textContent = r.length ? 'Is it one of these?' : 'Not found yet'; show(r.length ? `${others()}${mine() ? chips() : ''}` : `<p class="mut lg">Nothing matches all of that yet. Try fewer words, or other ones from the label.</p>${mine() ? chips() : ''}${reader()}${others()}`); }
    catch (e) { if (my === run) { hits = []; show(`<p class="mut lg">${esc(errorText(e))}</p>${reader()}`, btn('Try again', 'go')); } }
  };
  /* What was read from the label. Tapping words searches with them, so one that was misread can be left out. */
  const chips = () => { const all = [...label?.nums?.slice(0, 3) || [], ...label?.words || []].filter((x, i, a) => a.findIndex(y => norm(y) === norm(x)) === i), q = ` ${$('#q')?.value.trim() || ''} `; return all.length ? `<div class="lab">Read on the label</div><p class="mut sm" style="margin-top:-8px">Tap the ones that are right to search with them.</p><div class="row" style="gap:8px;flex-wrap:wrap">${all.map(n => `<button type="button" class="chip" data-a="num" data-v="${esc(n)}" aria-pressed="${q.includes(` ${n} `)}">${esc(n)}</button>`).join('')}</div>` : ''; };
  const goFind = async () => {
    const t = $('#q').value.trim(); if (!t) return; clearTimeout(timer); findQ = t; byWord = false; const my = ++run; hits = []; sel = -1; info = null; more = false; show('<div class="spin" style="margin-top:30px"></div>'); $('#q').blur();
    try { let r = await lookup(t); if (!r.length) r = await suggest(t).catch(() => []); if (my !== run) return; hits = r; const was = picked?.q === t ? r.findIndex(h => h.id === picked.id) : -1; if (was >= 0) return pick(was); if (r[0]?.sure) return pick(0); $('h1').textContent = r.length ? 'Is it one of these?' : 'Not found yet'; if (r.length) return show(`<p class="mut">Crate is not sure which one it is. Tap Add on yours.</p>${others()}`); show(`<div class="empty" style="padding:24px 0"><h2>No match found</h2><p class="mut">${S.set.discogs ? 'Try fewer words, or other ones from the label: the artist, a track, the label or the number.' : 'Try the artist and title, or one of the sites below.'}</p></div>${reader()}${others()}`); }
    catch (e) { if (my === run) show(`<div class="empty" style="padding:24px 0"><p class="mut lg">${esc(errorText(e))}</p>${btn('Try again', 'go', 'ghost s', '', 'style="width:auto"')}</div>`); }
  };
  /* Fills the record in with what is on screen. The person has just pressed Add, so nothing more is asked. */
  const yes = async () => {
    const r = D.rec, d = info; const got = { title: d.title, artist: d.artist, label: d.label, cat: d.cat, year: d.year, genre: d.genre, format: d.format };
    for (const k in got) if (got[k] || ((isNew || todo) && !d.pasted)) r[k] = got[k]; if (isNew || todo || d.videos?.length) r.videos = d.videos || []; if (d.url || isNew || todo) r.ref = d.url ? { src: d.src, id: String(d.id || ''), url: d.url } : null;
    if (d.tracks.length) r.tracks = isNew ? d.tracks.map(t => ({ ...newTrack(t.pos), title: t.title, ...(t.len ? { len: t.len } : {}) })) : mergeTracks(r.tracks, d.tracks);
    if (todo && r.title.trim()) { delete r.todo; const id = r.id; await saveRecord(r, D.pic); await drop(); const n = list('records').filter(x => x.todo).length; back('/record/' + id); return toast(n ? `Filled in. ${plural(n, 'record')} left.` : 'Filled in. That was the last one.'); }
    if (!isNew) { await go('/edit/' + r.id, true); return toast('Filled in. Check it, then save.'); }
    if (!r.title.trim()) { await keep('/add/details'); return go('/add/details'); }
    await keep('/add/stickers'); await go('/add/stickers'); if (twinOf(r)) toast('You already have this one on your shelf.');
  };
  return {
    html: `<main class="page foot2">${head(findQ ? 'Is this the one?' : 'Fill it in for me', true, isNew ? ib('photo', 'Back to the camera', 'data-a="scan"') : '')}
    <form class="row" style="gap:10px"><input class="in grow" id="q" style="height:50px" aria-label="Artist, track, label or number" placeholder="Artist, track, label or no." value="${esc(findQ)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="btn" style="width:auto;min-height:50px;border-radius:12px">Find</button></form>
    <div id="res" class="col" style="gap:16px">${intro()}${elsewhere()}</div></main><div class="foot" id="ft">${low()}</div>`,
    after: el => { fill(el); $('form', el).onsubmit = e => { e.preventDefault(); goFind(); }; $('#q', el).oninput = typed; const aim = e => { const a = e.target.closest('[data-look]'); if (a) a.href = LOOK[a.dataset.look][1](encodeURIComponent($('#q').value.trim() || findQ)); }; $('main', el).addEventListener('pointerdown', aim); $('main', el).addEventListener('click', aim); if (mine() && (label.img || label.lines && !findQ)) fromLabel(); else if (findQ) byWord ? live() : goFind(); }, leave: () => { run++; clearTimeout(timer); },
    acts: {
      eye: () => go('/add/read'), skip: skipInfo, add: async b => { if (Date.now() - shown < 250) return; b.disabled = true; b.textContent = '…'; view().scrollTop = 0; const i = +b.dataset.v; await pick(i); if (info && sel === i && $('#res')) return yes(); },
      wide: async b => { b.disabled = true; const my = run, t = findQ; try { const x = await findMore(t); if (my !== run) return; const old = hits.length; hits = [...hits, ...x.filter(h => !hits.some(o => o.src === h.src && String(o.id) === String(h.id)))]; more = true; if (info) return draw(); $('h1').textContent = hits.length ? 'Is it one of these?' : 'Not found yet'; show(hits.length ? `${chips()}${others()}` : `${chips()}<p class="mut lg">Discogs has nothing more under this.</p>${reader()}`); if (old && hits.length === old) toast('Discogs has nothing more under this.'); } catch (e) { b.disabled = false; toast(e.message); } },
      paste, num: b => { const q = $('#q'), v = b.dataset.v, on = b.getAttribute('aria-pressed') === 'true'; q.value = (on ? ` ${q.value} `.replace(` ${v} `, ' ') : `${q.value} ${v}`).replace(/\s+/g, ' ').trim(); b.setAttribute('aria-pressed', !on); typed(); }, go: goFind, sel: b => { if (Date.now() - shown < 250) return; view().scrollTop = 0; pick(+b.dataset.v); }, scan: () => { retake = isNew; return go('/add'); }, type: () => { const q = $('#q').value.trim(); if (isNew && label?.nums?.[0] && !D.rec.cat) D.rec.cat = looksLikeNumber(q) ? q : label.nums[0]; return isNew ? go('/add/details') : go('/edit/' + D.rec.id, true); },
      yes
    }
  };
}

const twinOf = r => list('records').find(x => x.id !== r.id && ((r.barcode && x.barcode === r.barcode) || (norm(x.title) && norm(x.title) === norm(r.title) && norm(x.artist) === norm(r.artist))));
const nextPos = (rec, side) => side + (Math.max(0, ...rec.tracks.filter(t => sideOf(t.pos) === side).map(t => parseInt(t.pos.slice(side.length), 10) || 1)) + 1);
function detailsScreen(isNew) {
  const r = D.rec, wide = 50 + 9 * Math.max(0, Math.min(8, Math.max(0, ...D.rec.tracks.map(t => t.pos.length))) - 3), sideHTML = ([k, ts], i) => `<div class="row"><h2 class="grow">${k ? 'Side ' + esc(k) : 'Tracks'}</h2>${i === 0 ? '<span class="mut sm center" style="width:70px">BPM</span>' : ''}</div>${ts.map(t => `<div class="row" style="gap:8px" data-t="${esc(t.id)}"><input class="in" data-f="pos" aria-label="Position" value="${esc(t.pos)}" maxlength="12" style="width:${wide}px;padding:0 4px;text-align:center;border-color:transparent;color:var(--mut)" autocapitalize="characters"><input class="in grow" data-f="title" aria-label="${esc(t.pos)} title" placeholder="Track name" value="${esc(t.title)}" autocomplete="off"><input class="in bpm num" data-f="bpm" aria-label="${esc(t.pos)} BPM" inputmode="decimal" placeholder="BPM" value="${t.bpm || ''}"></div>`).join('')}<button type="button" class="link sm" style="margin:-8px 0" data-a="track" data-v="${esc(k)}">${ic('plus', 18)}Add a track${k ? ' to side ' + esc(k) : ''}</button>`;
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
    <p class="mut xs">Leave a track name empty and it is dropped when you save.</p>${isNew ? '' : btn('Rescan', 'scan', 'ghost', 'search') + btn('Delete this record', 'del', 'none', 'trash')}</main><div class="foot">${isNew ? btn('Next: stickers', 'next') + (canSkip(isNew) ? btn('Skip info', 'skip', 'ghost s') : '') : btn('Save changes', 'save')}</div>`,
    after: el => { fill(el); el.oninput = () => { clearTimeout(t); t = setTimeout(() => { if (D && $('#title')) { read1(el); keep('/add/details'); } }, 400); }; }, leave: () => { clearTimeout(t); app().oninput = null; if (D && $('#title')) { read1(app()); if (isNew) keep('/add/details'); } },
    acts: {
      skip: () => { read1(app()); return skipInfo(); },
      scan: () => rescanSheet(r.id, async to => { if (to === '/rescan/') { read1(app()); return true; } if (!dirty()) { await drop(); return true; } if (!check()) return false; await saveRecord(r, D.pic); await drop(); toast('Changes saved'); return true; }),
      photo: () => { retake = isNew; pending = isNew ? null : { edit: r.id, d: history.state.d }; read1(app()); go('/add'); },
      track: b => { read1(app()); const s = b.dataset.v, x = newTrack(s ? nextPos(r, s) : String(r.tracks.length + 1)), at = r.tracks.findLastIndex(y => sideOf(y.pos) === s); r.tracks.splice(at + 1, 0, x); render().then(() => $(`[data-t="${x.id}"] [data-f=title]`)?.focus()); },
      side: () => { read1(app()); const used = sides(r).map(s => s[0]), k = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(c => !used.includes(c)) || 'Z'; const x = newTrack(k + '1'); r.tracks.push(x); render().then(() => $(`[data-t="${x.id}"] [data-f=title]`)?.focus()); },
      next: async () => { if (!check()) return; const same = twinOf(r); await keep('/add/stickers'); await go('/add/stickers'); if (same) toast('You already have this one on your shelf.'); },
      save: async () => { if (!check()) return; const id = r.id; delete r.todo; await saveRecord(r, D.pic); await drop(); toast('Saved'); back('/record/' + id); },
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
    <div class="row" style="gap:12px;align-items:stretch">${cell('BPM', t.bpm, t.bpm ? sayFrom(source(t, 'bpm')) : 'Not known yet', `BPM ${t.bpm || 'not known'}`)}${cell('Key', esc(keyTag(t.key)), t.key ? `${esc(keyName(t.key))}<br>${sayFrom(source(t, 'key'))}` : 'Not known yet', `Key ${t.key ? esc(keyFull(t.key)) : 'not known'}`)}</div>${heard}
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
  const keys = Array.from({ length: 24 }, (_, i) => (i >> 1) + 1 + 'AB'[i % 2]); if (byName()) keys.sort((a, b) => keyName(a).localeCompare(keyName(b)));
  openSheet(`${sheetHead('BPM and key')}${field('BPM', 'tb', t.bpm || '', 'inputmode="decimal"')}<div class="field"><label for="tk">Key</label><select class="in" id="tk"><option value="">Not known</option>${keys.map(k => `<option value="${k}" ${k === t.key ? 'selected' : ''}>${esc(keyFull(k))}</option>`).join('')}</select></div>${btn('Save', 'ok')}`, {
    ok: async () => { const raw = $('#tb').value.trim(), bpm = cleanBpm(raw), key = $('#tk').value, v = {}; if (raw && !bpm) return toast('BPM should be a number from 40 to 300.'); if (bpm !== (t.bpm || null)) v.bpm = bpm; if (key !== (t.key || '')) v.key = key; if (!Object.keys(v).length) return closeSheet(); await setValues(r, t, v, 'typed', isNew); }
  });
}
/* The microphone on the player is easy to miss, so Rescan explains it and starts it. */
const fromVideo = from => { const site = from === 'sc' ? 'SoundCloud' : 'YouTube'; return `<div class="card mich"><div class="row" style="gap:12px;align-items:flex-start"><span class="mi">${ic('mic', 24)}</span><span class="col grow" style="gap:3px"><span class="b" style="font-size:16px">Hear it from ${site}</span><span class="mut sm">${from ? `Crate listens to the ${from === 'sc' ? 'track' : 'video'} and works out the BPM and key in about a minute. No turntable needed.` : 'This track has no video yet. Find one, and Crate can work out its BPM and key.'}</span></span></div>${from ? btn('Play and listen', 'video', 's', 'play') : btn('Find a video', 'find', 's', 'search')}<span class="mut xs center">You can also tap the microphone on the player at any time.</span></div>`; };
function rescanTrack(r, t, isNew) {
  let hits = []; const leaveFor = async next => { await saveRecord(r, D?.pic); await closeSheet(); history.replaceState({ ...history.state, p: `/stickers/${r.id}/${t.id}` }, '', location.pathname + location.search); return next(); };
  openSheet(`${sheetHead(`Rescan ${esc(t.pos)} ${esc(t.title)}`)}${isNew ? '' : fromVideo(heardFrom(r.id, t.id))}<div>${li('disc', 'From your turntable', isNew ? 'Ready once the record is on your shelf' : 'Play the record near your phone for 30 seconds', `data-a="ear" ${isNew ? 'disabled' : ''}`)}</div><div id="rs" class="col" style="gap:4px" role="status"><div class="spin"></div></div><div>${li('out', 'Search the web', 'Opens a search for its BPM and key', 'data-a="web"')}${li('edit', 'Type them in', '', 'data-a="type"')}</div>`, {
    use: b => { const h = hits[+b.dataset.v]; return setValues(r, t, { ...(h.bpm ? { bpm: h.bpm } : {}), ...(h.key ? { key: h.key } : {}) }, h.from, isNew); },
    setup: async () => { await closeSheet(); go('/autofill'); },
    ear: () => leaveFor(() => go(`/listen/${r.id}/${t.id}`)),
    video: () => { const h = hearIt(r.id, t.id); h.now(); return leaveFor(h.then); }, find: () => leaveFor(() => go(`/link/${r.id}/${t.id}`)),
    web: () => { window.open('https://www.google.com/search?' + new URLSearchParams({ q: `${r.artist} "${t.title}" BPM key` }), '_blank', 'noopener'); },
    type: async () => { await closeSheet(); typeValues(r, t, isNew); }
  });
  hunt(r.artist, t.title).then(x => {
    const el = $('#rs'); if (!el) return; hits = x.hits; const where = [x.rb && 'your rekordbox', x.web && 'GetSongBPM'].filter(Boolean).join(' and ');
    el.innerHTML = hits.map((h, i) => li('check', [h.bpm && esc(h.bpm) + ' BPM', h.key && esc(keyFull(h.key))].filter(Boolean).join(' · '), `${sayFrom(h.from)}: ${esc(h.artist)}, ${esc(h.title)}`, `data-a="use" data-v="${i}"`, '<span class="b" style="color:var(--o)">Use</span>')).join('')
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
    html: `<main class="page ${isNew ? 'foot2' : 'foot1'}" style="gap:18px">${head(tr ? 'Track' : 'Stickers', true)}${tr ? `<div class="row" style="gap:16px">${myCover(84, 18)}<div class="col grow" style="min-width:0"><span class="fam" style="font-size:22px;overflow-wrap:anywhere">${esc(tr.title)}</span><span class="mut cut">${esc([tr.pos, r.artist].filter(Boolean).join(', '))}</span></div></div>` : `<div style="display:flex;justify-content:center">${myCover(200, 38)}</div>${on.length ? '<p class="mut sm center" style="margin:-6px 0">Order and corner are the same on every record. Change them in Moods, Rearrange.</p>' : ''}`}
    ${isNew ? `<div class="col center" style="gap:2px;align-items:center;margin:-6px 0"><span class="fam" style="font-size:20px;overflow-wrap:anywhere">${esc(r.title)}</span><span class="mut">${esc(r.artist)}</span><button type="button" class="link sm" data-go="/add/details">Check or change the details</button></div>` : ''}
    ${named.length ? seg([['rec', 'Whole record'], ['track', 'One track']], tr ? 'track' : 'rec', 'mode') : ''}
    ${tr ? `<div class="chips">${named.map(t => `<button type="button" class="chip ${t.id === tid ? 'on' : ''}" data-a="tr" data-v="${esc(t.id)}" aria-pressed="${t.id === tid}"><b>${esc(t.pos)}</b><span style="max-width:170px">${esc(t.title)}</span>${M(t.moods).map(m => dot(m, 14)).join('')}</button>`).join('')}</div>` : ''}
    ${tr ? trackInfo(tr) : ''}
    <div class="row"><h2 class="grow">${tr ? 'Mood stickers' : 'Your moods'}</h2><button type="button" class="link" data-a="new">New mood</button></div>
    <div class="mg ${tr ? 'mini' : ''}">${moods().map(m => `<button type="button" class="${on.includes(m.id) ? 'on' : ''}" aria-pressed="${on.includes(m.id)}" data-a="m" data-v="${esc(m.id)}">${dot(m, tr ? 21 : 44)}<span>${esc(m.name)}</span></button>`).join('')}</div>${tr ? `<div class="field"><label for="nt">Your note on this track</label><textarea class="in" id="nt" rows="3" maxlength="2000" placeholder="Like: long intro, mix out before the break">${esc(tr.note || '')}</textarea><span class="mut sm">Saved as you type</span></div>` : ''}</main>
    <div class="foot">${isNew ? btn('Save to shelf', 'save') + btn('Save and add another', 'again', 'ghost') : btn('Save', 'save')}</div>`,
    after: el => { fill(el); const nt = $('#nt', el); if (nt) nt.oninput = () => { if (nt.value.trim()) tr.note = nt.value; else delete tr.note; clearTimeout(noteT); noteT = setTimeout(() => saveNote(r, isNew), 500); }; showChip(el); },
    leave: () => { clearTimeout(noteT); if (tr) saveNote(r, isNew); },
    acts: {
      mix: b => pairSheet(r.id, b.dataset.v), re: () => rescanTrack(r, tr, isNew), tap: () => tapSheet(tr.pos, tr.title, bpm => setValues(r, tr, { bpm }, 'tap', isNew)), type: () => typeValues(r, tr, isNew),
      m: async b => { const o = tr || r, v = b.dataset.v; o.moods = o.moods.includes(v) ? o.moods.filter(x => x !== v) : [...o.moods, v]; const y = view().scrollTop, tile = () => $(`.mg [data-v="${CSS.escape(v)}"]`), was = tile().getBoundingClientRect().top; await render(); view().scrollTop = y; const x = tile(); if (x) { view().scrollTop += x.getBoundingClientRect().top - was; x.focus({ preventScroll: true }); } /* the tile stays under the finger when the box above it grows */ keep('/add/stickers'); },
      mode: b => { tid = b.dataset.v === 'track' ? named[0].id : null; render(); }, tr: b => { tid = b.dataset.v; render(); }, new: () => { keep('/add/stickers'); go('/mood/new'); },
      save: async b => { b.disabled = true; try { await save(); if (isNew) { await go('/', true); view().scrollTop = 0; toast('On your shelf'); } else back('/'); } finally { b.disabled = false; } },
      again: async b => { b.disabled = true; try { await save(); await go('/add', true); toast('On your shelf. Next one.'); } finally { b.disabled = false; } }
    }
  };
}
export function stickers() { return use(N)?.rec.title ? stickerScreen(true) : null; }
export function recordStickers({ id, tid: t }) { const r = S.records.get(id); if (!r) return null; if (E?.kind !== 'stick' || E.rec.id !== id) { E = { rec: structuredClone(r), pic: null, kind: 'stick' }; } if (E.from !== (t || null)) tid = E.from = t || null; use(E); const s = stickerScreen(false), leave = s.leave; s.leave = () => { leave(); if (!/^\/(stickers|mood|pair)\//.test(here())) E = null; }; return s; }

/* ---- records saved with only a photo ---- */
export const needsInfo = () => list('records').filter(r => r.todo).sort((a, b) => a.added - b.added);
export function needs() {
  const rs = needsInfo();
  return {
    keep: true,
    html: `<main class="page">${head('Needs info', true)}${rs.length ? `<p class="mut" style="margin-top:-6px">${plural(rs.length, 'record')} to fill in. Crate looks each one up and asks you before it fills anything in.</p><div>${rs.map(r => `<div class="hit"><button type="button" class="row grow" data-go="/record/${esc(r.id)}" aria-label="Open ${esc(r.title || 'this record')}">${cover(r, 'width:72px;flex:none;border-radius:6px')}<span class="col grow"><span class="b two">${esc(r.title || 'No info yet')}</span><span class="mut sm">Added ${new Date(r.added).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></span></button><button type="button" class="add1" data-go="/rescan/${esc(r.id)}">Fill in</button></div>`).join('')}</div>` : `<div class="empty"><h2>All filled in</h2><p class="mut">Every record on your shelf has its info.</p></div>`}</main><i hidden data-tab="Shelf"></i>`,
    after: el => fill(el), acts: {}
  };
}
