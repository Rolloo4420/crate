/* Brings in a whole Discogs collection. The list comes first, 100 records at a time; each record's tracks need a question of their own,
   so those follow slowly while Crate is open. Every record keeps the number Discogs gave that copy, so running it again never adds it twice. */
import { S, list, norm, blank, newTrack, addMany, putRecords, inTurn, setting } from './store.js';
import { details, whoAmI, collectionPage } from './lookup.js';
import { PREVIEW } from './config.js';
import { uid } from './ui.js';

/* Discogs allows 60 questions a minute. These leave room for the searches someone makes meanwhile. */
const GAP = 1150, SLOW = 1500, nap = ms => new Promise(r => setTimeout(r, ms));
export const job = { on: false, stop: false, done: 0, total: 0, added: 0, had: 0, other: 0, gone: [], wait: false, error: '', finished: false };
const tell = () => dispatchEvent(new Event('crate-import'));
const save = patch => setting({ dg: { ...S.set.dg, ...patch } });

/* Discogs may be busy, or the phone may have slept: wait and ask again before giving up. */
async function patient(fn) {
  for (let i = 0; ; i++) {
    try { const r = await fn(); job.wait = false; return r; }
    catch (e) { if (e.code === 'token' || e.status === 404 || i === 3 || job.stop) throw e; job.wait = true; tell(); for (let s = 0; s < (i + 1) * 20 && !job.stop; s++) await nap(1000); }
  }
}
export const count = async () => { const user = await whoAmI(); return { user, total: (await collectionPage(user, 1, 1)).pagination.items }; };

const isVinyl = b => !b.formats?.length || b.formats.some(f => /vinyl|shellac|lathe|flexi|acetate/i.test(f.name));
const nameKey = r => { const c = norm(r.cat).replace(/[^\p{L}\p{N}]/gu, ''), t = norm(r.title).trim(); return c && t ? c + '|' + t : ''; };
/* Records already on the shelf that did not come from an import. Each one stands for one copy, so a second copy still comes in. */
function already() {
  const m = new Map(), put = (k, r) => { if (k) m.set(k, [...(m.get(k) || []), r.id]); };
  for (const r of S.records.values()) if (!r.demo && !r.id.startsWith('dg-')) { put(r.ref?.src === 'discogs' && 'id' + r.ref.id, r); put(nameKey(r), r); }
  const used = new Set();
  return x => { const id = [...(m.get('id' + x.ref.id) || []), ...(m.get(nameKey(x)) || [])].find(i => !used.has(i)); if (id) used.add(id); return !!id; };
}

export async function bring(all = !!S.set.dg?.all) {
  if (job.on) return;
  Object.assign(job, { on: true, stop: false, done: 0, total: 0, added: 0, had: 0, other: 0, gone: [], wait: false, error: '', finished: false });
  await save({ going: true, all }); tell();
  try {
    const user = await patient(whoAmI), have = already();
    for (let page = 1, pages = 1; page <= pages && !job.stop; page++) {
      if (page > 1) await nap(GAP);
      const d = await patient(() => collectionPage(user, page)); if (job.stop) break;
      pages = d.pagination.pages; job.total = d.pagination.items; const fresh = [];
      for (const x of d.releases || []) {
        job.done++; const b = x.basic, id = 'dg-' + x.instance;
        if (S.records.has(id)) { job.had++; continue; }
        if (!all && !isVinyl(b)) { job.other++; continue; }
        const r = { ...blank(), id, title: b.title, artist: b.artist, label: b.label, cat: b.cat, year: b.year, genre: b.genre, format: b.format, tracks: [], bare: true, ref: { src: 'discogs', id: String(b.id), url: b.url }, added: x.added || Date.now() };
        if (have(r)) { job.had++; continue; }
        if (S.dels[id]) { job.gone.push(id); continue; }
        fresh.push(r);
      }
      await addMany(fresh); job.added += fresh.length; tell();
    }
    job.finished = !job.stop; await save({ going: false, ...(job.stop ? {} : { last: Date.now() }) });
  } catch (e) {
    console.error(e); if (!job.stop) job.error = e.message;
    /* a lost connection carries on by itself next time; a stop, a refused token or a full phone does not */
    if (job.stop || e.code !== 'net' && e.code !== 'busy') await save({ going: false }).catch(() => { });
  } finally { job.on = job.wait = false; tell(); }
  drip();
}
export const stop = () => { job.stop = true; tell(); };
export async function bringBack() { for (const id of job.gone) delete S.dels[id]; await setting({}); return bring(); }

/* ---- tracks ---- */
export const waiting = () => list('records').filter(r => r.bare);
export const paused = () => !!S.set.dg?.pause;
export const minutes = n => { const m = Math.ceil(n * (SLOW + 400) / 60000); return m < 60 ? `${m} min` : `${Math.round(m / 60 * 2) / 2} h`; };
let dripping = false; const got = new Map();
/* The record may have been edited or deleted since the question was asked, so this works on it as it is now and only fills what is empty. */
function filled(id, d) {
  const r = S.records.get(id); if (!r?.bare) return null;
  const x = structuredClone(r); delete x.bare;
  if (d) { if (!x.tracks.length) x.tracks = d.tracks.map(t => ({ ...newTrack(t.pos), id: uid(), title: t.title, ...(t.len ? { len: t.len } : {}) })); if (!x.videos?.length) x.videos = d.videos; for (const k of ['label', 'cat', 'year', 'genre', 'format']) x[k] ||= d[k]; }
  return x;
}
const flush = () => inTurn(async () => { const rs = [...got].map(([id, d]) => filled(id, d)).filter(Boolean); got.clear(); if (rs.length) { await putRecords(rs); tell(); } });
const ask = r => details({ src: 'discogs', id: r.ref.id });
export async function drip() {
  if (dripping || job.on || PREVIEW) return; dripping = true;
  let bad = 0, q = [];
  const may = () => !job.on && !document.hidden && S.set.discogs && !paused();
  try {
    while (may()) {
      while (q.length && (got.has(q[0]) || !S.records.get(q[0])?.bare)) q.shift();
      if (!q.length) { q = waiting().filter(r => !got.has(r.id)).sort((a, b) => b.added - a.added).slice(0, 200).map(r => r.id); if (!q.length) break; }
      const id = q.shift();
      try { got.set(id, await ask(S.records.get(id))); bad = 0; }
      catch (e) {
        if (e.status === 404) got.set(id, null); // no longer on Discogs
        else { if (e.code === 'token' || ++bad > 4) break; await flush(); for (let s = 0; s < bad * 20 && may(); s++) await nap(1000); continue; }
      }
      if (got.size >= 10) await flush();
      await nap(SLOW);
    }
  } finally { dripping = false; await flush(); }
}
/* The record someone just opened goes first. */
export async function tracksNow(id) {
  const r = S.records.get(id); if (!r?.bare || !S.set.discogs) return false;
  if (!got.has(id)) try { got.set(id, await ask(r)); } catch (e) { if (e.status !== 404) throw e; got.set(id, null); }
  await flush(); return true;
}
export async function pause(on) { await save({ pause: on }); tell(); if (!on) drip(); }

/* Carries on after the app was closed or the phone was locked. */
export function wake() {
  const on = () => { if (document.hidden) return void flush().catch(console.error); if (!S.set.discogs || PREVIEW) return; S.set.dg?.going ? bring() : drip(); };
  document.addEventListener('visibilitychange', on); addEventListener('online', on); setTimeout(on, 1500);
}
