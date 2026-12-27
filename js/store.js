import * as db from './db.js';
import { uid } from './ui.js';
import { SPLIT_AT } from './config.js';

export const DEFAULT_MOODS = [['warm', 'Warm-up', '#efc64a'], ['deep', 'Deep', '#4a78d8'], ['groove', 'Groovy', '#7fb04a'], ['peak', 'Peak', '#c92f45'], ['trip', 'Trippy', '#b56bd0'], ['close', 'Closing', '#36a79b']];
/* Everything except photos lives in memory while the app is open. */
export const S = { records: new Map(), moods: new Map(), crates: new Map(), shelves: new Map(), pairs: new Map(), dels: {}, set: {} };
export const list = k => [...S[k].values()];
export const moods = () => list('moods').sort((a, b) => a.order - b.order);
/* always in the order set on the Moods page, so stickers line up the same way on every record */
export const M = ids => (ids || []).map(i => S.moods.get(i)).filter(Boolean).sort((a, b) => a.order - b.order);

let rev = 0; export const revision = () => rev; const changed = () => { rev++; cache.clear(); window.dispatchEvent(new Event('crate-change')); };

export async function load() {
  await db.openDB();
  const [r, m, c, s, set, dels, pairs] = await Promise.all([db.all('records'), db.all('moods'), db.all('crates'), db.all('shelves'), db.get('kv', 'settings'), db.get('kv', 'dels'), db.get('kv', 'pairs')]); for (const x of pairs || []) S.pairs.set(x.id, x);
  for (const x of r) S.records.set(x.id, x); for (const x of m) S.moods.set(x.id, x); for (const x of c) S.crates.set(x.id, x); for (const x of s) S.shelves.set(x.id, x);
  S.set = set || {}; S.dels = dels || {};
  const fix = r.filter(x => x.rpm || x.tracks.some(t => t.was)).map(oneSpeed); if (fix.length) await putRecords(fix);
  if (!m.length && !S.set.started) DEFAULT_MOODS.forEach(([id, name, color], i) => S.moods.set(id, { id, name, color, order: i, updated: 1 }));
}
/* Crate 1.9.0 had a 33 or 45 switch for each side that changed BPM and key. This puts back what was there before, and leaves alone
   anything measured or typed since. Used on opening and on restoring a backup. */
export function oneSpeed(r) {
  if (!r?.rpm && !r?.tracks?.some?.(t => t?.was)) return r;
  const { rpm, ...x } = r, moved = {}; for (const t of r.tracks) if (t.was) moved[sideOf(t.pos)] = t.was.rpm;
  x.tracks = r.tracks.map(({ was, ...t }) => {
    if (was) { t.bpm = was.bpm || null; if (was.key) t.key = was.key; else delete t.key; }
    /* a BPM tapped after the switch is real, but the key beside it had still been moved */
    else if (t.src?.bpm === 'tap' && t.key && moved[sideOf(t.pos)] && moved[sideOf(t.pos)] !== rpm?.[sideOf(t.pos)]) t.key = ((parseInt(t.key, 10) - 1 + (moved[sideOf(t.pos)] === '45' ? 11 : 1)) % 12 + 1) + t.key.slice(-1);
    return t;
  });
  return x;
}
export async function setting(patch) { Object.assign(S.set, patch); await db.put('kv', 'settings', { ...S.set }); }
export async function start() {
  if (S.set.started) return;
  await db.write(list('moods').map(m => ['moods', m.id, m])); await setting({ started: Date.now() });
  try { await navigator.storage?.persist?.(); } catch { }
}

/* records */
export const blank = () => ({ id: uid(), title: '', artist: '', label: '', cat: '', year: '', genre: '', barcode: '', moods: [], tracks: ['A1', 'A2', 'B1', 'B2'].map(newTrack), added: Date.now(), updated: 0 });
export const newTrack = pos => ({ id: uid(), pos, title: '', bpm: null, moods: [] });
/* A, B, AA2, C10. Some labels number their tracks like v9881 instead: that says nothing about the side. */
export const sideOf = pos => (/^([a-z]{1,2})(?:\d{0,2}[a-z]?)$/i.exec(String(pos || '').trim().replace(/[\s.\-]/g, '')) || ['', ''])[1].toUpperCase();
export function sides(rec) { const m = new Map(); for (const t of rec.tracks) { const k = sideOf(t.pos); m.has(k) || m.set(k, []); m.get(k).push(t); } return [...m]; }
export const bpmOf = r => r.tracks.find(t => t.bpm)?.bpm || null;
export const cleanBpm = v => { const x = parseFloat(String(v).replace(',', '.')); return x >= 40 && x <= 300 ? Math.round(x * 10) / 10 : null; };
/* The moods that dominate a record: the one most of its tracks have, and others only when they are on two or more tracks and on at least
   half of those with stickers. When no track has a sticker, the ones put on the record itself. */
