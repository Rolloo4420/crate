/* What goes in a backup, how two copies are merged, and the backup file. */
import * as db from './db.js';
import { S, list, real, setting, photoBlob, thumbBlob, storePicture, putRecords, writePairs, oneSpeed } from './store.js';
import { Zip, readZip } from './zip.js';
import { loadImage, thumbOf, sha } from './photo.js';

const PART = 1e8;
const LOCAL = ['bk', 'loc', 'demo'];
const strip = r => { const o = { ...r }; LOCAL.forEach(k => delete o[k]); return o; };
const keep = k => list(k).filter(x => !x.demo).map(strip);
export const snapshot = (recs = real()) => ({ app: 'crate', v: 1, made: Date.now(), records: recs.map(strip), moods: keep('moods'), crates: keep('crates').map(c => ({ ...c, items: c.items.filter(i => !S.records.get(i.rid)?.demo) })), shelves: keep('shelves'), pairs: list('pairs').filter(p => ![p.a, p.b].some(x => S.records.get(x.rid)?.demo)), split: S.set.split || null, corner: S.set.corner || '', keys: S.set.keys || '', dels: { ...S.dels } });

/* Backups are files anyone could have edited, so every value is checked on the way in. */
const str = (x, n = 300) => typeof x === 'string' ? x.slice(0, n) : typeof x === 'number' ? String(x) : '';
const id = x => typeof x === 'string' && /^[\w-]{1,60}$/.test(x) ? x : null;
const ids = x => Array.isArray(x) ? x.map(id).filter(Boolean) : [];
const num = x => Number.isFinite(x) ? x : 0;
const color = x => /^#[0-9a-f]{6}$/i.test(x) ? x : '#a8a29e';
const objs = x => Array.isArray(x) ? x.filter(o => o && typeof o === 'object' && id(o.id)) : [];
const link = l => !l || typeof l !== 'object' ? undefined : l.type === 'yt' && /^[\w-]{11}$/.test(l.id) ? { type: 'yt', id: l.id, start: num(l.start), title: str(l.title), ...(l.mine === true ? { mine: true } : {}), ...(l.ok === true ? { ok: true } : {}) } : l.type === 'sc' && /^https:\/\/(api\.)?soundcloud\.com\//.test(l.url) ? { type: 'sc', url: l.url, title: str(l.title), ...(l.ok === true ? { ok: true } : {}) } : undefined;
const from = s => { const o = {}; for (const f of ['bpm', 'key']) if (['mic', 'tap', 'typed', 'rb', 'web'].includes(s?.[f])) o[f] = s[f]; return Object.keys(o).length ? o : null; };
export function clean(d) {
  if (!d || d.app !== 'crate' || !Array.isArray(d.records)) throw new Error('This is not a Crate backup.');
  if (d.v > 1) throw new Error('This backup comes from a newer version of Crate. Update the app first.');
  return {
    made: num(d.made), split: str(d.split, 20) || null, corner: ['tl', 'br'].includes(d.corner) ? d.corner : '', keys: d.keys === 'names' ? 'names' : '',
    records: objs(d.records).map(r => oneSpeed({ ...r, tracks: objs(r.tracks) })).map(r => ({
      id: r.id, title: str(r.title), artist: str(r.artist), label: str(r.label), cat: str(r.cat, 80), year: str(r.year, 10), genre: str(r.genre, 80), barcode: str(r.barcode, 40), format: str(r.format, 120), moods: ids(r.moods), ...(r.bare === true ? { bare: true } : {}), ...(r.todo === true ? { todo: true } : {}),
      tracks: objs(r.tracks).map(t => ({ id: t.id, pos: str(t.pos, 12), title: str(t.title), bpm: num(t.bpm) || null, ...(/^([1-9]|1[0-2])[AB]$/.test(t.key) ? { key: t.key } : {}), ...(t.at && /^(33|45)$/.test(t.at.rpm) ? { at: { rpm: t.at.rpm, pitch: num(t.at.pitch) } } : {}), moods: ids(t.moods), ...(num(t.len) > 0 ? { len: num(t.len), ...(t.typed ? { typed: 1 } : {}) } : {}), ...(t.vid?.id && num(t.vid.s) > 0 ? { vid: { id: str(t.vid.id, 20), s: num(t.vid.s) } } : {}), ...(str(t.note, 2000) ? { note: str(t.note, 2000) } : {}), ...(from(t.src) ? { src: from(t.src) } : {}), ...(link(t.link) ? { link: link(t.link) } : t.off === true ? { off: true } : {}) })),
      videos: Array.isArray(r.videos) ? r.videos.slice(0, 40).map(v => ({ uri: str(v?.uri), title: str(v?.title), dur: num(v?.dur) })) : [], ref: r.ref && /^https:\/\//.test(r.ref.url) ? { src: str(r.ref.src, 12), id: str(r.ref.id, 60), url: str(r.ref.url) } : undefined,
      added: num(r.added), updated: num(r.updated), shelf: id(r.shelf), photo: r.photo && /^[0-9a-f]{64}$/.test(r.photo.sha) ? { sha: r.photo.sha, size: num(r.photo.size), ts: num(r.photo.ts) } : undefined
    })),
    moods: objs(d.moods).map((m, i) => ({ id: m.id, name: str(m.name, 40) || 'Mood', color: color(m.color), order: Number.isFinite(m.order) ? m.order : i, updated: num(m.updated) })),
    crates: objs(d.crates).map(c => ({ id: c.id, name: str(c.name, 80) || 'Crate', date: /^\d{4}-\d\d-\d\d$/.test(c.date) ? c.date : '', created: num(c.created), updated: num(c.updated), items: (Array.isArray(c.items) ? c.items : []).filter(i => id(i?.rid)).map(i => ({ rid: i.rid, marks: ids(i.marks) })), order: Array.isArray(c.order) ? c.order.filter(o => id(o?.rid)).map(o => ({ rid: o.rid, tid: id(o.tid), ...(o.whole && !o.tid ? { whole: true } : {}) })) : null, ...(Number.isFinite(c.pos) ? { pos: c.pos } : {}) })),
    shelves: objs(d.shelves).map((s, i) => ({ id: s.id, name: str(s.name, 80) || 'Shelf', key: str(s.key), color: color(s.color), order: Number.isFinite(s.order) ? s.order : i, packed: !!s.packed, updated: num(s.updated) })),
    pairs: objs(d.pairs).filter(p => id(p.a?.rid) && id(p.b?.rid)).map(p => ({ id: p.id, a: { rid: p.a.rid, tid: id(p.a.tid) }, b: { rid: p.b.rid, tid: id(p.b.tid) }, created: num(p.created), updated: num(p.updated) })),
    dels: Object.fromEntries(Object.entries(d.dels && typeof d.dels === 'object' ? d.dels : {}).filter(([k, v]) => id(k) && Number.isFinite(v)))
  };
}

