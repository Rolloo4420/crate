/* From a photo of the label in the middle of a record to the record itself. */
import { find, suggest, near } from './lookup.js';
import { norm } from './store.js';

let worker = null, n = 0; const waiting = new Map();
const ask = (img, side) => new Promise((ok, no) => {
  if (!worker) {
    worker = new Worker(new URL('./reader-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w && (e.data.error ? w.no(Object.assign(new Error(e.data.error), { name: 'ReaderError' })) : w.ok(e.data.lines)); };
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
/* Printed on most labels, so it says nothing about which record this is. */
const COMMON = /^(the|and|all|for|with|from|records?|recordings?|music|made|side|rights?|reserved|copyright|unauthori[sz]ed|copying|public|performance|broadcasting|hiring|lending|producer|works?|manufacturer|owner|recorded|produced|produ[ck]tion|written|composed|published|publishing|publisher|distributed|distribution|mastered|mixed|by|ltd|limited|gema|bmi|ascap|mcps|sabam|stemra|biem|sacem|stereo|mono|rpm|vinyl|original|germany|britain|sold|subject|resale|price|conditions?|lists?|manufactured|trade ?mark|registered|regd|england|france|holland|italy|usa|time)$/;
/* The words that can tell records apart, the biggest print first: mostly the artist, the title, the tracks and the label's own name. */
export const bigWords = lines => { const seen = new Set(); return lines.filter(l => l.text.length < 48 && l.score > .5).flatMap(l => {
  const t = l.text.replace(/^\s*(?:[A-D]\d\s*[.:)\-]?|[A-D\d]\s*[.:)\-])\s*(?=\p{L})/iu, '').replace(/\(?\d{1,2}[:.'’]\d\d\)?|\b\d\d\s?[⅓½]?\s?r\.?p\.?m\b\.?/gi, ' ').replace(/(\p{Ll}{2})(\p{Lu}\p{Ll}{2})/gu, '$1 $2'), w = t.split(/\s+/).filter(x => /\p{L}{2}/u.test(x) && !COMMON.test(bare(x)));
  return w.some(x => bare(x).length > 2) && !/www|\.com|@|\btel\b|\bfax\b/i.test(t) ? [{ text: w.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, ''), h: l.h }] : [];
}).sort((a, b) => b.h - a.h).filter(x => { const k = bare(x.text); return k.length > 2 && !seen.has(k) && seen.add(k); }).slice(0, 8).map(x => x.text); };

/* How much of a record's artist and title is really printed on this label, from 0 to 1. */
export function agrees(hit, lines) {
  const seen = lines.flatMap(l => norm(l.text).split(/[^\p{L}\p{N}]+/u)), all = lines.map(l => bare(l.text)).join(' ');
  const w = [...new Set(norm(hit.name).split(/[^\p{L}\p{N}]+/u))].filter(x => x.length > 2 && !/^(the|and|feat|various|artists|untitled|vol|remixes|remix)$/.test(x));
  return w.length ? w.filter(x => seen.some(s => near(x, s)) || x.length > 3 && all.includes(x)).length / w.length : 0;
}
/* One letter of a number is easily misread: UR-O49 or UR-04 for UR-049. */
const almost = (a, b) => { a = bare(a); b = bare(b); return a.length > 4 && near(a, b); };
/* Uses everything that was read: the numbers, and the words alone and together. The records that share most with the label come first. */
export async function identify(lines) {
  const nums = numbers(lines).slice(0, 2), big = bigWords(lines), got = new Map(); let failed = null, ok = false;
  const add = hits => { for (const h of hits) { const k = h.src + h.id; if (got.has(k)) continue; const cats = String(h.cat || '').split(',').filter(c => bare(c)), same = nums.some(n => cats.some(c => bare(c) === bare(n))), close = !same && nums.some(n => cats.some(c => almost(c, n))), fit = agrees(h, lines), mark = h.label && bare(h.label).length > 2 && agrees({ name: h.label }, lines) >= .5; got.set(k, { ...h, same, fit, mark, points: fit * 3 + (same ? 2 : close ? 1.2 : 0) + (mark ? .8 : 0) }); } };
  const tryAll = async (qs, how) => { const r = await Promise.allSettled(qs.map(how)); for (const x of r) if (x.status === 'fulfilled') { ok = true; add(x.value); } else failed = x.reason; };
  const quick = q => suggest(q, true), good = () => [...got.values()].some(h => h.fit >= .6 && (h.same || h.mark));
  await tryAll(nums, find); if (failed?.code === 'token') throw failed;
  if (!good() && big.length) await tryAll([...new Set([big.slice(0, 2).join(' '), big[0], big[1], [big[0], big[2]].filter(Boolean).join(' ')].filter(Boolean))], quick);
  if (!good() && big.length > 2) await tryAll(big.slice(2, 5), quick);
  if (![...got.values()].some(h => h.points >= 1.5 || h.same)) await tryAll(big.slice(0, 2), suggest); // the slow way: one word of each may be misread
  const hits = [...got.values()].filter(h => h.points >= 1.5 || h.same).sort((a, b) => b.points - a.points || !!b.vinyl - !!a.vinyl).slice(0, 12);
  if (hits[0] && hits[0].fit >= .5 && hits[0].points >= 2.5 && !(hits[1]?.points === hits[0].points && bare(hits[1].name) !== bare(hits[0].name))) hits[0].best = true;
  if (!hits.length && failed && !ok) throw failed;
  return hits;
}
