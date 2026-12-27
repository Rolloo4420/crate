/* Drawings that fill in while Crate listens. Each one gets the canvas, its size, how far the listening is (0 to 1),
   the loudness heard so far (one value from 0 to 1 per slot) and a clock in seconds. */
const SLOTS = 480, INK = '#f5f1e8', DIM = '#4b4a50', O = '#ff6a32', PAPER = '#1f1f22', TAU = Math.PI * 2;
const at = (L, i) => L[Math.max(0, Math.min(SLOTS - 1, i | 0))];
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };

/* An angry acid smiley that is not there at first: small squares rain down and stack up, and the face shows where they landed. */
const FALL = 1.4 / 60, SIDE = 34, noise = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const SQUARES = []; // lowest rows first, a little out of order; at = the moment a square lands, from 0 to 1
for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const u = (x + .5) / SIDE * 2 - 1, v = (y + .5) / SIDE * 2 - 1; if (u * u + v * v < 1.08) SQUARES.push({ x, y, k: SIDE - 1 - y + noise(x * 31 + y * 7) * 4 + Math.abs(u) * 1.8 }); }
SQUARES.sort((a, b) => a.k - b.k).forEach((q, i) => { q.at = FALL + (1 - FALL) * (i + 1) / SQUARES.length; });
let under; // the finished face, of which only the filled part is copied
function angry(o, c, R) {
  o.fillStyle = '#3a393f'; o.beginPath(); o.arc(c, c, R, 0, TAU); o.fill(); o.fillStyle = o.strokeStyle = O; o.lineCap = 'round';
  for (const k of [-1, 1]) {
    o.beginPath(); o.ellipse(c + k * R * .25, c - .215 * R, R * .1, R * .205, 0, 0, TAU); o.fill(); // eye, brow, and the end of the grin
    o.lineWidth = R * .062; o.beginPath(); o.moveTo(c + k * R * .14, c - R * .375); o.lineTo(c + k * R * .45, c - R * .49); o.stroke();
    const x = c + k * Math.cos(.285) * R * .625, y = c + Math.sin(.285) * R * .625; o.lineWidth = R * .075; o.beginPath(); o.moveTo(x - k * R * .085, y - R * .045); o.lineTo(x + k * R * .085, y + R * .02); o.stroke();
  }
  o.lineWidth = R * .088; o.beginPath(); o.arc(c, c, R * .625, .285, Math.PI - .285); o.stroke();
}
function smiley(g, s, f, L, t) {
  const c = s / 2, R = s * .45, p = 2 * R / SIDE, x0 = c - R, d = g.getTransform().a, n = Math.round(s * d); f = Math.min(1, f / .96); /* whole for a moment before the result comes */
  under ||= document.createElement('canvas'); if (under.width !== n) under.width = under.height = n;
  const o = under.getContext('2d'); o.setTransform(d, 0, 0, d, 0, 0); o.clearRect(0, 0, s, s); angry(o, c, R);
  g.fillStyle = '#29282d'; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
  if (f > 0) { o.globalCompositeOperation = 'destination-in'; o.beginPath(); o.rect(-2, -2, 1, 1); if (f >= 1) o.rect(0, 0, s, s); else for (const q of SQUARES) { if (q.at > f) break; o.rect(x0 + q.x * p - .3, x0 + q.y * p - .3, p + .6, p + .6); } o.fill(); o.globalCompositeOperation = 'source-over'; g.drawImage(under, 0, 0, s, s); }
  if (t && f < 1) { // still in the air
    g.save(); g.beginPath(); g.arc(c, c, R, 0, TAU); g.clip(); g.fillStyle = O;
    for (const q of SQUARES) { const z = (f - q.at + FALL) / FALL; if (z >= 1) continue; if (z <= 0) break; const x = x0 + q.x * p, y = -p + (x0 + q.y * p + p) * z * z, tail = p * 2.2 * z; g.globalAlpha = .95; g.fillRect(x + p * .1, y + p * .1, p * .8, p * .8); g.globalAlpha = .28; g.fillRect(x + p * .3, y - tail, p * .4, tail); }
    g.restore();
  }
  g.strokeStyle = f < 1 ? DIM : O; g.lineWidth = s * .013; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
}