/* The newest edit of each thing wins. bring=true also brings back things deleted on this phone. */
export async function merge(d, { bring = false, saved = false } = {}) {
  const ops = [], recs = []; let added = 0;
  for (const kind of ['moods', 'crates', 'shelves', 'records']) for (const x of d[kind]) {
    const mine = S[kind].get(x.id), gone = S.dels[x.id] || 0;
    if (!mine && gone >= x.updated && !bring) continue;
    if (!mine && gone) delete S.dels[x.id];
    if (mine && mine.updated >= x.updated) { if (kind === 'records' && saved && mine.updated === x.updated && mine.bk !== x.updated) recs.push({ ...mine, bk: x.updated }); continue; }
    if (kind !== 'records') { S[kind].set(x.id, x); ops.push([kind, x.id, x]); continue; }
    const same = mine?.photo && mine.photo.sha === x.photo?.sha;
    recs.push({ ...x, loc: x.photo ? same ? mine.loc : 'pending' : undefined, ...(saved ? { bk: x.updated } : {}) }); if (!mine) added++;
  }
  let moved = 0;
  for (const x of d.pairs) { if (S.pairs.has(x.id) || (S.dels[x.id] || 0) >= x.updated && !bring) continue; delete S.dels[x.id]; S.pairs.set(x.id, x); moved++; }
  if (!bring) for (const [k, ts] of Object.entries(d.dels)) {
    if (S.pairs.has(k)) { S.pairs.delete(k); moved++; }
    if ((S.dels[k] || 0) < ts) S.dels[k] = ts;
    for (const kind of ['moods', 'crates', 'shelves', 'records']) { const m = S[kind].get(k); if (m && !m.demo && m.updated <= ts) { S[kind].delete(k); ops.push([kind, k]); if (kind === 'records') ops.push(['photos', k], ['thumbs', k]); } }
  }
  ops.push(['kv', 'dels', { ...S.dels }]); await db.write(ops); await putRecords(recs, false); if (moved) await writePairs(false);
  if (d.split && !S.set.split) await setting({ split: d.split });
  if (d.keys && S.set.keys === undefined) await setting({ keys: d.keys });
  if (d.corner && S.set.corner === undefined) await setting({ corner: d.corner });
  if (!S.set.started) { for (const m of S.moods.values()) await db.put('moods', m.id, m); await setting({ started: Date.now() }); }
  return { added, changed: recs.length };
}

