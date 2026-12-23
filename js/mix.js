/* What mixes well next: compares one track with the others by the user's own stickers, BPM and key.
   Pairs the user saved come first. A missing BPM or key never rules a track out; the rest of what is known decides. */
import { S, list, matches } from './store.js';
import { source } from './tempo.js';

/* How far a turntable's pitch slider normally goes, up or down. */
export const REACH = .08;
const WEIGHT = { mood: 40, bpm: 40, key: 20 }, UNKNOWN = .35;
export const moodsOf = (r, t) => t?.moods.length ? t.moods : r.moods;

/* How much the other track must speed up or slow down. Half and double time also line up. */
export function pitch(bpm, other) {
  if (!bpm || !other) return null;
  return [1, 2, .5].map(k => ({ by: bpm / (other * k) - 1, times: k })).sort((a, b) => Math.abs(a.by) - Math.abs(b.by))[0];
}
/* A record played faster also sounds higher: one semitone is about 6%, and seven steps on the key wheel.
   Between two semitones it fits no key well, which counts as not matching. */
export function keyFit(key, other, by = 0) {
  const a = /^(\d+)([AB])$/.exec(key || ''), b = /^(\d+)([AB])$/.exec(other || ''); if (!a || !b) return null;
  const semis = 12 * Math.log2(1 + by), whole = Math.round(semis); if (Math.abs(semis - whole) > .4) return 0;
  const n = ((+b[1] - 1 + whole * 7) % 12 + 12) % 12 + 1, gap = Math.min((+a[1] - n + 12) % 12, (n - a[1] + 12) % 12);
  return a[2] === b[2] ? gap === 0 ? 1 : gap === 1 ? .8 : 0 : gap === 0 ? .8 : 0;
}

/* Compares two tracks. use says which of mood, bpm and key count. Null means it cannot be mixed or nothing speaks for it. */
export function compare(from, to, use) {
  const why = { mood: null, bpm: null, key: null }; let sum = 0, all = 0, good = false;
  const p = pitch(from.t?.bpm, to.t?.bpm), beat = p && Math.abs(p.by) <= REACH;
  const add = (k, score, weight = WEIGHT[k]) => { all += weight; sum += weight * (score ?? UNKNOWN); if (score > 0) good = true; };
  if (use.mood) {
    const a = moodsOf(from.r, from.t).filter(m => S.moods.has(m)), b = moodsOf(to.r, to.t).filter(m => S.moods.has(m)), both = a.filter(m => b.includes(m));
    if (a.length && b.length) { why.mood = both; add('mood', both.length ? .6 + .4 * both.length / new Set([...a, ...b]).size : 0); } else add('mood');
  }
  if (use.bpm) {
    if (p && !beat) return null;
    if (p) { why.bpm = p; add('bpm', 1 - .85 * Math.abs(p.by) / REACH); } else add('bpm');
  }
  if (use.key) {
    const k = keyFit(from.t?.key, to.t?.key, use.bpm && beat ? p.by : 0), heard = [from, to].some(x => x.t?.key && source(x.t, 'key') === 'mic');
    why.key = k; add('key', k, WEIGHT.key * (heard ? .5 : 1)); // a key heard by the microphone is often wrong, so it counts half
  }
  return good ? { score: sum / all, why } : null;
}

/* The gig that is on now or next. After midnight last night's crate still counts, until noon. */
export function crateNow(now = new Date()) {
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const since = day(new Date(now.getTime() - 12 * 3600e3));
  return list('crates').filter(c => c.items.length && (!c.date || c.date >= since)).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1)[0] || null;
}

/* The best track of each record, best first. crate limits it to that crate, where marked tracks come before the others. */
export function suggest(rid, tid, { use, crate = null, max = 30 }) {
  const r = S.records.get(rid); if (!r) return [];
  const from = { r, t: r.tracks.find(t => t.id === tid) || null };
  const saved = new Map(); for (const m of matches(rid)) if (!m.mine || !tid || m.mine.id === tid) saved.set(m.r.id, [...(saved.get(m.r.id) || []), m.t?.id || null]);
  const out = [], pool = crate ? crate.items.map(i => ({ r: S.records.get(i.rid), marks: i.marks })).filter(x => x.r) : list('records').map(x => ({ r: x, marks: [] }));
  for (const { r: x, marks } of pool) {
    if (x.id === rid) continue;
    const mine = saved.get(x.id); let best = null;
    for (const t of x.tracks.length ? x.tracks : [null]) {
      const pair = !!mine && (mine.includes(t?.id || null) || mine.includes(null)), c = compare(from, { r: x, t }, use); if (!c && !pair) continue;
      const marked = !!t && marks.includes(t.id), rank = (pair ? 10 : 0) + (c?.score || 0) + (marked ? .1 : 0);
      if (!best || rank > best.rank) best = { r: x, t, pair, marked, rank, score: c?.score || 0, why: c?.why || { mood: null, bpm: pitch(from.t?.bpm, t?.bpm), key: null } };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, max);
}
