/* Finds a release by barcode, catalogue number or title. Discogs when a token is set, MusicBrainz otherwise. */
import { S, norm } from './store.js';
import { PREVIEW } from './config.js';

const DG = 'https://api.discogs.com', MB = 'https://musicbrainz.org/ws/2';
export class LookupError extends Error { constructor(m, code, status) { super(m); this.code = code; this.status = status; } }
const sent = []; // when Discogs was asked; it allows 60 questions a minute
/* Searching while someone types may not use up the questions that Find and Add need. */
export const busy = () => { while (sent.length && Date.now() - sent[0] > 60000) sent.shift(); return sent.length > 40; };
async function json(url, who, again = true) {
  if (who === 'Discogs') { sent.push(Date.now()); if (sent.length > 200) sent.shift(); }
  let r; if (PREVIEW) throw new LookupError('This look-around copy cannot search online. The real app can. Type the details for now.', 'net');
  try { r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }); }
  catch { throw new LookupError(navigator.onLine === false ? 'You are offline. Type the details, or try again later.' : who === 'Discogs' ? 'Discogs did not answer. Check your internet first, then your token in More, Autofill.' : `${who} did not answer. Try again, or type the details.`, 'net'); }
  if (r.status === 503 && again) { await new Promise(f => setTimeout(f, 1600)); return json(url, who, false); }
  if (r.status === 401 || r.status === 403) throw new LookupError('Discogs did not accept your token. Check it in More, Autofill.', 'token');
  if (r.status === 429 || r.status === 503) throw new LookupError(`${who} is busy. Wait a minute and try again.`, 'busy');
  if (!r.ok) throw new LookupError(`${who} could not answer that search.`, 'http', r.status);
  /* hotel and café Wi-Fi often answers with a web page of its own, and lists can have holes in them */
  let d; try { d = JSON.parse(await r.text(), (k, v) => Array.isArray(v) ? v.filter(x => x != null && !(x.constructor === Object && !Object.keys(x).length)) : v); } catch { }
  if (!d || typeof d !== 'object') throw new LookupError(`${who} sent something Crate cannot read. If this Wi-Fi asks you to sign in, do that first, then try again.`, 'net');
  return d;
}
const qs = o => new URLSearchParams(o).toString();
export const source = () => S.set.discogs ? 'Discogs' : 'MusicBrainz';
const digits = s => s.replace(/[\s-]/g, '');
const isCode = s => /^\d{8,14}$/.test(digits(s));
const looksCat = s => /\d/.test(s) && s.trim().split(/\s+/).length <= 3;
const cleanName = s => String(s || '').replace(/\s\(\d+\)$/, '').trim();

