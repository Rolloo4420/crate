/* A record's photo across the whole screen. Pinch or double tap to zoom in, drag to look around, swipe down to close. */
import { $, ib, openSheet, closeSheet } from './ui.js';

const MOST = 5;
/* src: the picture that is on the screen already. The page calls sharper() when the sharp photo has come. */
export function viewPhoto(src, name) {
  openSheet(`<div class="stage" id="stage"><img alt="" draggable="false"></div>${ib('x', 'Close', 'data-close')}<p class="mut sm center">Pinch to zoom in. Swipe down or tap X to close.</p>`, {}, s => {
    s.parentElement.classList.add('photo'); s.setAttribute('aria-label', `Photo of ${name}`);
    const box = $('#stage', s), img = $('img', box), pts = new Map(); if (src) img.src = src; img.alt = `Photo of ${name}`;
    let k = 1, x = 0, y = 0, start = null, tapped = 0;
    const put = () => {
      const r = img.offsetWidth * k, mx = Math.max(0, (r - box.clientWidth) / 2), my = Math.max(0, (r - box.clientHeight) / 2);
      if (k > 1) { x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); }
      img.style.transform = `translate(${x}px,${y}px) scale(${k})`; s.classList.toggle('near', k > 1);
    };
    const middle = e => { const r = box.getBoundingClientRect(); return [e[0] - r.left - r.width / 2, e[1] - r.top - r.height / 2]; };
    const zoom = (to, at) => { const n = Math.max(1, Math.min(MOST, to)), [cx, cy] = middle(at); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; if (k === 1) x = y = 0; put(); };
    const calm = on => img.classList.toggle('calm', on);
    box.onpointerdown = e => { box.setPointerCapture(e.pointerId); calm(false); pts.set(e.pointerId, [e.clientX, e.clientY]); start = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0 } : null; };
    box.onpointermove = e => {
      const o = pts.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY];
      if (pts.size === 1) {
        if (start) start.far = Math.max(start.far, Math.hypot(n[0] - start.x, n[1] - start.y));
        if (k > 1) { x += n[0] - o[0]; y += n[1] - o[1]; put(); } else if (start) { y = Math.max(0, n[1] - start.y); put(); }
      } else if (pts.size === 2) {
        const p = [...pts].find(([i]) => i !== e.pointerId)[1], was = Math.hypot(o[0] - p[0], o[1] - p[1]), is = Math.hypot(n[0] - p[0], n[1] - p[1]);
        x += (n[0] - o[0]) / 2; y += (n[1] - o[1]) / 2; if (was > 5) zoom(k * is / was, [(n[0] + p[0]) / 2, (n[1] + p[1]) / 2]);
      }
      pts.set(e.pointerId, n);
    };
    box.onpointerup = box.onpointercancel = e => {
      if (!pts.delete(e.pointerId) || pts.size) return; const f = start; start = null; calm(true);
      if (k === 1) { const fast = f && e.type === 'pointerup' && y > 30 && y / Math.max(1, e.timeStamp - f.t) > .5; if (f && e.type === 'pointerup' && (y > 110 || fast)) return closeSheet(); x = y = 0; put(); }
      if (!f || f.far > 10 || e.type !== 'pointerup') { tapped = 0; return; }
      if (e.timeStamp - tapped < 320) { tapped = 0; zoom(k > 1 ? 1 : 2.5, [e.clientX, e.clientY]); } else tapped = e.timeStamp;
    };
    box.onwheel = e => { e.preventDefault(); calm(false); zoom(k * (e.deltaY < 0 ? 1.1 : .9), [e.clientX, e.clientY]); };
  });
}
export function sharper(src) { const i = $('#stage img'); if (i) i.src = src; }
