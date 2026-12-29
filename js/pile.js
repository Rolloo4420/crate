/* Photos taken one after another. They wait here, safe if Crate is closed, until they are saved as records that still need their info. */
import * as db from './db.js';
import { blank, saveRecord } from './store.js';

let P = []; // {id, url}: the ids are kept under 'pile', each photo under 'pile-' + id
const jpeg = b => new Blob([b], { type: 'image/jpeg' }), ids = () => P.map(x => x.id);
export async function load() {
  P = []; for (const id of await db.get('kv', 'pile') || []) { const x = await db.get('kv', 'pile-' + id); if (x) P.push({ id, url: URL.createObjectURL(jpeg(x.thumb)) }); }
}
export const count = () => P.length, last = () => P.at(-1), all = () => P;
/* The photo as sharp as it was taken, to read small print from. It is only kept while the record needs its info. */
export const keepSharp = async (id, blob) => db.put('kv', 'raw-' + id, await blob.arrayBuffer());
export const sharpOf = async id => { const b = await db.get('kv', 'raw-' + id); return b ? jpeg(b) : null; };
export async function add(pic, raw, rec = blank()) {
  const { id } = rec, ops = [['kv', 'pile-' + id, { rec, sha: pic.sha, photo: await pic.photo.arrayBuffer(), thumb: await pic.thumb.arrayBuffer() }], ['kv', 'pile', [...ids(), id]]];
  if (raw) ops.push(['kv', 'raw-' + id, await raw.arrayBuffer()]);
  await db.write(ops); P.push({ id, url: URL.createObjectURL(pic.thumb) });
}
/* The record and its photo, to go on with. */
export const open = async id => { const x = await db.get('kv', 'pile-' + id); return { rec: x.rec, pic: { sha: x.sha, photo: jpeg(x.photo), thumb: jpeg(x.thumb) } }; };
export const forget = async (id, ...more) => { await db.write([['kv', 'pile-' + id], ['kv', 'pile', ids().filter(x => x !== id)], ...more]); URL.revokeObjectURL(P.find(x => x.id === id)?.url); P = P.filter(x => x.id !== id); };
/* Gives back a way to undo it: the photo returns to its own place. */
export async function remove(id) {
  const x = await db.get('kv', 'pile-' + id), raw = await db.get('kv', 'raw-' + id), i = ids().indexOf(id); await forget(id, ['kv', 'raw-' + id]);
  return async () => { if (ids().includes(id)) return; const l = ids(); l.splice(i, 0, id); await db.write([['kv', 'pile-' + id, x], ['kv', 'pile', l], ...(raw ? [['kv', 'raw-' + id, raw]] : [])]); P.splice(i, 0, { id, url: URL.createObjectURL(jpeg(x.thumb)) }); };
}
/* A better photo for the same record, in the same place. */
export async function replace(id, pic, raw) {
  const x = await db.get('kv', 'pile-' + id), p = P.find(y => y.id === id); if (!x || !p) return;
  await db.write([['kv', 'pile-' + id, { ...x, sha: pic.sha, photo: await pic.photo.arrayBuffer(), thumb: await pic.thumb.arrayBuffer() }], raw ? ['kv', 'raw-' + id, await raw.arrayBuffer()] : ['kv', 'raw-' + id]]);
  URL.revokeObjectURL(p.url); p.url = URL.createObjectURL(pic.thumb);
}
/* One by one: if this stops halfway, what is saved stays saved and the rest still waits. */
export async function save(tell) {
  let i = 0; const now = Date.now();
  for (const id of ids()) {
    tell?.(++i); const x = await db.get('kv', 'pile-' + id);
    if (x) await saveRecord({ ...x.rec, todo: true, added: now + i }, { sha: x.sha, photo: jpeg(x.photo), thumb: jpeg(x.thumb) });
    await forget(id);
  }
}