export function mainMoods(r, max = 3) {
  const n = new Map(); let worn = 0;
  for (const t of r.tracks) { const on = new Set(t.moods.filter(m => S.moods.has(m))); if (on.size) worn++; for (const m of on) n.set(m, (n.get(m) || 0) + 1); }
  if (!worn) return M(r.moods).slice(0, max);
  return M([...n.keys()]).sort((a, b) => n.get(b.id) - n.get(a.id)).filter((m, i) => !i || n.get(m.id) >= Math.max(2, worn / 2)).slice(0, max);
}
export const allMoods = r => new Set([...r.moods, ...r.tracks.flatMap(t => t.moods)]);

/* One after another: a save and tracks arriving for the same record must not undo each other. */
let turn = Promise.resolve();
export const inTurn = f => { const p = turn.then(f); turn = p.catch(() => { }); return p; };
export async function saveRecord(rec, pic) { const r = structuredClone(rec); return inTurn(() => saveNow(r, pic)); }
async function saveNow(r, pic) {
  r.updated = Date.now();
  r.tracks = r.tracks.filter(t => t.title.trim() || t.bpm || t.key || t.link || t.off || t.note);
  if (!S.records.has(r.id) && S.set.split) r.shelf = await shelfFor(r);
  const ops = [];
  if (pic) {
    r.photo = { sha: pic.sha, size: pic.photo.size, ts: pic.thumb.size }; r.loc = 'here';
    ops.push(['photos', r.id, await pack(pic.photo)], ['thumbs', r.id, await pack(pic.thumb)]); forget(r.id);
  }
  ops.push(['records', r.id, r]); if (!r.todo) ops.push(['kv', 'raw-' + r.id]);
  await db.write(ops); S.records.set(r.id, r); await start(); changed(); return r;
}
/* New records without pictures, such as an imported collection. */
export async function addMany(rs) {
  if (!rs.length) return; await start();
  if (S.set.split) for (const r of rs) r.shelf = await shelfFor(r);
  await putRecords(rs);
}
/* Several records at once. touch=false keeps local notes such as "backed up" from counting as an edit. */
export async function putRecords(rs, touch = true) {
  const now = Date.now(); if (touch) rs.forEach(r => r.updated = now);
  for (let i = 0; i < rs.length; i += 500) await db.write(rs.slice(i, i + 500).map(r => ['records', r.id, r]));
  rs.forEach(r => S.records.set(r.id, r)); if (rs.length) changed();
}
export async function deleteRecord(id) { await deleteRecords([id]); }
export async function deleteRecords(ids) {
  const now = Date.now(), ops = [], gone = new Set(ids);
  for (const id of ids) { if (!S.records.get(id)?.demo) S.dels[id] = now; ops.push(['records', id], ['photos', id], ['thumbs', id], ['kv', 'raw-' + id]); S.records.delete(id); forget(id); }
  for (const c of S.crates.values()) if (c.items.some(i => gone.has(i.rid))) {
    c.items = c.items.filter(i => !gone.has(i.rid)); if (c.order) c.order = c.order.filter(o => !gone.has(o.rid)); c.updated = now; ops.push(['crates', c.id, c]);
  }
  ops.push(['kv', 'dels', { ...S.dels }]); await db.write(ops); changed();
}

/* moods, crates, shelves */
export async function saveThing(kind, x) { if (x.demo && kind === 'crates' && x.items.some(i => S.records.get(i.rid) && !S.records.get(i.rid).demo)) delete x.demo; x.updated = Date.now(); await db.write([[kind, x.id, structuredClone(x)]]); S[kind].set(x.id, x); await setting({ meta: x.demo ? S.set.meta : x.updated }); changed(); return x; }
export async function deleteThing(kind, id) { S.dels[id] = Date.now(); S[kind].delete(id); await db.write([[kind, id], ['kv', 'dels', { ...S.dels }]]); await setting({ meta: Date.now() }); changed(); }
export async function deleteMood(id) {
  const hit = list('records').filter(r => allMoods(r).has(id)).map(r => ({ ...r, moods: r.moods.filter(m => m !== id), tracks: r.tracks.map(t => ({ ...t, moods: t.moods.filter(m => m !== id) })) }));
  await putRecords(hit); await deleteThing('moods', id);
}
export const crateRecords = c => c.items.map(i => ({ i, r: S.records.get(i.rid) })).filter(x => x.r);
export const marksIn = c => crateRecords(c).reduce((n, { i, r }) => n + i.marks.filter(t => r.tracks.some(x => x.id === t)).length, 0);

