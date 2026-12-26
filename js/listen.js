/* Works out BPM and key from sound, on the phone. Takes one channel of samples; nothing is stored or sent. */
import { ROOM, SPEAKER } from './keys.js';

function fftSize(n) {
  const rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const re = new Float32Array(n), im = new Float32Array(n), win = Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));
  return (x, at, mag) => {
    for (let i = 0; i < n; i++) { re[rev[i]] = (x[at + i] || 0) * win[i]; im[i] = 0; }
    for (let s = 2; s <= n; s *= 2) { const h = s / 2, st = n / s; for (let i = 0; i < n; i += s) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, c = cos[j * st], d = -sin[j * st], tr = re[b] * c - im[b] * d, ti = re[b] * d + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  };
}

/* Down to about 11 or 12 kHz: enough for both jobs, and four times less work. */
export function shrink(x, rate) {
  const k = Math.max(1, Math.round(rate / 11500)); if (k === 1) return { x, rate };
  const L = 16 * k, f = Float32Array.from({ length: 2 * L + 1 }, (_, i) => { const t = (i - L) / k * .9; return (t ? Math.sin(Math.PI * t) / (Math.PI * t) : 1) * (.5 + .5 * Math.cos(Math.PI * (i - L) / (L + 1))); }), sum = f.reduce((a, b) => a + b);
  const out = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < out.length; i++) { let s = 0; const c = i * k; for (let j = -L; j <= L; j++) { const v = x[c + j]; if (v) s += v * f[j + L]; } out[i] = s / sum; }
  return { x: out, rate: rate / k };
}

/* How strongly something starts at each moment: drums, bass notes, hats. */
function onsets(x, rate) {
  const N = 1024, hop = 128, fft = fftSize(N), mag = new Float32Array(N / 2), fr = rate / hop, n = Math.floor((x.length - N) / hop), hz = rate / N;
  const edge = [30, 180, 1200, 5000].map(f => Math.min(N / 2 - 1, Math.max(1, Math.round(f / hz)))), old = new Float32Array(N / 2), bands = [0, 1, 2].map(() => new Float32Array(n));
  let peak = 0; for (let i = 0; i < n; i += 8) { fft(x, i * hop, mag); for (const m of mag) if (m > peak) peak = m; }
  const g = 1000 / (peak || 1);
  for (let i = 0; i < n; i++) { fft(x, i * hop, mag); for (let b = 0; b < 3; b++) { let s = 0; for (let k = edge[b]; k < edge[b + 1]; k++) { const v = Math.log1p(g * mag[k]), d = v - old[k]; if (d > 0 && i) s += d; old[k] = v; } bands[b][i] = s; } }
  const out = new Float32Array(n), w = Math.round(fr * .4);
  for (const b of bands) {
    const d = new Float32Array(n); let run = 0, c = 0, e = 0;
    for (let i = -w; i < n; i++) { if (i + w < n) { run += b[i + w]; c++; } if (i - w - 1 >= 0) { run -= b[i - w - 1]; c--; } if (i >= 0) { d[i] = Math.max(0, b[i] - run / c); e += d[i] * d[i]; } }
    e = Math.sqrt(e / n) || 1; for (let i = 0; i < n; i++) out[i] += Math.min(6, d[i] / e);
  }
  const m = out.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) out[i] -= m;
  return { env: out, fr };
}

export function tempo(x, rate) {
  const { env, fr } = onsets(x, rate), n = env.length, top = Math.min(n - 2, Math.ceil(fr * 60 / 70 * 4) + 2), ac = new Float32Array(top + 2);
  for (let l = 0; l <= top + 1; l++) { let s = 0; for (let i = l; i < n; i++) s += env[i] * env[i - l]; ac[l] = s / (n - l); }
  if (!(ac[0] > 0)) return null;
  const at = l => { const i = Math.floor(l), f = l - i; return i > top ? 0 : (ac[i] * (1 - f) + ac[i + 1] * f) / ac[0]; }, near = l => Math.max(at(l - .5), at(l), at(l + .5));
  let best = null; const all = [];
  for (let b = 70; b <= 180; b += .5) { const l = fr * 60 / b, s = (near(l) + near(2 * l) + .6 * near(3 * l) + near(4 * l)) / 3.6 * Math.exp(-.5 * (Math.log2(b / 126) / .75) ** 2); all.push(s); if (!best || s > best.s) best = { b, s }; }
  /* fine tuning over the whole recording: a small error adds up over many beats */
  const power = b => { let p = 0; for (const h of [1, 2, 4]) { const w = 2 * Math.PI * b / 60 / fr * h; let c = 0, s = 0; for (let i = 0; i < n; i++) { c += env[i] * Math.cos(w * i); s += env[i] * Math.sin(w * i); } p += Math.hypot(c, s) / n; } return p; };
  let fine = [best.b, -1]; for (const [r, st] of [[1.5, .15], [.15, .02]]) { const mid = fine[0]; for (let b = mid - r; b <= mid + r + 1e-9; b += st) { const p = power(b); if (p > fine[1]) fine = [b, p]; } }
  return { bpm: Math.round(fine[0] * 10) / 10, sure: best.s };
}