const key = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
const sameCat = (q, h) => !!key(q) && String(h.cat || '').split(',').some(c => key(c) === key(q));
const asTyped = (q, h) => String(h.cat || '').split(',').some(c => norm(c).trim() === norm(q).trim());
/* Sure: the catalogue number is the same, or every word asked for is in the result. Anything else is only offered, never filled in. */
export const isSure = (q, h) => sameCat(q, h) || (w => !!w.length && w.every(x => norm(`${h.name} ${h.cat} ${h.label || ''}`).includes(x)))(norm(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
/* Part of a number or name fits many records. One is only taken without asking when the whole number or name is there and points to a single title. */
const certain = (q, hits) => {
  const one = f => { const got = hits.filter(f); return new Set(got.map(h => key(h.name))).size === 1 && f; };
  if (isCode(q)) return one(() => true) || (() => false);
  const whole = /\p{L}/u.test(q) && /\d/.test(q) && key(q).length > 3, words = norm(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean).length > 1;
  return whole && one(h => sameCat(q, h)) || one(h => key(h.name) === key(q)) || words && !hits.some(h => sameCat(q, h)) && one(h => isSure(q, h)) || (() => false);
};
const unique = hits => { const seen = new Set(); return hits.filter(h => { const k = h.src + h.id; return !seen.has(k) && seen.add(k); }); };
const rank = (q, all) => { const hits = unique(all), sure = certain(q, hits); return hits.map(h => ({ ...h, sure: sure(h) })).sort((a, b) => (sameCat(q, b) - sameCat(q, a)) || (asTyped(q, b) - asTyped(q, a)) || (b.sure - a.sure) || (!!b.vinyl - !!a.vinyl)).slice(0, 20); };
/* Shops and labels write the same number as UR-049, UR 049 or UR049. */
export function catForms(q) { const t = q.trim(), m = /^(\p{L}+)[\s\-_.]*(\d.*)$/u.exec(t); return [...new Set(m ? [t, `${m[1]} ${m[2]}`, `${m[1]}-${m[2]}`, m[1] + m[2]] : [t])]; }

/* Discogs hides why it refused a request, so any failure there falls back to MusicBrainz. */
const kept = new Map(), KEEP = 600000;
/* Answers are kept for ten minutes, so coming back to a search shows it at once. */
const remember = async (k, ask) => { const o = kept.get(k); if (o && Date.now() - o.at < KEEP) return structuredClone(o.v); const v = await ask(); if (Array.isArray(v) ? v.length : v) { kept.set(k, { at: Date.now(), v }); if (kept.size > 60) kept.delete(kept.keys().next().value); } return structuredClone(v); };
export const find = q => remember(`q ${!!S.set.discogs} ${q}`, () => findNow(q));
async function findNow(q) {
  if (!S.set.discogs) return rank(q, await findMB(q));
  let r; try { r = rank(q, await findDiscogs(q)); } catch (e) { const m = await findMB(q).catch(() => []); if (m.length) return rank(q, m); throw e; }
  return r.some(h => h.sure || isSure(q, h)) ? r : rank(q, [...r, ...await findMB(q).catch(() => [])]);
}
/* Tries a token on a real search before it is saved. */
export const checkToken = token => json(`${DG}/database/search?${qs({ q: 'vinyl', per_page: 1, token })}`, 'Discogs');
export const details = hit => remember(`d ${hit.src} ${hit.id}`, () => hit.src === 'discogs' ? discogsDetails(hit.id) : mbDetails(hit.id));

const asHit = x => ({ src: 'discogs', id: x.id, name: x.title || 'Untitled', sub: [x.year, x.country, (x.format || []).slice(0, 3).join(', ')].filter(Boolean).join(', '), cat: x.catno || '', label: (x.label || []).join(' '), vinyl: /vinyl/i.test((x.format || []).join()), thumb: x.thumb || '' });
/* Everything Discogs has under these words, the way its own search box works. Only offered, never taken as sure. */
export const findMore = q => remember(`m ${q}`, async () => unique(((await json(`${DG}/database/search?${qs({ type: 'release', per_page: 50, q: isCode(q) ? digits(q) : q.trim(), token: S.set.discogs })}`, 'Discogs')).results || []).map(asHit)).sort((a, b) => !!b.vinyl - !!a.vinyl));
/* The same word, give or take one letter that was misread or mistyped. */
export const near = (a, b) => { if (a === b) return true; if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, bad = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; } else { if (++bad > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } } return bad + (a.length - i) + (b.length - j) <= 1; };
const wordsOf = s => [...new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean))];
/* Any words from a record: artist, track, label or number, in any order, the last one perhaps half typed. Only offered, never taken as sure. */
export const suggest = (q, quick) => remember(`s ${!!S.set.discogs} ${!!quick} ${norm(q).trim()}`, () => S.set.discogs ? byWords(q, quick) : anyMB(q));
async function byWords(q, quick) {
  const w = wordsOf(q), go = async o => ((await json(`${DG}/database/search?${qs({ type: 'release', per_page: 25, ...o, token: S.set.discogs })}`, 'Discogs')).results || []).map(asHit);
  const share = h => { const have = wordsOf(`${h.name} ${h.cat} ${h.label}`), all = key(`${h.name} ${h.cat} ${h.label}`); return w.filter(x => have.some(y => y.startsWith(x) || near(x, y)) || x.length > 3 && all.includes(x)).length / w.length; };
  const plain = q.replace(/\s[-–—]\s/g, ' ').trim(), scored = (hs, track) => hs.map(h => ({ ...h, fits: Math.max(share(h), track ? .7 : 0) }));
  const [a, b] = await Promise.all([go({ q: plain }), looksCat(q) ? go({ catno: plain }) : go({ track: plain })]);
  let all = [...scored(a), ...scored(b, !looksCat(q))];
  if (!all.length && w.length > 1 && !quick) { // one word may be half typed or misread: leave each out in turn
    const without = [w.length - 1, ...w.map((x, i) => i).slice(0, -1).sort((i, j) => w[i].length - w[j].length)].slice(0, 4);
    all = (await Promise.all(without.map(i => go({ q: w.filter((x, k) => k !== i).join(' ') })))).flatMap(x => scored(x)).filter(h => h.fits >= .5);
  }
  return unique(all.sort((x, y) => y.fits - x.fits)).sort((x, y) => (y.fits - x.fits) || (!!y.vinyl - !!x.vinyl)).slice(0, 25);
}
/* One question only, because MusicBrainz allows one a second. */
async function anyMB(q) {
  const w = q.split(/\s+/).map(lucene).filter(Boolean), one = (x, i) => { const y = i === w.length - 1 && !/\\/.test(x) ? [x, x + '*'] : [x]; return `(${y.map(v => `release:${v} OR artist:${v} OR label:${v} OR catno:${v}`).join(' OR ')})`; };
  return asMB((await json(`${MB}/release/?${qs({ query: w.map(one).join(' AND '), fmt: 'json', limit: 20 })}`, 'MusicBrainz')).releases || []);
}
async function findDiscogs(q) {
  const base = { type: 'release', per_page: 15, token: S.set.discogs };
  const go = async o => (await json(`${DG}/database/search?${qs({ ...base, ...o })}`, 'Discogs')).results || [];
  const plain = q.replace(/\s[-–—]\s/g, ' ').trim(), [by, ...rest] = q.split(/\s[-–—]\s/), name = rest.join(' - ');
  const [typed, ...forms] = looksCat(q) ? catForms(q).map(catno => ({ catno })) : [];
  /* each step only runs if the one before found nothing sure; what is in one step is asked at the same time */
  const steps = isCode(q) ? [[{ barcode: digits(q) }]] : [typed ? [typed] : [], forms, [{ q: plain, format: 'Vinyl' }], [{ q: plain }, name ? { artist: by, track: name } : { track: plain }]].filter(x => x.length);
  let all = [];
  for (const step of steps) {
    all = all.concat((await Promise.all(step.map(go))).flat().map(asHit));
    if (all.some(h => step[0].catno ? sameCat(q, h) : isSure(q, h))) break;
  }
  return all;
}
/* A master is the family of pressings: take its main one. */
export async function fromLink(l) {
  if (l.src === 'mb') return mbDetails(l.id);
  if (!S.set.discogs) throw new LookupError('Reading a Discogs link needs your free Discogs token. Turn it on in More, Autofill.', 'token');
  const id = l.master ? (await json(`${DG}/masters/${l.id}?${qs({ token: S.set.discogs })}`, 'Discogs')).main_release : l.id;
  return discogsDetails(id);
}
const names = a => (a || []).map((x, i, l) => cleanName(x.anv || x.name) + (i < l.length - 1 ? (x.join && x.join !== ',' ? ` ${x.join} ` : ', ') : '')).join('');
/* What a release and a line in someone's collection have in common. Records without a number are listed as "none". */
const basics = d => {
  const f = d.formats?.[0], cat = d.labels?.[0]?.catno || '';
  return { id: d.id, title: d.title || '', artist: names(d.artists), label: cleanName(d.labels?.[0]?.name), cat: /^none$/i.test(cat.trim()) ? '' : cat, year: d.year ? String(d.year) : '', genre: d.styles?.[0] || d.genres?.[0] || '', format: f ? [f.name, ...(f.descriptions || []).slice(0, 2)].join(', ') : '' };
};
/* The account a token belongs to, and its collection, oldest first so that pages do not shift while they are read. */
export const whoAmI = async () => (await json(`${DG}/oauth/identity?${qs({ token: S.set.discogs })}`, 'Discogs')).username;
export async function collectionPage(user, page, per = 100) {
  const d = await json(`${DG}/users/${encodeURIComponent(user)}/collection/folders/0/releases?${qs({ page, per_page: per, sort: 'added', sort_order: 'asc', token: S.set.discogs })}`, 'Discogs');
  return { ...d, releases: d.releases.map(x => ({ instance: x.instance_id, added: Date.parse(x.date_added) || 0, basic: { ...basics({ id: x.id, ...x.basic_information }), formats: x.basic_information.formats, url: `https://www.discogs.com/release/${x.id}` } })) };
}
/* "6:12" or "1:02:03". Many vinyl releases have none. */
const lasts = x => { const s = /^\d{1,3}(:\d{2}){1,2}$/.test(x || '') ? x.split(':').reduce((a, n) => a * 60 + +n, 0) : 0; return s ? { len: s } : {}; };
async function discogsDetails(id) {
  const d = await json(`${DG}/releases/${encodeURIComponent(id)}?${qs({ token: S.set.discogs })}`, 'Discogs');
  const base = basics(d), artist = base.artist, tracks = [];
  const add = t => { if (t.type_ === 'heading') return; if (t.sub_tracks?.length && !t.position) return t.sub_tracks.forEach(add); const by = names(t.artists); tracks.push({ pos: t.position || '', title: (by && by !== artist ? by + ' - ' : '') + (t.title || ''), ...lasts(t.duration) }); };
  (d.tracklist || []).forEach(add);
  return {
    src: 'discogs', ...base, id, url: d.uri || `https://www.discogs.com/release/${id}`, tracks,
    videos: (d.videos || []).map(v => ({ uri: v.uri, title: v.title || '', dur: v.duration || 0 })), image: d.images?.[0]?.uri150 || d.thumb || ''
  };
}

