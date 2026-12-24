/* Photos taken one after another. They wait here, safe if Crate is closed, until they are saved as records that still need their info. */
import * as db from './db.js';
import { blank, saveRecord } from './store.js';

let P = []; // {id, url}: the ids are kept under 'pile', each photo under 'pile-' + id
const jpeg = b => new Blob([b], { type: 'image/jpeg' }), ids = () => P.map(x => x.id);
export async function load() {
  P = []; for (const id of await db.get('kv', 'pile') || []) { const x = await db.get('kv', 'pile-' + id); if (x) P.push({ id, url: URL.createObjectURL(jpeg(x.thumb)) }); }
}
export const count = () => P.length, last = () => P.at(-1);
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
export const remove = id => forget(id, ['kv', 'raw-' + id]);
/* One by one: if this stops halfway, what is saved stays saved and the rest still waits. */
export async function save(tell) {
  let i = 0; const now = Date.now();
  for (const id of ids()) {
    tell?.(++i); const x = await db.get('kv', 'pile-' + id);
    if (x) await saveRecord({ ...x.rec, todo: true, added: now + i }, { sha: x.sha, photo: jpeg(x.photo), thumb: jpeg(x.thumb) });
    await forget(id);
  }
}