/* Mixes well with: two sides, each a record and, where one was chosen, a track. Kept as one list. A side whose record is gone is left out,
   not deleted, so it is there again if the record comes back. A track that is gone counts as the whole record. */
const side = x => { const r = S.records.get(x.rid); return r && { r, t: r.tracks.find(t => t.id === x.tid) || null }; };
let byRec = null, byRev = -1;
function matchIndex() {
  if (byRec && byRev === rev) return byRec; byRec = new Map(); byRev = rev;
  for (const p of [...S.pairs.values()].sort((a, b) => b.created - a.created)) {
    const a = side(p.a), b = side(p.b); if (!a || !b) continue;
    for (const [me, it] of [[a, b], [b, a]]) byRec.set(me.r.id, [...(byRec.get(me.r.id) || []), { p, mine: me.t, r: it.r, t: it.t }]);
  }
  return byRec;
}
export const matches = rid => matchIndex().get(rid) || [];
/* tid null means the pairs saved for the whole record */
export const matchesOf = (rid, tid) => matches(rid).filter(m => (m.mine?.id || null) === (tid || null));
export async function writePairs(meta = true) { await db.put('kv', 'pairs', list('pairs')); if (meta) await setting({ meta: Date.now() }); changed(); }
export async function addPair(a, b) {
  const is = (x, y) => x.rid === y.rid && (x.tid || null) === (y.tid || null);
  if (list('pairs').some(p => is(p.a, a) && is(p.b, b) || is(p.a, b) && is(p.b, a))) return false;
  const now = Date.now(), p = { id: uid(), a: { rid: a.rid, tid: a.tid || null }, b: { rid: b.rid, tid: b.tid || null }, created: now, updated: now }; S.pairs.set(p.id, p); await writePairs(); return true;
}
export async function dropPair(id) { S.pairs.delete(id); S.dels[id] = Date.now(); await db.put('kv', 'dels', { ...S.dels }); await writePairs(); }

/* pictures */
const pack = async b => ({ type: b.type || 'image/jpeg', buf: await b.arrayBuffer() });
const unpack = x => x ? new Blob([x.buf], { type: x.type }) : null;
export const photoBlob = async id => unpack(await db.get('photos', id));
export const thumbBlob = async id => unpack(await db.get('thumbs', id));
export async function storePicture(id, photo, thumb) {
  const ops = []; if (photo) ops.push(['photos', id, await pack(photo)]); if (thumb) ops.push(['thumbs', id, await pack(thumb)]);
  await db.write(ops); forget(id);
}
export const dropPhotos = ids => db.write(ids.map(id => ['photos', id]));
const urls = new Map(), ready = new Map();
/* a cover already loaded once shows straight away, without a flicker */
export const thumbNow = id => ready.get(id);
export function forget(id) { const u = urls.get(id); ready.delete(id); if (u) { urls.delete(id); u.then(x => x && setTimeout(() => URL.revokeObjectURL(x), 4000)); } }
export function thumbURL(id) {
  let u = urls.get(id); if (u) { urls.delete(id); urls.set(id, u); return u; }
  u = thumbBlob(id).then(b => b ? URL.createObjectURL(b) : null); urls.set(id, u); u.then(x => { if (x && urls.get(id) === u) ready.set(id, x); });
  if (urls.size > 500) for (const k of urls.keys()) { if (urls.size <= 400) break; if (!document.querySelector(`img[data-t="${CSS.escape(k)}"]`)) forget(k); }
  return u;
}

/* finding */
const cache = new Map(), hay = new WeakMap();
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = r => { let h = hay.get(r); if (!h) { h = { rec: norm([r.title, r.artist, r.label, r.cat, r.barcode].join(' ')), tr: r.tracks.map(t => norm(t.title)) }; hay.set(r, h); } return h; };
export function search(q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return { recs: [], tracks: [] };
  const recs = [], tracks = [];
  for (const r of S.records.values()) {
    const h = words(r); if (w.every(x => h.rec.includes(x))) recs.push(r);
    h.tr.forEach((t, i) => { if (t && w.every(x => t.includes(x))) tracks.push({ r, t: r.tracks[i] }); });
  }
  return { recs, tracks };
}
export function filtered(f, shelf) {
  const key = JSON.stringify([f, shelf]); if (cache.has(key)) return cache.get(key);
  const range = f.lo > BPM[0] || f.hi < BPM[1];
  let out = list('records').filter(r => {
    if (shelf && r.shelf !== shelf) return false;
    if (f.moods?.length) { const a = allMoods(r); if (!f.moods.some(m => a.has(m))) return false; }
    return !range || r.tracks.some(t => t.bpm && t.bpm >= f.lo && t.bpm <= f.hi);
  });
  const by = k => (a, b) => String(a[k] || '\uffff').localeCompare(String(b[k] || '\uffff'), undefined, { sensitivity: 'base', numeric: true });
  out.sort(f.sort === 'title' ? by('title') : f.sort === 'artist' ? (a, b) => by('artist')(a, b) || by('title')(a, b) : (a, b) => b.added - a.added);
  cache.set(key, out); return out;
}
export const BPM = [70, 180];

