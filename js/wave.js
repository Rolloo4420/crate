/* The moving waveform while Crate listens. A bar gets its height once and keeps it while it glides to the left, so nothing blinks. */
const STEP = 120; // milliseconds per bar
export function wave(el, PITCH = 8, BAR = 4) { // pixels from bar to bar, bar width
  const c = document.createElement('canvas'), g = c.getContext('2d'), ink = getComputedStyle(el).color, t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const now = () => (performance.now() - t0) / STEP, bars = []; let loud = .001, w = 0, h = 0; el.replaceChildren(c);
  const draw = () => {
    if (!c.isConnected) return; requestAnimationFrame(draw);
    const d = Math.min(3, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight; if (W !== w || H !== h) { w = W; h = H; c.width = W * d; c.height = H * d; }
    /* one step behind the sound: a bar only shows once its height is final */
    const t = calm ? Math.floor(now()) : now(), last = Math.floor(t) - 1; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = ink; g.beginPath();
    for (let k = last; k > last - w / PITCH - 2; k--) { const x = w - (t - 1 - k) * PITCH, y = Math.max(BAR, (bars[k] || 0) * h); if (g.roundRect) g.roundRect(x, (h - y) / 2, BAR, y, BAR / 2); else g.rect(x, (h - y) / 2, BAR, y); }
    g.fill();
  };
  draw();
  return p => { const k = Math.floor(now()); loud = Math.max(loud * .995, p); bars[k] = Math.max(bars[k] || 0, Math.min(1, (p / loud) ** 1.5)); };
}
