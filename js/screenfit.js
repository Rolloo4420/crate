/* Keeps the app the size of the iPhone screen. style.css asks for the full window at launch; this asks again when the keyboard
   has closed, because iPhone can forget to give the height back. */
const $ = id => document.getElementById(id), root = document.documentElement;
const home = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !/^(range|checkbox|radio|file|button)$/.test(document.activeElement.type);
/* Zoomed in with two fingers, iPhone reports a smaller window and a moved page. That is not the keyboard's doing, so it must be left alone. */
const zoomed = () => (window.visualViewport?.scale || 1) > 1.02;
let tallest = innerHeight, wide = innerWidth, tried = 0;
export function refit() {
  if (zoomed()) return;
  if (innerWidth !== wide) { wide = innerWidth; tallest = innerHeight; tried = 0; }
  tallest = Math.max(tallest, innerHeight);
  if (typing() || document.hidden) return;
  if (scrollY || scrollX) scrollTo(0, 0);
  if (!home() || innerHeight >= tallest - 4 || Date.now() - tried < 1000) return;
  /* laying the page out short and then tall again makes the phone measure its window again */
  tried = Date.now(); const s = $('shell'), a = $('app'), y = a.scrollTop;
  s.style.display = 'none'; root.style.minHeight = '0'; void root.offsetHeight; s.style.display = ''; root.style.minHeight = ''; void root.offsetHeight; a.scrollTop = y;
}
export function watchFit() {
  addEventListener('focusout', () => { setTimeout(refit, 140); setTimeout(refit, 1300); });
  addEventListener('resize', () => setTimeout(refit, 60)); addEventListener('scroll', () => setTimeout(refit, 120), { passive: true }); document.addEventListener('visibilitychange', () => setTimeout(refit, 200));
  /* once a page is scrolled, keep its text from running under the clock */
  const a = $('app'); a.addEventListener('scroll', () => $('shell').classList.toggle('under', a.scrollTop > 6), { passive: true });
}