/* shelves */
const decade = y => { const n = parseInt(y, 10); return n > 1900 && n < 2100 ? Math.floor(n / 10) * 10 + 's' : ''; };
const keyFor = (by, r) => by === 'mood' ? (S.moods.has(r.moods[0]) ? r.moods[0] : S.moods.has(r.tracks.find(t => t.moods[0])?.moods[0]) ? r.tracks.find(t => t.moods[0]).moods[0] : '') : by === 'decade' ? decade(r.year) : (r[by] || '').trim();
const NONE = { mood: 'No sticker yet', genre: 'No genre yet', label: 'No label yet', decade: 'No year yet' };
/* The split as it would look, before anything changes. */
export function planSplit(by) {
  const m = new Map(); for (const r of S.records.values()) { const k = keyFor(by, r), n = norm(k); m.has(n) || m.set(n, { key: k, ids: [] }); m.get(n).ids.push(r.id); }
  const none = m.get(''); m.delete('');
  let g = [...m.values()].sort((a, b) => b.ids.length - a.ids.length);
  if (g.length > 12) { const rest = g.slice(11); g = g.slice(0, 11); g.push({ key: '*', ids: rest.flatMap(x => x.ids) }); }
  if (none) g.push({ key: '', ids: none.ids });
  return g.map(x => { const mood = by === 'mood' ? S.moods.get(x.key) : null; return { ...x, color: mood?.color || (x.key ? '#a8a29e' : '#8a7f7c'), name: mood?.name || (x.key === '*' ? 'Everything else' : x.key || NONE[by]) }; });
}
async function shelfFor(r) {
  const by = S.set.split; if (by === 'own') return null;
  const k = keyFor(by, r), shelves = list('shelves');
  return (shelves.find(s => norm(s.key) === norm(k)) || shelves.find(s => s.key === '*') || shelves.find(s => s.key === ''))?.id || null;
}
export async function applySplit(by) {
  const plan = planSplit(by), recs = [];
  await clearShelves(false);
  for (const [i, p] of plan.entries()) {
    const s = { id: uid(), name: p.name, key: p.key, color: p.color, order: i }; await saveThing('shelves', s);
    for (const id of p.ids) recs.push({ ...S.records.get(id), shelf: s.id });
  }
  await putRecords(recs); await setting({ split: by });
}
export async function clearShelves(records = true) {
  for (const s of list('shelves')) await deleteThing('shelves', s.id);
  if (records) await putRecords(list('records').filter(r => r.shelf).map(r => ({ ...r, shelf: null })));
  await setting({ split: null, shelf: null });
}
export const shelfRecords = id => list('records').filter(r => r.shelf === id);
/* a shelf that was split off by mood follows the colour its mood has now */
export const shelfColor = s => (S.set.split === 'mood' && S.moods.get(s.key)?.color) || s.color;
export const shelves = () => list('shelves').sort((a, b) => a.order - b.order);

/* health */
export const real = () => list('records').filter(r => !r.demo);
export const unsaved = () => real().filter(r => r.bk !== r.updated);
export const usedBytes = () => list('records').reduce((n, r) => n + (r.photo ? r.photo.ts + (r.loc === 'here' ? r.photo.size : 0) : 0) + 900, 0);
export async function space() {
  try { const e = await navigator.storage.estimate(); const free = Math.max(0, (e.quota || 0) - (e.usage || 0)); return { free, quota: e.quota || 0, usage: e.usage || 0, low: !!e.quota && (free < 4e8 || e.usage / e.quota > .9) }; } catch { return { free: 0, quota: 0, usage: 0, low: false }; }
}
export async function health() {
  const sp = await space(), recs = real(), un = unsaved(), kept = db.temporary ? false : await navigator.storage?.persisted?.().catch(() => false) || false;
  const pend = recs.filter(r => r.loc === 'pending').length;
  const metaOld = recs.length && (S.set.meta || 0) > (S.set.metaBk || 0) && !!S.set.lastBackup;
  const advice = db.temporary ? 'temporary' : pend ? 'pending' : un.length ? 'backup' : metaOld ? 'meta' : sp.low && list('shelves').length ? 'pack' : (recs.length >= SPLIT_AT && !list('shelves').length && !S.set.splitNo) || (sp.low && !list('shelves').length && recs.length > 40) ? 'split' : 'good';
  return { sp, recs: recs.length, un: un.length, pend, kept, advice, last: S.set.lastBackup || 0, used: usedBytes() };
}