/* Mountains of sound: every few seconds of the track become one ridge, one in front of the other. */
function ridges(g, s, f, L, t) {
  const n = 15, x0 = s * .08, w = s * .84, top = s * .24, gap = s * .05, m = 64; g.lineJoin = 'round'; g.lineWidth = s * .0085;
  for (let k = 0; k < n; k++) {
    const y = top + k * gap, done = Math.max(0, Math.min(1, f * n - k)), h = i => { const u = i / m, hill = Math.exp(-(((u - .5) / .19) ** 2)), l = at(L, (k + u) / n * SLOTS); return hill * l * s * .215 + l * s * .008; };
    g.strokeStyle = DIM; g.beginPath(); g.moveTo(x0 + w * done, y); g.lineTo(x0 + w, y); g.globalAlpha = .7; g.stroke(); g.globalAlpha = 1; if (!done) continue;
    const e = done * m; g.beginPath(); g.moveTo(x0, y); for (let i = 0; i <= e; i++) g.lineTo(x0 + w * i / m, y - h(i)); if (e < m) g.lineTo(x0 + w * done, y - h(e));
    g.save(); g.lineTo(x0 + w * done, y); g.closePath(); g.fillStyle = PAPER; g.fill(); g.restore();
    g.beginPath(); for (let i = 0; i <= e; i++) g.lineTo(x0 + w * i / m, y - h(i)); if (e < m) g.lineTo(x0 + w * done, y - h(e)); g.strokeStyle = done < 1 ? O : INK; g.stroke();
  }
}

/* A drum machine: sixty steps, one for each second, in the four colours of the old boxes. */
function steps(g, s, f, L, t) {
  const cols = 10, rows = 6, p = s * .097, w = p * .78, h = s * .128, x0 = (s - cols * p + p - w) / 2, y0 = s * .06, C = ['#e5484d', O, '#ffd23f', INK], n = f * 60;
  for (let i = 0; i < 60; i++) {
    const x = x0 + (i % cols) * p, y = y0 + Math.floor(i / cols) * (h + s * .022), on = Math.max(0, Math.min(1, n - i)), c = C[Math.floor(i / 15)];
    g.fillStyle = '#2f2e33'; box(g, x, y, w, h, w * .18); if (!on) continue;
    g.save(); g.beginPath(); g.rect(x, y + h * (1 - on), w, h * on); g.clip(); g.fillStyle = c; box(g, x, y, w, h, w * .18); g.restore();
    if (on === 1) { const l = at(L, (i + .5) / 60 * SLOTS); g.fillStyle = '#17171a'; g.globalAlpha = .75; box(g, x + w * .3, y + h * (.82 - .6 * l), w * .4, h * (.06 + .6 * l), w * .08); g.globalAlpha = 1; }
  }
}

export const DRAWINGS = [['hills', 'Sound mountains', ridges], ['smile', 'Smiley', smiley], ['pads', 'Drum machine', steps]];
export const drawing = k => DRAWINGS.some(d => d[0] === k) ? k : 'hills';

/* Keeps one drawing moving in el. heard() takes the loudness and how far the listening is; the drawing can be swapped at any moment. */
export function stage(el, kind) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let L = new Float32Array(SLOTS), f = 0, seen = 0, loud = .001, s = 0; el.replaceChildren(c);
  const paint = () => {
    if (!c.isConnected) return; requestAnimationFrame(paint);
    const d = Math.min(3, devicePixelRatio || 1), n = Math.floor(Math.min(el.clientWidth, el.clientHeight)); if (n < 1) return; if (n !== s) { s = n; c.width = c.height = Math.round(n * d); c.style.width = c.style.height = n + 'px'; }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, s, s); seen += (f - seen) * .1; /* the sound comes in steps, the rain must not */ DRAWINGS.find(x => x[0] === kind)[2](g, s, kind === 'smile' ? seen : f, L, calm ? 0 : (performance.now() - t0) / 1000);
  };
  paint();
  return {
    heard(p, part) { f = Math.min(1, part); loud = Math.max(loud * .995, p); const k = Math.min(SLOTS - 1, f * SLOTS | 0); L[k] = Math.max(L[k], Math.min(1, (p / loud) ** 1.5)); },
    again() { L = new Float32Array(SLOTS); f = seen = 0; }, show(k) { kind = k; }
  };
}