const MINOR = { 1: 'C♯', 6: 'F♯', 8: 'G♯' }; // how these three are usually written
export const NOTES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const wheel = (note, minor) => { const maj = minor ? (note + 3) % 12 : note; return (maj * 7 + 7) % 12 + 1 + (minor ? 'A' : 'B'); };
const NAMES = Object.fromEntries(NOTES.flatMap((n, i) => [[wheel(i, false), n + ' major'], [wheel(i, true), (MINOR[i] || n) + ' minor']]));
export const keyName = k => NAMES[k] || '';
/* The key: which notes sound in five pitch ranges, compared with what is typical for each of the 24 keys (js/keys.js). */
const EDGE = [50, 180, 400, 900, 2000, 4000], RANGES = 5, WAYS = 3;
export function musicalKey(x, rate, model = ROOM) {
  const N = 8192, hop = 4096, fft = fftSize(N), mag = new Float32Array(N / 2), n = Math.floor((x.length - N) / hop) + 1, hz = rate / N; if (n < 2) return null;
  const fine = new Float64Array(RANGES * WAYS * 120), all = new Float64Array(120); // ten steps to a semitone
  for (let i = 0; i < n; i++) {
    fft(x, i * hop, mag); const f = new Float64Array(RANGES * WAYS * 120), sum = [0, 0, 50];
    for (let b = 0; b < RANGES; b++) {
      const lo = Math.ceil(EDGE[b] / hz), hi = Math.min(N / 2 - 2, Math.floor(EDGE[b + 1] / hz)); let mean = 0; for (let k = lo; k < hi; k++) mean += mag[k]; mean /= hi - lo; if (!(mean > 0)) continue;
      for (let k = lo; k < hi; k++) {
        const m = mag[k]; if (m < mean || m <= mag[k - 1] || m < mag[k + 1]) continue; // only tones, not noise
        const a = Math.log(mag[k - 1] + 1e-9), c = Math.log(mag[k + 1] + 1e-9), q = Math.log(m + 1e-9), F = (k + .5 * (a - c) / (a - 2 * q + c || -1)) * hz, p = Math.round((12 * Math.log2(F / 261.6256) + 120) * 10) % 120;
        [m, Math.sqrt(m), Math.log(m / mean)].forEach((v, w) => { f[(b * WAYS + w) * 120 + p] += v; if (w < 2) sum[w] += v; });
      }
    }
    for (let q = 0; q < RANGES * WAYS; q++) for (let j = 0; j < 120; j++) { const v = f[q * 120 + j] / (sum[q % WAYS] || 1); fine[q * 120 + j] += v; if (q % WAYS === 1) all[j] += v; }
  }
  /* records rarely spin at exactly concert pitch, so find where the notes really sit */
  let off = 0, top = -1; for (let o = -5; o < 5; o++) { let s = 0; for (let j = 0; j < 12; j++) for (let d = -1; d <= 1; d++) s += all[(j * 10 + o + d + 120) % 120] * (d ? .6 : 1); if (s > top) { top = s; off = o; } }
  if (!(top > 0)) return null;
  const score = new Float64Array(24).map((_, k) => model.b[+(k > 11)]);
  for (let q = 0; q < RANGES * WAYS; q++) {
    const ch = Array.from({ length: 12 }, (_, j) => { let s = 0; for (let d = -4; d <= 5; d++) s += fine[q * 120 + (j * 10 + off + d + 120) % 120] * (Math.abs(d) > 2 ? .4 : 1); return s / n; });
    const m = ch.reduce((a, b) => a + b) / 12, sd = Math.sqrt(ch.reduce((a, b) => a + (b - m) ** 2, 0) / 12) + 1e-3;
    for (let k = 0; k < 24; k++) for (let j = 0; j < 12; j++) score[k] += model.w[+(k > 11)][q * 12 + j] * (ch[(j + k) % 12] - m) / sd;
  }
  const best = Math.max(...score), e = [...score].map(s => Math.exp(s - best)), t = e.reduce((a, b) => a + b), o = e.map((v, k) => ({ key: wheel(k % 12, k > 11), p: v / t })).sort((a, b) => b.p - a.p);
  return { key: o[0].key, key2: o[1].key, sure: o[0].p }; // sure: how likely it is right, from 0 to 1
}

/* speaker: the sound comes from the small speaker of this phone, not from a turntable's speakers */
export function analyse(raw, rate, speaker) {
  let e = 0; for (let i = 0; i < raw.length; i += 7) e += raw[i] * raw[i]; const level = Math.sqrt(e / (raw.length / 7)); if (level < 5e-4) return { quiet: true };
  const s = shrink(raw, rate), t = tempo(s.x, s.rate), k = musicalKey(s.x, s.rate, speaker ? SPEAKER : ROOM); return { bpm: t?.bpm || null, bpmSure: t?.sure || 0, key: k?.sure >= .2 ? k.key : '', key2: k?.sure >= .2 ? k.key2 : '', keySure: k?.sure || 0 };
}
