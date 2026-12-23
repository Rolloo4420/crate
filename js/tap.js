/* Works out the BPM from taps. Give it the time of each tap in milliseconds. */
export function tapper() {
  let ts = [];
  const mid = xs => { const s = [...xs].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
  return {
    clear() { ts = []; },
    tap(t) {
      const last = ts.at(-1); if (last !== undefined && t - last < 120) return this.read(); // one finger bouncing
      const gaps = ts.slice(1).map((x, i) => x - ts[i]);
      /* a long pause means starting over; a beat or two left out does not */
      if (last !== undefined && t - last > (gaps.length > 2 ? Math.max(2200, mid(gaps) * 4.5) : 2200)) ts = [];
      ts.push(t); if (ts.length > 64) ts.shift(); return this.read();
    },
    /* n is the number of taps, bpm is null until the fourth, steady says how far to trust it from 0 to 1 */
    read() {
      const n = ts.length; if (n < 4) return { n, bpm: null, steady: 0 };
      const g = ts.slice(1).map((x, i) => x - ts[i]), beat = mid(g); let k = 0; const xs = [0, ...g.map(d => k += Math.max(1, Math.round(d / beat)))];
      const mx = xs.reduce((a, b) => a + b) / n, my = ts.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ts[i] - my); sxx += (x - mx) ** 2; });
      const p = sxy / sxx; let e = 0; xs.forEach((x, i) => { e += (ts[i] - my - p * (x - mx)) ** 2; }); const off = Math.sqrt(e / Math.max(1, n - 2) / sxx) / p * 2; // the likely error, as a share of the BPM
      const bpm = 60000 / p; return { n, bpm: Math.round(bpm * 10) / 10, steady: Math.max(0, Math.min(1, 1 - off / .02)) };
    }
  };
}
