/* Puts things in a new order by dragging, in a list or in rows that wrap. The dragged one never leaves its place in the
   page: its neighbours are moved around it, because a phone stops following a finger when the thing under it is taken out. */
import { view } from './ui.js';

export function dragSort(box, item, handle, done, upDown = false) {
  const all = () => [...box.querySelectorAll(item)], key = () => all().map(e => e.dataset.k).join(' ');
  box.addEventListener('pointerdown', e => {
    const g = e.target.closest(handle); if (!g || !box.contains(g) || e.button || box.dataset.moving) return;
    e.preventDefault(); box.dataset.moving = 1;
    const me = g.closest(item), first = all(), was = key(), sc = view(), r0 = me.getBoundingClientRect(), ox = e.clientX - r0.left, oy = e.clientY - r0.top; let x = e.clientX, y = e.clientY, raf;
    me.classList.add('lift');
    const place = () => { me.style.transform = ''; const r = me.getBoundingClientRect(); me.style.transform = `translate(${upDown ? 0 : x - ox - r.left}px,${y - oy - r.top}px)`; };
    const upd = () => {
      place(); const b = box.getBoundingClientRect(), m = me.getBoundingClientRect(), in_ = (v, a, z) => Math.max(a + 1, Math.min(z - 1, v));
      const cx = in_(m.left + m.width / 2, b.left, b.right), cy = in_(m.top + m.height / 2, b.top, b.bottom), now = all(), at = now.indexOf(me);
      const over = now.find(o => { if (o === me) return false; const r = o.getBoundingClientRect(); return cy >= r.top && cy <= r.bottom && (upDown || cx >= r.left && cx <= r.right); }); if (!over) return;
      const r = over.getBoundingClientRect(), to = now.indexOf(over), after = to > at, row = !upDown && Math.abs(r.top - (m.top - (y - oy - m.top))) < r.height;
      if (upDown ? after ? cy < r.top + r.height / 2 : cy > r.top + r.height / 2 : row && (after ? cx < r.left + r.width / 2 : cx > r.left + r.width / 2)) return;
      if (after) now.slice(at + 1, to + 1).forEach(o => me.before(o)); else now.slice(to, at).reverse().forEach(o => me.after(o));
      place();
    };
    const tick = () => { const s = !upDown ? 0 : y < 110 ? -8 : y > innerHeight - 130 ? 8 : 0; if (s) { const t = sc.scrollTop; sc.scrollTop += s; if (sc.scrollTop !== t) upd(); } raf = requestAnimationFrame(tick); }; tick();
    const move = v => { if (v.pointerId !== e.pointerId) return; x = v.clientX; y = v.clientY; upd(); };
    const end = v => {
      if (v.pointerId !== e.pointerId) return; cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      delete box.dataset.moving; me.classList.remove('lift'); me.style.transform = ''; if (!me.isConnected) return;
      if (v.type === 'pointercancel') first.forEach(o => box.append(o)); else if (key() !== was) done(all().map(o => o.dataset.k));
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
  /* the same with a keyboard */
  box.addEventListener('keydown', e => {
    const g = e.target.closest(handle), d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (!g || !d) return; e.preventDefault();
    const me = g.closest(item), o = all()[all().indexOf(me) + d]; if (!o) return; d < 0 ? me.after(o) : me.before(o); g.focus(); done(all().map(x => x.dataset.k));
  });
}
