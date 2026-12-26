/* Drawings that fill in while Crate listens. Each one gets the canvas, its size, how far the listening is (0 to 1),
   the loudness heard so far (one value from 0 to 1 per slot) and a clock in seconds. */
const SLOTS = 480, INK = '#f5f1e8', DIM = '#4b4a50', O = '#ff6a32', PAPER = '#1f1f22', TAU = Math.PI * 2;
const at = (L, i) => L[Math.max(0, Math.min(SLOTS - 1, i | 0))];
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };

/* An acid house smiley that fills up like a glass; the surface moves with the sound. */
function smiley(g, s, f, L, t) {
  const c = s / 2, R = s * .45, now = at(L, f * SLOTS), y = c + R - 2 * R * f, Y = '#ffd23f';
  const face = dark => { g.fillStyle = g.strokeStyle = dark; for (const x of [-.32, .32]) { g.beginPath(); g.ellipse(c + x * R, c - .3 * R, R * .1, R * .23, 0, 0, TAU); g.fill(); }
    g.lineWidth = R * .085; g.lineCap = 'round'; g.beginPath(); g.arc(c, c + .02 * R, R * .62, .13 * Math.PI, .87 * Math.PI); g.stroke();
    for (const k of [-1, 1]) { const a = k > 0 ? .13 * Math.PI : .87 * Math.PI, x = c + Math.cos(a) * R * .62, z = c + .02 * R + Math.sin(a) * R * .62; g.beginPath(); g.moveTo(x + k * R * .09, z + R * .055); g.lineTo(x - k * R * .09, z - R * .055); g.stroke(); } };
  g.fillStyle = '#29282d'; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill(); face('#5d5b63');
  g.save(); g.beginPath(); g.moveTo(0, s); for (let x = 0; x <= s; x += 2) g.lineTo(x, y + (f < 1 ? Math.sin(x / s * 9 + t * 3) * s * (.006 + now * .022) : -s)); g.lineTo(s, s); g.closePath(); g.clip();
  g.fillStyle = Y; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill(); face('#17171a'); g.restore();
  g.strokeStyle = Y; g.lineWidth = s * .014; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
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
  const c = document.createElement('canvas'), g = c.getContext('2d'), t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let L = new Float32Array(SLOTS), f = 0, loud = .001, s = 0; el.replaceChildren(c);
  const paint = () => {
    if (!c.isConnected) return; requestAnimationFrame(paint);
    const d = Math.min(3, devicePixelRatio || 1), n = Math.floor(Math.min(el.clientWidth, el.clientHeight)); if (n < 1) return; if (n !== s) { s = n; c.width = c.height = Math.round(n * d); c.style.width = c.style.height = n + 'px'; }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, s, s); DRAWINGS.find(x => x[0] === kind)[2](g, s, f, L, calm ? 0 : (performance.now() - t0) / 1000);
  };
  paint();
  return {
    heard(p, part) { f = Math.min(1, part); loud = Math.max(loud * .995, p); const k = Math.min(SLOTS - 1, f * SLOTS | 0); L[k] = Math.max(L[k], Math.min(1, (p / loud) ** 1.5)); },
    again() { L = new Float32Array(SLOTS); f = 0; }, show(k) { kind = k; }
  };
}
