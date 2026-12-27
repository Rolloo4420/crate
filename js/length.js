/* How long a track lasts, and what a running order adds up to. A length comes from Discogs or MusicBrainz, or from the track's video. */
import { S, norm, saveRecord } from './store.js';
import { linkOf } from './screens/record.js';
import { parseLink } from './player.js';
import { details } from './lookup.js';
import { PREVIEW } from './config.js';

/* A video under 45 seconds is a preview, and one over 20 minutes holds more than this track. */
const sane = s => s >= 45 && s <= 1200 ? Math.round(s) : 0;
export function videoLength(r, t) {
  const l = linkOf(r, t); if (l?.type !== 'yt' || l.start || r.tracks.some(x => x.id !== t.id && linkOf(r, x)?.id === l.id)) return 0;
  return sane((r.videos || []).find(v => v.dur && parseLink(v.uri)?.id === l.id)?.dur || (t.vid?.id === l.id ? t.vid.s : 0));
}
const kept = new WeakMap(); // a saved record is a new object, so what was worked out for the old one is forgotten with it
export function lengthOf(r, t) {
  if (t.len) return t.len; let m = kept.get(r); if (!m) kept.set(r, m = new Map());
  if (!m.has(t)) m.set(t, videoLength(r, t)); return m.get(t);
}

/* One line of a running order: its seconds, and whether a length is missing. A whole record counts every track on it. */
export function lineLength(r, t, whole) {
  const ts = t ? [t] : whole ? r.tracks : [], s = ts.map(x => lengthOf(r, x));
  return { s: s.reduce((a, b) => a + b, 0), gap: !s.length || s.includes(0) };
}
const spell = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
export function total(lines) {
  const s = lines.reduce((a, x) => a + x.s, 0), gaps = lines.filter(x => x.gap).length;
  return { text: !s ? 'No lengths yet' : gaps ? `At least ${spell(Math.floor(s / 60))}` : spell(Math.max(1, Math.round(s / 60))), gaps };
}

/* "6:12", "612" or just "6" for six minutes. Nothing for an empty box, null for something that is no length. */
export function readLength(x) {
  const s = String(x || '').trim().replace(/[.,\s]+/g, ':'); if (!s) return 0;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s) || /^(\d{1,2})$/.exec(s), n = m ? +m[1] * 60 + +(m[2] || 0) : 0; return n >= 10 && +(m[2] || 0) < 60 && n <= 3600 ? n : null;
}
export const showLength = s => s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
/* A typed length stays, also when the record is looked up again. An empty box gives the track back what Crate finds by itself. */
export async function typeLength(id, tid, s) {
  const c = structuredClone(S.records.get(id)), t = c.tracks.find(x => x.id === tid); if (s) { t.len = s; t.typed = 1; } else { delete t.len; delete t.typed; delete c.asked; } await saveRecord(c);
}

/* The player knows how long its video is. Kept for a track whose length nobody else gave. */
export async function heardLength(id, tid, video, s) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t || !sane(s) || lengthOf(r, t) || linkOf(r, t)?.id !== video) return;
  const c = structuredClone(r); c.tracks.find(x => x.id === tid).vid = { id: video, s: Math.round(s) }; await saveRecord(c);
}

/* Records that came in before Crate kept lengths are asked for once, one after another. */
export async function findLengths(ids, on, changed) {
  if (PREVIEW) return;
  for (const id of new Set(ids)) {
    const r = S.records.get(id), src = r?.ref?.src; if (!on()) return;
    if (!r || r.asked || !r.ref?.id || !(src === 'mb' || src === 'discogs' && S.set.discogs) || !r.tracks.some(t => !lengthOf(r, t))) continue;
    let d; try { d = await details({ src, id: r.ref.id }); } catch (e) { if (e.status === 404) continue; return; }
    const now = S.records.get(id); if (!now) continue; const c = structuredClone(now), same = s => norm(s || '').trim(); c.asked = 1;
    for (const t of c.tracks) if (!t.len) { const f = d.tracks.find(x => x.len && x.title && same(x.title) === same(t.title)) || d.tracks.find(x => x.len && x.pos && x.pos.toUpperCase() === t.pos.toUpperCase()); if (f) t.len = f.len; }
    await saveRecord(c); if (on()) changed();
    await new Promise(f => setTimeout(f, 1100));
  }
}
