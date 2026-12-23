/* BPM and key from elsewhere: the user's own rekordbox collection file, and GetSongBPM with the user's own free key.
   Nothing here guesses. A value is filled in by itself only when title and artist both match and there is one answer. */
import * as db from './db.js';
import { S, norm, sideOf, cleanBpm, putRecords, saveRecord } from './store.js';

export const FROM = { mic: 'heard by your phone', tap: 'tapped by you', typed: 'typed in', rb: 'from rekordbox', web: 'from GetSongBPM' };
/* Where a track's BPM or key came from. Tracks saved before 1.4.0 only say so when they were heard. */
export const source = (t, f) => t[f] ? t.src?.[f] || (t.at ? 'mic' : 'typed') : '';

/* Any way of writing a key becomes the Camelot one: 8A, Am, A minor, F#m, Gbm, 1m, 6d */
export function camelot(s) {
  s = String(s || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b'); let m;
  if (m = /^0?([1-9]|1[0-2])\s*([AB])$/i.exec(s)) return m[1] + m[2].toUpperCase();
  if (m = /^0?([1-9]|1[0-2])\s*([md])$/i.exec(s)) return (+m[1] + 6) % 12 + 1 + (m[2].toLowerCase() === 'm' ? 'A' : 'B');
  if (!(m = /^([A-Ga-g])\s*([#b]?)\s*(m|min|minor|maj|major|M)?$/.exec(s))) return '';
  const n = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] ? 11 : 0)) % 12, minor = /^(m|min|minor)$/.test(m[3] || '');
  return ((minor ? n + 3 : n) * 7 + 7) % 12 + 1 + (minor ? 'A' : 'B');
}

const flat = s => norm(s).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const plain = t => flat(String(t || '').replace(/[([](original( mix| version)?)[)\]]/ig, ''));
const sameArtist = (a, b) => { a = ` ${flat(a)} `; b = ` ${flat(b)} `; return a.trim() !== '' && b.trim() !== '' && (a.includes(b) || b.includes(a)); };

/* ---- rekordbox: File, Export Collection in xml format ---- */
let rows = null, index = null;
const load = async () => { if (!index) { rows = (await db.get('kv', 'rekordbox').catch(() => null))?.rows || []; index = new Map(); for (const r of rows) { const k = plain(r[1]); index.has(k) ? index.get(k).push(r) : index.set(k, [r]); } } return index; };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, h, d, n) => { const c = h ? parseInt(h, 16) : +d; return n ? ENT[n] ?? all : c <= 0x10ffff ? String.fromCodePoint(c) : all; });
export async function readRekordbox(file) {
  const out = [], dec = new TextDecoder(), rd = file.stream().getReader(); let buf = '', seen = false;
  for (; ;) {
    const { value, done } = await rd.read(); buf += done ? dec.decode() : dec.decode(value, { stream: true });
    if (!seen && buf.length > 20) { if (!/<DJ_PLAYLISTS/i.test(buf.slice(0, 2000))) { if (done || buf.length > 2000) { rd.cancel().catch(() => { }); break; } } else seen = true; }
    let end = 0; const re = /<TRACK\s+((?:[\w:.-]+="[^"]*"\s*)+)\/?>/g;
    for (let m; m = re.exec(buf);) {
      end = re.lastIndex; const a = {}; for (const [, k, v] of m[1].matchAll(/([\w:.-]+)="([^"]*)"/g)) a[k] = v;
      const bpm = cleanBpm(a.AverageBpm), key = camelot(text(a.Tonality || '')); if (a.Name && (bpm || key)) out.push([text(a.Artist || '').slice(0, 200), text(a.Name).slice(0, 200), bpm, key]);
    }
    buf = buf.slice(Math.max(end, buf.lastIndexOf('<TRACK', buf.length), end ? 0 : buf.length - 2000)); if (done) break;
  }
  if (!seen) throw new Error('That is not a rekordbox collection file. In rekordbox, choose File, then Export Collection in xml format.');
  if (!out.length) throw new Error('No analysed tracks in that file. Analyse them in rekordbox first, then export again.');
  await db.put('kv', 'rekordbox', { rows: out }); index = null; return out.length;
}
export async function forgetRekordbox() { await db.del('kv', 'rekordbox'); index = null; }
const inRekordbox = async (artist, title) => ((await load()).get(plain(title)) || []).filter(r => sameArtist(r[0], artist)).map(([a, t, bpm, key]) => ({ artist: a, title: t, bpm, key, from: 'rb' }));
const single = xs => { const f = xs[0]; return f && xs.every(x => x.key === f.key && Math.abs((x.bpm || 0) - (f.bpm || 0)) < .6) ? f : null; };
/* Fills only what is empty. Returns how many tracks got something. */
export async function fillShelf() {
  let n = 0; const ch = [];
  for (const r of S.records.values()) {
    let hit = false; const tracks = [];
    for (const t of r.tracks) {
      const f = t.title.trim() && !(t.bpm && t.key) ? single(await inRekordbox(r.artist, t.title)) : null, add = {};
      if (f?.bpm && !t.bpm) add.bpm = f.bpm; if (f?.key && !t.key) add.key = f.key;
      if (Object.keys(add).length) { hit = true; n++; tracks.push(withValues(t, add, 'rb')); } else tracks.push(t);
    }
    if (hit) ch.push({ ...r, tracks });
  }
  if (ch.length) await putRecords(ch); return n;
}
/* The one way BPM and key are written, so each keeps where it came from. */
export function withValues(t, v, from, at) {
  const src = {}, x = { ...t }; for (const f of ['bpm', 'key']) { const s = f in v ? v[f] && from : source(t, f); if (f in v) { if (v[f]) x[f] = v[f]; else if (f === 'bpm') x.bpm = null; else delete x.key; } if (s) src[f] = s; }
  x.src = src; if (at) x.at = at; else if (src.bpm !== 'mic' && src.key !== 'mic') delete x.at;
  delete x.was; return x;
}

/* ---- 33 or 45, kept for each side in r.rpm. A track's BPM and key are always the ones at its side's speed, once that is known. ---- */
export const sideRpm = (r, t) => r.rpm?.[sideOf(t.pos)] || '';
export const otherRpm = rpm => rpm === '45' ? '33' : '45';
const TIMES = 45 / (100 / 3);
/* 45 is 1.35 times 33, which also lifts the music by about five semitones. */
export function bpmAt(bpm, from, to) {
  if (!bpm || from === to) return bpm || null; let x = to === '45' ? bpm * TIMES : bpm / TIMES;
  if (x > 300) x /= 2; else if (x < 40) x *= 2; return Math.round(x * 10) / 10; // outside what a BPM can be, so counted in half or double time
}
export const keyAt = (key, from, to) => { if (!key || from === to) return key || ''; const n = parseInt(key, 10) - 1 + (to === '45' ? 11 : 1); return n % 12 + 1 + key.slice(-1); };
function turned(t, from, to) {
  if (from === to || !t.bpm && !t.key) return t; const x = { ...t };
  if (t.was?.rpm === to) { x.bpm = t.was.bpm; if (t.was.key) x.key = t.was.key; else delete x.key; delete x.was; return x; }
  x.was = { rpm: from, bpm: t.bpm || null, ...(t.key ? { key: t.key } : {}) }; x.bpm = bpmAt(t.bpm, from, to); if (t.key) x.key = keyAt(t.key, from, to); return x;
}
/* The first time, what is saved counts as being at this speed, unless the phone heard it at the other one. */
export async function setSide(id, side, to) {
  const r = structuredClone(S.records.get(id)), old = r.rpm?.[side]; if (old === to) return false;
  r.tracks = r.tracks.map(t => sideOf(t.pos) === side ? turned(t, old || (t.at && source(t, 'bpm') === 'mic' ? t.at.rpm : to), to) : t);
  r.rpm = { ...r.rpm, [side]: to }; await saveRecord(r); return true;
}
/* For values measured at another speed than the side is set to. */
export const atSide = (r, t, rpm) => { const to = sideRpm(r, t); return to ? turned(t, rpm, to) : t; };

/* ---- GetSongBPM ---- */
export async function askWeb(artist, title, key = S.set.gsb) {
  const q = new URLSearchParams({ api_key: key, type: 'both', lookup: `song:${title} artist:${artist}`, limit: '10' }); let r, d;
  try { r = await fetch('https://api.getsong.co/search/?' + q, { signal: AbortSignal.timeout(12000) }); d = await r.json(); } catch { throw new Error('GetSongBPM did not answer. Check your connection and try again.'); }
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('GetSongBPM did not accept your key.'), { code: 'key' });
  if (r.status === 429) throw new Error('GetSongBPM has had too many searches. Try again in an hour.');
  if (!r.ok) throw new Error('GetSongBPM is not working right now.');
  return (Array.isArray(d.search) ? d.search : []).map(x => ({ artist: String(x.artist?.name || ''), title: String(x.title || ''), bpm: cleanBpm(x.tempo), key: camelot(x.key_of) || camelot(x.open_key), from: 'web' })).filter(x => (x.bpm || x.key) && plain(x.title) === plain(title) && sameArtist(x.artist, artist));
}
export async function hunt(artist, title) {
  const n = (await load(), rows.length), out = { hits: await inRekordbox(artist, title), rb: n > 0, web: !!S.set.gsb, error: '' };
  if (out.web) try { out.hits.push(...await askWeb(artist, title)); } catch (e) { out.error = e.message; }
  const seen = new Set(); out.hits = out.hits.filter(h => { const k = [h.from, h.bpm, h.key].join(); return !seen.has(k) && seen.add(k); }).slice(0, 4); return out;
}
