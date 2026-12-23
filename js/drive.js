/* Backup to the user's own Google Drive, in a folder called "Crate backup". The app can only see files it made itself. */
import { GOOGLE_CLIENT_ID } from './config.js';
import * as db from './db.js';
import { S, real, setting, photoBlob, storePicture, putRecords } from './store.js';
import { snapshot, clean, merge, markSaved } from './backup.js';
import { loadImage, thumbOf, sha } from './photo.js';
import { uid } from './ui.js';

const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const available = () => !!GOOGLE_CLIENT_ID;
let tok = null, folder = null, files = null, busy = null;
/* Google's pass lasts about an hour. It is kept on this phone for that hour, so closing and opening Crate does not ask again. */
export async function wake() { if (!available() || !S.set.drive) return; const t = await db.get('kv', 'pass').catch(() => null); if (t?.until > Date.now() + 30000) tok ||= t; }
const drop = () => { tok = null; db.del('kv', 'pass').catch(() => { }); };
export const signedIn = () => !!tok && tok.until > Date.now() + 30000;
export const running = () => busy;
const say = p => { busy = p; window.dispatchEvent(new CustomEvent('crate-drive', { detail: p })); };

let gis; const loadGIS = () => gis ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { gis = null; no(new Error('Google sign-in could not load. Check your connection.')); }; document.head.append(s); });
export const warm = () => available() && loadGIS().catch(() => { });
/* Must be called from a tap, because Google opens its own window. */
export async function signIn() {
  if (signedIn()) return; await loadGIS();
  tok = await new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: SCOPE, ...(S.set.drive && S.set.gmail ? { login_hint: S.set.gmail } : {}),
    callback: r => r.access_token && google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE) ? ok({ t: r.access_token, until: Date.now() + r.expires_in * 1000 }) : no(new Error('Google Drive access was not allowed.')),
    error_callback: e => no(new Error(e.type === 'popup_failed_to_open' ? 'The Google window was blocked. Allow pop-ups for Crate and try again.' : 'Google sign-in was closed.'))
  }).requestAccessToken({ prompt: S.set.drive ? '' : 'consent' }));
  await db.put('kv', 'pass', tok).catch(() => { });
  /* remembered on this phone only, so the next sign-in goes straight to the right account */
  try { const m = (await (await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {}, 0)).json()).user?.emailAddress; if (m) await setting({ gmail: m }); } catch { if (!tok) throw new Error('Google sign-in did not work. Try again.'); }
}
export async function disconnect() { drop(); folder = files = null; await setting({ drive: null, gmail: null }); }

async function call(url, opt = {}, tries = 4) {
  if (!signedIn()) throw Object.assign(new Error('Google needs you to sign in again.'), { signin: true });
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + tok.t } }); } catch { if (i >= tries) throw new Error('The connection dropped. What was already saved stays saved.'); }
    if (r?.ok) return r;
    if (r?.status === 401) { drop(); throw Object.assign(new Error('Google needs you to sign in again.'), { signin: true }); }
    const why = r ? await r.text() : ''; if (/storageQuotaExceeded/.test(why)) throw new Error('Your Google Drive is full. Free some space there, or save a backup file.');
    if (r && r.status !== 429 && r.status < 500 && !/rateLimit/i.test(why)) throw Object.assign(new Error('Google Drive refused a file.'), { status: r.status });
    if (i >= tries) throw new Error('Google Drive is not answering. Try again later.');
    await new Promise(f => setTimeout(f, 800 * 2 ** i + Math.random() * 400));
  }
}
const q = o => new URLSearchParams(o).toString(), FIELDS = 'id,size,sha256Checksum,appProperties,modifiedTime';
async function connect() {
  if (!folder) {
    const r = await (await call(`${API}?${q({ q: "mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='crate' and value='folder' }", fields: 'files(id)' })}`)).json();
    folder = r.files[0]?.id || (await (await call(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Crate backup', mimeType: 'application/vnd.google-apps.folder', appProperties: { crate: 'folder' } }) })).json()).id;
  }
  files = { data: null, photos: new Map() }; let page = '';
  do {
    const r = await (await call(`${API}?${q({ q: `'${folder}' in parents and trashed=false`, pageSize: 1000, fields: `nextPageToken,files(${FIELDS})`, ...(page ? { pageToken: page } : {}) })}`)).json();
    for (const f of r.files) { const a = f.appProperties || {}; if (a.crate === 'data') { if (!files.data || f.modifiedTime > files.data.modifiedTime) files.data = f; } else if (a.crate === 'photo') files.photos.set(a.sha, f); }
    page = r.nextPageToken;
  } while (page);
}
async function upload(meta, blob, fileId) {
  const b = 'crate' + uid(), body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(fileId ? meta : { ...meta, parents: [folder] })}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]);
  return (await call(`${UP}${fileId ? '/' + fileId : ''}?uploadType=multipart&fields=${FIELDS}`, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).json();
}
const media = async fid => (await call(`${API}/${fid}?alt=media`)).blob();
const zip = async t => typeof CompressionStream === 'undefined' ? new Blob([t], { type: 'application/json' }) : new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
async function readData() {
  const b = await media(files.data.id), h = new Uint8Array(await b.slice(0, 2).arrayBuffer());
  const t = h[0] === 31 && h[1] === 139 ? await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await b.text(); return clean(JSON.parse(t));
}

/* After signing in: is there already a backup there that this phone does not know? */
export async function peek() {
  await connect(); if (!files.data) { await setting({ drive: { rev: 0 } }); return null; }
  if (S.set.drive?.rev) return null;
  const d = await readData(); return { count: d.records.length, made: d.made, d };
}
export async function adopt(p) {
  const m = await merge(p.d, { bring: true, saved: true }); await setting({ drive: { rev: +files.data.appProperties.rev || 1 }, lastBackup: p.made, metaBk: S.set.meta || 0 }); return m;
}
const pool = async (xs, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) await fn(xs[i++]); })); };

