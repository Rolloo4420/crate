/* Small IndexedDB wrapper. Falls back to memory when the browser gives no storage. */
const STORES = ['records', 'moods', 'crates', 'shelves', 'thumbs', 'photos', 'kv'];
let db = null; const mem = Object.fromEntries(STORES.map(s => [s, new Map()]));
export let temporary = false;

export async function openDB() {
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('crate', 1);
      r.onupgradeneeded = () => STORES.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s));
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    });
    db.onversionchange = () => db.close();
  } catch { db = null; temporary = true; }
}
const wait = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); });
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export const get = (s, k) => db ? req(db.transaction(s).objectStore(s).get(k)) : Promise.resolve(mem[s].get(k));
export const all = s => db ? req(db.transaction(s).objectStore(s).getAll()) : Promise.resolve([...mem[s].values()]);
export const put = (s, k, v) => write([[s, k, v]]);
export const del = (s, k) => write([[s, k]]);
/* ops: [store, key, value]; leaving the value out deletes. All of them land, or none. */
export async function write(ops) {
  if (!ops.length) return;
  if (!db) { ops.forEach(([s, k, v]) => v === undefined ? mem[s].delete(k) : mem[s].set(k, v)); return; }
  const t = db.transaction([...new Set(ops.map(o => o[0]))], 'readwrite'), done = wait(t);
  for (const [s, k, v] of ops) { const o = t.objectStore(s); v === undefined ? o.delete(k) : o.put(v, k); }
  return done;
}
