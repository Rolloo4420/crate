/* Reads what a DJ copies from a shop or release page: a link, a tracklist, or both. */
const nice = s => { try { s = decodeURIComponent(s); } catch { /* keep it as it is */ } return s.replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()); };
export const SITES = { discogs: 'Discogs', mb: 'MusicBrainz', bandcamp: 'Bandcamp', deejay: 'deejay.de', beatport: 'Beatport' };
export const siteName = s => SITES[s] || '';

/* What the address alone says about a release. */
export function readLink(text) {
  const m = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']*/i.exec(text); if (!m) return null;
  let u; try { u = new URL(/^https?:/i.test(m[0]) ? m[0].replace(/^http:/i, 'https:') : 'https://' + m[0]); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^(www|m)\./, ''), p = u.pathname.split('/').filter(Boolean), url = u.origin + u.pathname, is = d => h === d || h.endsWith('.' + d);
  let x;
  if (is('discogs.com') && (x = /\/(release|master)\/(?:view\/)?(\d+)/.exec(u.pathname))) return { src: 'discogs', id: x[2], master: x[1] === 'master', url };
  if (is('musicbrainz.org') && (x = /\/release\/([0-9a-f-]{36})/.exec(u.pathname))) return { src: 'mb', id: x[1], url };
  if (is('bandcamp.com') && /^(album|track)$/.test(p[0]) && p[1]) return { src: 'bandcamp', url, title: nice(p[1]) };
  if (is('beatport.com') && (x = /\/(?:release|track)\/([^/]+)\/\d+/.exec(u.pathname))) return { src: 'beatport', url, title: nice(x[1]) };
  if (is('deejay.de') && (x = /^\/(.+?)_+(?:Vinyl|CD|LP|Cassette|Tape)?_*(\d{4,})$/i.exec(u.pathname))) { const w = x[1].split('_').filter(Boolean), c = /\d/.test(w.at(-1)) && w.length > 1 ? w.pop() : ''; return { src: 'deejay', url, title: nice(w.join('_')), cat: c }; }
  return { src: 'link', url };
}

const TIME = /[\s([]*\b\d{1,2}:\d{2}(?::\d{2})?\b[)\]]*/, NOISE = /^(buy track|buy|lyrics|info|play|share|wishlist|digital track|streaming.*|add to cart|tracklist:?|tracks?:?|title|artists?|duration|position|[\d.,]+\s?[€$£]|[€$£]\s?[\d.,]+|[-–—•]+)$/i;
const POS = /^\(?([A-Z]{1,2}\d{1,2}|[A-H]|\d{1,2}[-.]\d{1,2}|\d{1,2})\)?(?:\s*[.:)\]\-–—]\s*|\s+|$)(.*)$/i;
const clean = s => s.replace(TIME, ' ').replace(/^[\s.:\-–—]+|[\s\-–—|]+$/g, '').replace(/\s+/g, ' ').trim();
/* Lines such as "A1 Night Ride 5:32", "1. Night Ride" or a position on a line of its own. */
export function readTracks(text) {
  const raw = text.split(/\r?\n/).map(s => s.replace(/https?:\/\/\S+/g, '').replace(/\t/g, ' ').trim()).filter(s => s && !NOISE.test(s)), rows = [];
  const letters = raw.filter(s => /^[A-H]([.:)\]\-–—]|\s)/i.test(s)).map(s => s[0].toUpperCase()), sided = new Set(letters).size > 1;
  let wait = null; const before = [];
  for (const s of raw) {
    const m = POS.exec(s), bare = m && /^[A-H]$/i.test(m[1]), ok = m && !(TIME.exec(s)?.index === 0) && (!bare || sided || /^.[.:)\]]/.test(s)) && !(/^\d+$/.test(m[1]) && /^\d+\s/.test(s) && +m[1] !== rows.length + 1);
    if (ok && !clean(m[2])) { wait = m[1]; continue; }
    if (ok && !wait) { rows.push({ pos: m[1].toUpperCase(), title: clean(m[2]) }); continue; }
    const t = clean(s); if (!t) continue;
    if (wait) { rows.push({ pos: wait.toUpperCase(), title: t }); wait = null; } else (rows.length ? [] : before).push([t, TIME.test(s)]);
  }
  if (rows.length) return { tracks: rows, top: before.map(x => x[0]) };
  const timed = before.filter(x => x[1]); const use = timed.length ? timed : before.length > 1 ? before : [];
  return { tracks: use.map((x, i) => ({ pos: String(i + 1), title: x[0] })), top: timed.length ? before.filter(x => !x[1]).map(x => x[0]) : before.length === 1 ? [before[0][0]] : [] };
}
export function readPaste(text) {
  const link = readLink(text), { tracks, top } = readTracks(link ? text.replace(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*/gi, '') : text);
  const line = top.find(s => /\s[-–—]\s/.test(s)), [a, ...b] = line ? line.split(/\s[-–—]\s/) : [];
  return { link, tracks: tracks.slice(0, 100), artist: a || '', title: b.join(' - ') || link?.title || (top.length === 1 ? top[0] : '') };
}