export async function backup() {
  if (busy) return; if (!S.set.drive) throw new Error('Connect Google Drive first.');
  try {
    say({ what: 'backup', done: 0, of: 0 }); await connect(); await pull();
    const todo = real().filter(r => r.photo && r.loc === 'here' && !files.photos.has(r.photo.sha)); let n = 0;
    await pool(todo, 3, async r => {
      const b = await photoBlob(r.id); if (b) files.photos.set(r.photo.sha, await upload({ name: `${(r.artist + ' - ' + r.title).slice(0, 90).trim() || 'Record'}.jpg`, appProperties: { crate: 'photo', rid: r.id, sha: r.photo.sha } }, b));
      say({ what: 'backup', done: ++n, of: todo.length });
    });
    const cur = files.data && await (await call(`${API}/${files.data.id}?fields=${FIELDS}`)).json(); if (cur) { files.data = cur; await pull(); }
    const snap = snapshot(), metaAt = S.set.meta || 0, rev = (S.set.drive.rev || 0) + 1;
    files.data = await upload({ name: 'crate-data.json.gz', appProperties: { crate: 'data', rev: String(rev) } }, await zip(JSON.stringify(snap)), files.data?.id);
    await setting({ drive: { rev } });
    await markSaved(snap.records.filter(r => !r.photo || files.photos.has(r.photo.sha)).map(r => [r.id, r.updated]), metaAt, true);
  } finally { say(null); }
}
/* Take in edits made on the user's other phone before writing. */
async function pull() { const rev = +files.data?.appProperties?.rev || 0; if (rev && rev !== S.set.drive.rev) { await merge(await readData(), { saved: true }); await setting({ drive: { rev } }); } }

async function sharp(r) {
  if (!files) await connect(); const f = files.photos.get(r.photo.sha); if (!f) return null;
  const b = new Blob([await (await media(f.id)).arrayBuffer()], { type: 'image/jpeg' }); if (await sha(b) !== r.photo.sha) throw new Error('A photo arrived damaged.'); return b;
}
export const viewSharp = r => signedIn() ? sharp(r).catch(() => null) : Promise.resolve(null);
/* Brings back photos still waiting after a restore. Stops and continues safely. */
export async function fetchPending(all) {
  if (busy || !signedIn()) return 0; const todo = (all || real()).filter(r => r.loc === 'pending' || (all && r.loc === 'away')); if (!todo.length) return 0; let n = 0, bad = 0;
  try {
    say({ what: 'restore', done: 0, of: todo.length });
    await pool(todo, 4, async r => {
      const b = await sharp(r).catch(e => { if (e.signin) throw e; return null; });
      if (!b) bad++; else { const away = !all && S.shelves.get(r.shelf)?.packed; await storePicture(r.id, away ? null : b, await thumbOf(await loadImage(b))); const now = S.records.get(r.id); if (now?.photo?.sha === r.photo.sha) await putRecords([{ ...now, loc: away ? 'away' : 'here' }], false); }
      say({ what: 'restore', done: ++n, of: todo.length });
    });
  } finally { say(null); }
  return bad;
}
export async function verify(recs) { await connect(); return new Set(recs.filter(r => { const f = files.photos.get(r.photo.sha); return f && f.sha256Checksum === r.photo.sha && +f.size === r.photo.size; }).map(r => r.id)); }