const words = s => s.split(/\s+/).map(lucene).filter(Boolean).map(w => `(release:${w} OR artist:${w})`).join(' AND ');
const lucene = s => s.replace(/([+\-!(){}[\]^"~*?:\\/&|])/g, '\\$1');
async function findMB(q) {
  const go = async query => (await json(`${MB}/release/?${qs({ query, fmt: 'json', limit: 15 })}`, 'MusicBrainz')).releases || [];
  const tries = isCode(q) ? [`barcode:${digits(q)}`] : looksCat(q) ? [catForms(q).map(c => `catno:"${lucene(c)}"`).join(' OR '), words(q)] : [`${words(q)} AND format:*Vinyl*`, words(q)];
  for (const [i, t] of tries.entries()) {
    if (i) await new Promise(r => setTimeout(r, 1100)); // MusicBrainz allows one request a second
    const r = await go(t); if (!r.length) continue;
    return asMB(r);
  }
  return [];
}
const asMB = r => r.map(x => ({
  src: 'mb', id: x.id, name: `${credit(x['artist-credit'])} - ${x.title}`, cat: (x['label-info'] || []).map(l => l['catalog-number']).filter(Boolean).join(', '), label: (x['label-info'] || []).map(l => l.label?.name || '').join(' '), vinyl: /vinyl/i.test((x.media || []).map(m => m.format).join()), thumb: '',
  sub: [x.date?.slice(0, 4), x.country, x.media?.[0]?.format].filter(Boolean).join(', ')
})).sort((a, b) => b.vinyl - a.vinyl);
const credit = a => (a || []).map(x => (x.name || x.artist?.name || '') + (x.joinphrase || '')).join('');
async function mbDetails(id) {
  const d = await json(`${MB}/release/${encodeURIComponent(id)}?inc=recordings+artist-credits+labels+release-groups+genres&fmt=json`, 'MusicBrainz');
  const artist = credit(d['artist-credit']), g = [...(d.genres || []), ...(d['release-group']?.genres || [])].sort((a, b) => b.count - a.count)[0];
  const multi = (d.media || []).length > 1;
  return {
    src: 'mb', id, url: `https://musicbrainz.org/release/${id}`, title: d.title || '', artist, label: d['label-info']?.[0]?.label?.name || '', cat: d['label-info']?.[0]?.['catalog-number'] || '', year: (d.date || '').slice(0, 4),
    genre: g ? g.name[0].toUpperCase() + g.name.slice(1) : '', format: d.media?.[0]?.format || '', videos: [], image: '',
    tracks: (d.media || []).flatMap((m, i) => (m.tracks || []).map(t => { const by = credit(t['artist-credit']); return { pos: multi && /^\d+$/.test(t.number) ? `${i + 1}-${t.number}` : t.number || '', title: (by && by !== artist ? by + ' - ' : '') + t.title, ...(t.length > 0 ? { len: Math.round(t.length / 1000) } : {}) }; }))
  };
}

/* YouTube's own search, with the user's free key. Google allows each key 100 searches a day. */
export async function findVideos(q, k = S.set.yt) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${qs({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 6, q, key: k })}`, { signal: AbortSignal.timeout(12000) }).catch(() => { throw new LookupError(navigator.onLine === false ? 'You are offline.' : 'YouTube did not answer. Try again.', 'net'); });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const why = JSON.stringify(d.error || ''); throw /quota|rateLimit/i.test(why) ? new LookupError('Your 100 free YouTube searches for today are used up. They come back tomorrow.', 'quota') : new LookupError('YouTube did not accept your key. Check it in More, Autofill.', 'token'); }
  const plain = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
  return (d.items || []).filter(x => x.id?.videoId).map(x => ({ uri: `https://www.youtube.com/watch?v=${x.id.videoId}`, title: plain(x.snippet?.title), by: plain(x.snippet?.channelTitle), dur: 0 }));
}

/* How well a video title fits a track, 0 to 1. */
export function fit(track, video, artist = '') {
  const w = norm(track).split(/[^a-z0-9]+/).filter(x => x.length > 1), v = norm(video); if (!w.length) return 0;
  const hit = w.filter(x => v.includes(x)).length / w.length, a = norm(artist).split(/[^a-z0-9]+/).filter(x => x.length > 2);
  return hit * .85 + (a.length ? a.filter(x => v.includes(x)).length / a.length * .15 : 0);
}

/* Whether a video is surely this track and not a look-alike: "Talk-2" is not "Talk-1", and "Lift" is not "Lift (Dub)".
   Titles are cut at spaced dashes and brackets; the track's name must be one whole piece. */
const pieces = s => String(s || '').split(/\s[-–—|:~]+\s|[()[\]{}|"“”/]|\s\/\s/).map(x => norm(x).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter(Boolean);
const PLAIN = /^(original|original mix|original version)$/, OTHER = /\b(remix|rmx|mix|dub|edit|version|rework|refix|vip|instrumental|acapella|a cappella|reprise|live|part|pt|medley|preview|snippets?|megamix)\b/, SPOT = '[a-h][1-9]?';
export function sameTrack(r, t, video) {
  const want = pieces(t.title).filter(x => !PLAIN.test(x)), have = pieces(video).filter(x => !PLAIN.test(x)), pos = norm(t.pos || ''); if (!want.length) return false;
  let spot = ''; const bare = x => { const m = new RegExp(`^(${SPOT}) (.+)$`).exec(x) || new RegExp(`^(.+) (${SPOT})$`).exec(x); if (!m) return x; const a = new RegExp(`^${SPOT}$`).test(m[1]); spot = a ? m[1] : m[2]; return a ? m[2] : m[1]; };
  for (const w of want) if (!have.includes(w) && !have.some(h => bare(h) === w)) return false;
  spot ||= have.find(h => new RegExp(`^${SPOT}$`).test(h) && !want.includes(h)) || ''; if (spot && pos && spot !== pos) return false;
  const known = [...want, ...pieces(r.title), ...pieces(r.artist), ...pieces(r.label), ...pieces(r.cat)];
  if (have.some(h => OTHER.test(h) && !known.includes(h) && !want.includes(bare(h)))) return false;
  return !r.tracks.some(x => x.id !== t.id && x.title && pieces(x.title).length && !pieces(x.title).every(p => known.includes(p)) && pieces(x.title).every(p => have.includes(p))); // a video of several tracks
}
