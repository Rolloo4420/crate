/* Reads the text in a photo, on the phone. Three small PaddleOCR models: where the text is, whether it is upside down, and what it says. */
import * as ort from '../vendor/read/ort.wasm.min.mjs';

const at = f => new URL('../vendor/read/' + f, import.meta.url).href;
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { wasm: at('ort-wasm-simd-threaded.wasm'), mjs: at('ort-wasm-simd-threaded.mjs') };
let ready = null;
const load = () => ready ||= (async () => {
  const net = f => ort.InferenceSession.create(at(f), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const chars = await (await fetch(at('chars.json'))).json();
  return { find: await net('find.onnx'), turn: await net('turn.onnx'), read: await net('read.onnx'), chars: ['', ...chars, ' '] };
})().catch(e => { ready = null; throw e; });

const canvas = (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };
/* The models were trained on blue, green, red. */
function tensor(g, w, h, mean, std, full = w) {
  const p = g.getImageData(0, 0, w, h).data, a = new Float32Array(3 * full * h), n = full * h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) a[c * n + y * full + x] = (p[(y * w + x) * 4 + 2 - c] / 255 - mean[c]) / std[c];
  return new ort.Tensor('float32', a, [1, 3, h, full]);
}
const run = async (s, t) => (await s.run({ [s.inputNames[0]]: t }))[s.outputNames[0]];
const HALF = [.5, .5, .5];

/* The smallest turned rectangle around a set of points. */
function around(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = ps => { const h = []; for (const p of ps) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(pts), ...half([...pts].reverse())]; let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of hull) { const u = p[0] * ux + p[1] * uy, v = p[1] * ux - p[0] * uy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0); if (!best || area < best.area) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { area, cx: u * ux - v * uy, cy: u * uy + v * ux, w: u1 - u0, h: v1 - v0, a: Math.atan2(uy, ux) }; }
  }
  return best;
}
async function boxes(m, img, side) {
  const k = Math.min(1.6, side / Math.max(img.width, img.height)), w = Math.max(32, Math.round(img.width * k / 32) * 32), h = Math.max(32, Math.round(img.height * k / 32) * 32), [, g] = canvas(w, h);
  g.drawImage(img, 0, 0, w, h); const p = (await run(m.find, tensor(g, w, h, [.485, .456, .406], [.229, .224, .225]))).data, seen = new Uint8Array(w * h), out = [], sx = img.width / w, sy = img.height / h;
  for (let s = 0; s < p.length; s++) {
    if (seen[s] || p[s] <= .3) continue; const st = [s], edge = []; let sum = 0, n = 0; seen[s] = 1;
    while (st.length) {
      const i = st.pop(), x = i % w, y = i / w | 0; sum += p[i]; n++; let rim = false;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy, j = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || p[j] <= .3) { rim = true; continue; } if (!seen[j]) { seen[j] = 1; st.push(j); } }
      if (rim) edge.push([x, y]);
    }
    if (n < 12 || sum / n < .5) continue; const b = around(edge); b.w++; b.h++;
    const grow = b.w * b.h * 1.6 / (2 * (b.w + b.h)); b.w += 2 * grow; b.h += 2 * grow;
    if (Math.min(b.w, b.h) < 4) continue; if (b.h > b.w) { [b.w, b.h] = [b.h, b.w]; b.a += Math.PI / 2; } while (b.a > Math.PI / 2) b.a -= Math.PI; while (b.a <= -Math.PI / 2) b.a += Math.PI;
    out.push({ cx: b.cx * sx, cy: b.cy * sy, w: b.w * sx, h: b.h * sy, a: b.a });
  }
  return out;
}
/* One line of text, straightened, 48 pixels high. */
function strip(img, b, flip) {
  const w = Math.max(16, Math.min(1200, Math.round(48 * b.w / b.h))), [c, g] = canvas(w, 48), k = 48 / b.h; g.translate(w / 2, 24); g.rotate(flip ? Math.PI : 0); g.scale(k, k); g.rotate(-b.a); g.translate(-b.cx, -b.cy); g.drawImage(img, 0, 0); return [c, g, w];
}
async function words(m, g, w) {
  const full = Math.max(320, w), o = await run(m.read, tensor(g, w, 48, HALF, HALF, full)), [, T, C] = o.dims, d = o.data; let s = '', last = 0, sum = 0, n = 0;
  for (let t = 0; t < T; t++) { let b = 0, v = -1; for (let c = 0; c < C; c++) { const x = d[t * C + c]; if (x > v) { v = x; b = c; } } if (b && b !== last) { s += m.chars[b] || ''; sum += v; n++; } last = b; }
  return { text: s.trim(), score: n ? sum / n : 0 };
}
async function read(img, side) {
  const m = await load(), out = [];
  for (const b of (await boxes(m, img, side)).sort((x, y) => y.h * y.w - x.h * x.w).slice(0, 45)) {
    let [c, g, w] = strip(img, b); const [tc, tg] = canvas(192, 48), tw = Math.min(192, w); tg.fillRect(0, 0, 192, 48); tg.drawImage(c, 0, 0, tw, 48);
    const t = (await run(m.turn, tensor(tg, 192, 48, HALF, HALF))).data; if (t[1] > .9) [c, g, w] = strip(img, b, true);
    const r = await words(m, g, w); if (r.text && r.score > .5) out.push({ ...r, x: b.cx / img.width, y: b.cy / img.height, h: b.h / img.height });
  }
  return out;
}
onmessage = async e => {
  const { id, img, side } = e.data;
  try { if (!img) { await load(); postMessage({ id, lines: [] }); return; } postMessage({ id, lines: await read(img, side || 960) }); } catch (x) { postMessage({ id, error: String(x?.message || x) }); } finally { img?.close?.(); }
};
