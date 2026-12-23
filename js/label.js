/* From a photo of the label in the middle of a record to the record itself. */
import { find } from './lookup.js';
import { norm } from './store.js';

let worker = null, n = 0; const waiting = new Map();
const ask = (img, side) => new Promise((ok, no) => {
  if (!worker) {
    worker = new Worker(new URL('./reader-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w && (e.data.error ? w.no(new Error(e.data.error)) : w.ok(e.data.lines)); };
    worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('reader')); waiting.clear(); worker.terminate(); worker = null; };
  }
  const id = ++n; waiting.set(id, { ok, no }); worker.postMessage({ id, img, side }, img ? [img] : []);
});
export const canRead = () => typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
/* Downloads the reader the first time, about 17 MB, and starts it. */
export const warm = () => ask(null);
export const readLabel = img => ask(img, 960);

const bare = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
const NOT = /r\.?\s?p\.?\s?m|bpm|stereo|mono|www|\.com|@|\bbox\b|\btel\b|\bfax\b|\bside\b|\bseite\b|\btime\b|\bvol\b|\bpart\b|\bmade\b|\d:\d\d|\d'\d\d/i;
/* What on the label looks like a catalogue number, best first. Side letters are often printed on the end, as in UR-049-A, so each is also tried without. */
export function numbers(lines) {
  const out = new Map(), put = (s, p) => { s = s.replace(/\s+/g, ' ').replace(/^[\s.\-_/:]+|[\s.\-_/:]+$/g, ''); const k = bare(s); if (k.length > 2 && !(out.get(k)?.p >= p)) out.set(k, { s, p }); };
  for (const l of lines) for (const part of l.text.split(/[|,;()[\]{}©®℗]|\s{2,}/)) {
    const s = part.replace(/^\s*(cat(alogue|alog)?\.?\s*)?(no|nr|number)?[.:#\s]*(?=[\p{L}\d])/iu, m => /[a-z]/i.test(m) && !/no|nr|cat/i.test(m) ? m : '').trim(); if (NOT.test(s)) continue;
    const m = /^(\p{L}[\p{L}&.]{0,11}(?:[\s\-_.\/]\p{L}{1,8}){0,2})?[\s\-_.\/#]{0,3}(\d{1,7})((?:[\s\-_.\/]?(?:\d{1,3}|\p{L}{1,3}\d?)){0,2})$/u.exec(s); if (!m) continue;
    const [, letters = '', digits, tail] = m; if (/^(19[5-9]\d|20[0-4]\d)$/.test(digits) && !tail && letters.length < 2) continue; if (!letters && digits.length < 3) continue;
    let p = l.score + (letters ? 2 : 0) + (digits.length > 1 ? 1 : -1) + (/^[^a-z]+$/.test(letters) && letters ? 1 : 0) - (s.length > 14 ? 1 : 0) - (letters.length > 9 ? 1 : 0);
    if (/^[AB]$/i.test(letters)) p -= 2;
    const cut = s.replace(/[\s\-_.\/]?(?:[A-D]{1,2}|[A-D]\d)$/i, ''), forms = cut !== s && /\d[A-D]?$/i.test(cut) ? [[s, p], [cut, p + .3]] : [[s, p]];
    /* a zero next to a letter is often read as an O */
    for (const [t, q] of forms) { put(t, q); const z = t.replace(/[O\d]+(?=[A-D]?$)/, x => /\d/.test(x) ? x.replace(/O/g, '0') : x); if (z !== t) put(z, q + .1); }
  }
  return [...out.values()].sort((a, b) => b.p - a.p).map(x => x.s).slice(0, 6);
}
/* The biggest words are mostly the artist, the title and the label's own name. */
export const bigWords = lines => [...lines].filter(l => /\p{L}{3}/u.test(l.text) && !NOT.test(l.text) && l.text.length < 40).sort((a, b) => b.h - a.h).slice(0, 3).map(l => l.text);

const near = (a, b) => { if (a === b) return true; if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, bad = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; } else { if (++bad > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } } return bad + (a.length - i) + (b.length - j) <= 1; };
/* How much of a record's artist and title is really printed on this label, from 0 to 1. */
export function agrees(hit, lines) {
  const seen = lines.flatMap(l => norm(l.text).split(/[^\p{L}\p{N}]+/u)), all = lines.map(l => bare(l.text)).join(' ');
  const w = [...new Set(norm(hit.name).split(/[^\p{L}\p{N}]+/u))].filter(x => x.length > 2 && !/^(the|and|feat|various|artists|untitled|vol|remixes|remix)$/.test(x));
  return w.length ? w.filter(x => seen.some(s => near(x, s)) || x.length > 3 && all.includes(x)).length / w.length : 0;
}
/* Tries the numbers one by one until a record's own name is on the label too. */
export async function identify(lines) {
  const tries = numbers(lines).slice(0, 4), big = bigWords(lines), got = new Map(); let failed = null;
  if (big.length) tries.push(big.slice(0, 2).join(' '));
  for (const q of tries) {
    let hits = []; try { hits = await find(q); } catch (e) { failed = e; if (e.code === 'token') break; continue; }
    for (const h of hits) { const k = h.src + h.id, fit = agrees(h, lines), same = String(h.cat || '').split(',').some(c => bare(c) && bare(c) === bare(q)); if (!got.has(k)) got.set(k, { ...h, q, fit, same, sure: same && fit >= .5 || fit >= .8 }); }
    if ([...got.values()].some(h => h.same && h.fit >= .5)) break;
  }
  const hits = [...got.values()].filter(h => h.same || h.fit >= .3).sort((a, b) => (b.same + b.fit * 2) - (a.same + a.fit * 2) || !!b.vinyl - !!a.vinyl).slice(0, 20);
  if (!hits.length && failed) throw failed;
  return hits;
}