/* ---- backup file ---- */
export function planParts() {
  const parts = [[]]; let n = 0;
  for (const r of real()) { const s = (r.photo ? (r.loc === 'here' ? r.photo.size : 0) + r.photo.ts : 0) + 1500; if (n + s > PART && parts.at(-1).length) { parts.push([]); n = 0; } parts.at(-1).push(r.id); n += s; }
  return parts;
}
/* Every backup holds the whole collection, so the newest one is always enough. All parts of one share the moment it was started (set).
   The name begins with date and time, so files line up in order wherever they are kept. */
const stamp = ts => { const d = new Date(ts), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
export const fileName = (b, i = 0) => `crate-backup-${stamp(b.at)}-${b.n}-record${b.n === 1 ? '' : 's'}${b.of > 1 ? `-part-${i + 1}-of-${b.of}` : ''}.zip`;
export async function buildPart(ids, i, of, tick, set = Date.now(), total = ids.length) {
  const recs = ids.map(x => S.records.get(x)).filter(Boolean).map(r => ({ ...r })), z = new Zip(), saved = [], metaAt = S.set.meta || 0;
  z.add('crate.json', new TextEncoder().encode(JSON.stringify({ ...snapshot(recs), part: i + 1, of, set, total })));
  let n = 0;
  for (const r of recs) {
    const p = r.photo && r.loc === 'here' ? await photoBlob(r.id) : null, t = r.photo ? await thumbBlob(r.id) : null;
    if (p) z.add(`photos/${r.id}.jpg`, new Uint8Array(await p.arrayBuffer())); if (t) z.add(`covers/${r.id}.jpg`, new Uint8Array(await t.arrayBuffer()));
    if (!r.photo || p || r.loc === 'away') saved.push([r.id, r.updated]);
    if (++n % 25 === 0) { tick?.(n / recs.length); await new Promise(f => setTimeout(f)); }
  }
  return { name: fileName({ at: set, n: total, of }, i), blob: z.done(), saved, metaAt };
}
const remember = b => [b, ...(S.set.backups || []).filter(x => x.at !== b.at)].sort((a, c) => c.at - a.at).slice(0, 50);
export async function markSaved(saved, metaAt, last, made) {
  await putRecords(saved.map(([k, u]) => { const r = S.records.get(k); return r && r.updated === u ? { ...r, bk: u } : null; }).filter(Boolean), false);
  if (last) await setting({ lastBackup: Date.now(), metaBk: metaAt, ...(made ? { backups: remember(made) } : {}) });
}
/* On Android, Chrome 132 and newer can save straight into Google Drive. */
export const canPick = /Android/.test(navigator.userAgent) && 'showSaveFilePicker' in window;
export async function handOver(name, blob) {
  if (canPick) try {
    const h = await showSaveFilePicker({ suggestedName: name, types: [{ description: 'Crate backup', accept: { 'application/zip': ['.zip'] } }] }), w = await h.createWritable(); await w.write(blob); await w.close();
    if ((await h.getFile()).size === blob.size) return true; // a copy that is not complete does not count: download it as well
  } catch (e) { if (e.name === 'AbortError') return false; }
  const f = new File([blob], name, { type: 'application/zip' });
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError' || e.name === 'NotAllowedError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
/* Android only: one folder the user picked. Chrome 132 and newer may write there without asking; if it does ask again, that takes one tap.
   An iPhone has nothing like it: there every save goes through the share screen. */
export const canFolder = /Android/.test(navigator.userAgent) && 'showDirectoryPicker' in window;
const RW = { mode: 'readwrite' }, KEEP = 3;
export async function folder() { if (!canFolder) return null; const h = await db.get('kv', 'folder').catch(() => null); if (!h) return null; try { return { h, name: h.name, ok: await h.queryPermission(RW) === 'granted' }; } catch { return null; } }
export async function pickFolder() { let h; try { h = await showDirectoryPicker({ id: 'crate', mode: 'readwrite', startIn: 'documents' }); } catch (e) { if (e.name === 'AbortError') return false; throw new Error('This phone could not open that folder. Try another one, or save a copy instead.'); } await db.put('kv', 'folder', h); return true; }
export const forgetFolder = () => db.del('kv', 'folder');
let writing = false;
export async function saveToFolder(ask, tick) {
  const f = await folder(); if (!f || writing) return false; if (!f.ok && !(ask && await f.h.requestPermission(RW) === 'granted')) return false;
  writing = true;
  try {
    const parts = planParts(), made = { at: Date.now(), n: real().length, of: parts.length, auto: 1 }, done = [];
    for (const [i, ids] of parts.entries()) {
      const b = await buildPart(ids, i, parts.length, tick, made.at, made.n), fh = await f.h.getFileHandle(b.name, { create: true }), w = await fh.createWritable(); await w.write(b.blob); await w.close();
      if ((await fh.getFile()).size !== b.blob.size) throw new Error('The backup did not save completely. Try again or choose another folder.'); done.push(b);
    }
    for (const [i, b] of done.entries()) await markSaved(b.saved, b.metaAt, i === done.length - 1, made);
    /* tidy up: only files Crate saved here by itself, and never while an older one may hold the only sharp photo of a packed record */
    if (!real().some(r => r.photo && r.loc !== 'here')) {
      const old = (S.set.backups || []).filter(b => b.auto).slice(KEEP), gone = [];
      for (const b of old) { let ok = true; for (let i = 0; i < b.of; i++) await f.h.removeEntry(fileName(b, i)).catch(e => { if (e.name !== 'NotFoundError') ok = false; }); if (ok) gone.push(b.at); }
      if (gone.length) await setting({ backups: S.set.backups.filter(b => !gone.includes(b.at)) });
    }
    return true;
  } finally { writing = false; }
}
async function openBackup(file) {
  const z = await readZip(file), j = z.get('crate.json'); if (!j) throw new Error('This is not a Crate backup file.');
  let raw; try { raw = JSON.parse(new TextDecoder().decode(await j())); } catch { throw new Error('This backup file is damaged.'); }
  return { z, d: clean(raw), part: num(raw.part) || 1, of: num(raw.of) || 1, set: num(raw.set), total: num(raw.total), file };
}
/* Sorts chosen files into whole backups, newest first. Nothing on the phone changes here. */
export async function lookInside(files) {
  const sets = [], unread = []; let err;
  for (const f of files) {
    let o; try { o = await openBackup(f); } catch (e) { err = e; unread.push(f.name); continue; }
    /* backups from before 1.5.0 have no set: their parts were made within hours of each other */
    let s = sets.find(x => o.set ? x.set === o.set : !x.set && o.of > 1 && x.of === o.of && Math.abs(x.at - o.d.made) < 6 * 36e5 && !x.open.some(y => y.part === o.part));
    if (!s) sets.push(s = { set: o.set, at: o.set || o.d.made, of: o.of, open: [] }); if (!s.open.some(y => y.part === o.part)) s.open.push(o);
    s.n = o.total || s.open.reduce((n, y) => n + y.d.records.length, 0); s.missing = s.of - s.open.length;
  }
  if (!sets.length) throw err || new Error('This is not a Crate backup file.');
  return { sets: sets.sort((a, b) => b.at - a.at), unread };
}
/* Brings back one backup. Older ones chosen with it only lend sharp photos that a newer one no longer carries. */
export async function restoreSet(set, others, tick) {
  const r = await restoreOpen(set.open, tick), need = () => [...S.records.values()].filter(x => x.photo && x.loc !== 'here' && !S.shelves.get(x.shelf)?.packed);
  for (const o of others) { const recs = need(); if (!recs.length) break; await unpackFiles(o.open.map(x => x.file), recs, tick); }
  await setting({ backups: remember({ at: set.at, n: set.n, of: set.of }) }); return r;
}
async function restoreOpen(open, tick) {
  let count = 0, bad = 0, done = 0; const total = open.reduce((n, o) => n + o.d.records.length, 0), have = new Set(open.map(o => o.part)), of = Math.max(...open.map(o => o.of));
  for (const { z, d } of open) {
    await merge(d, { bring: true, saved: true }); const upd = [];
    for (const x of d.records) {
      done++; const r = S.records.get(x.id); if (!r) continue; count++;
      if (r.photo && r.photo.sha === x.photo?.sha && r.loc !== 'here') {
        const p = z.get(`photos/${x.id}.jpg`), c = z.get(`covers/${x.id}.jpg`);
        try {
          const pb = p ? new Blob([await p()], { type: 'image/jpeg' }) : null; if (pb && await sha(pb) !== x.photo.sha) throw new Error('damaged');
          const tb = c ? new Blob([await c()], { type: 'image/jpeg' }) : pb ? await thumbOf(await loadImage(pb)) : null;
          const away = S.shelves.get(r.shelf)?.packed || !pb;
          await storePicture(x.id, away ? null : pb, tb); upd.push({ ...r, loc: away ? 'away' : 'here' });
        } catch (e) { if (e.name === 'QuotaExceededError') throw e; bad++; }
      }
      if (done % 20 === 0) { tick?.(done / total); await new Promise(f => setTimeout(f)); }
      if (upd.length >= 200) await putRecords(upd.splice(0), false);
    }
    await putRecords(upd, false);
  }
  await setting({ lastBackup: Math.max(S.set.lastBackup || 0, ...open.map(o => o.d.made)), metaBk: S.set.meta || 0 });
  return { count, bad, missing: of - have.size };
}
/* Which of these records' photos are really inside the files, byte for byte. */
export async function verifyFiles(files, recs, tick) {
  const want = new Map(recs.map(r => [r.id, r.photo.sha])), ok = new Set(); let n = 0;
  for (const f of files) { const { z } = await openBackup(f); for (const [k, s] of want) { const g = z.get(`photos/${k}.jpg`); if (!g || ok.has(k)) continue; try { if (await sha(new Blob([await g()])) === s) ok.add(k); } catch { } if (++n % 20 === 0) { tick?.(ok.size / want.size); await new Promise(r => setTimeout(r)); } } }
  return ok;
}
/* Puts sharp photos of packed records back from backup files. */
export async function unpackFiles(files, recs, tick) {
  const want = new Map(recs.map(r => [r.id, r])), upd = [];
  for (const f of files) { const { z } = await openBackup(f); let n = 0; for (const [k, r] of want) { const g = z.get(`photos/${k}.jpg`); if (++n % 20 === 0) { tick?.(n / want.size); await new Promise(x => setTimeout(x)); } if (!g) continue; try { const b = new Blob([await g()], { type: 'image/jpeg' }); if (await sha(b) !== r.photo.sha) continue; await storePicture(k, b); upd.push({ ...r, loc: 'here' }); want.delete(k); } catch (e) { if (e.name === 'QuotaExceededError') throw e; } } }
  await putRecords(upd, false); return { back: upd.length, left: want.size };
}
