/* iPhone Home Screen apps: after the keyboard closes, the window can stay shorter than the screen (by the status bar's
   height) and cuts off whatever is at the bottom. Making the full-height element disappear for a moment makes it measure again.
   If that is not enough, the app is made as tall as what is really visible, so no button is ever cut. */
const $ = id => document.getElementById(id), root = document.documentElement;
const home = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !/^(range|checkbox|radio|file|button)$/.test(document.activeElement.type);
let tallest = innerHeight, wide = innerWidth, tried = 0;
const short = () => innerHeight < tallest - 4;
export function refit() {
  if (innerWidth !== wide) { wide = innerWidth; tallest = innerHeight; tried = 0; }
  tallest = Math.max(tallest, innerHeight);
  if (typing() || document.hidden) return;
  if (scrollY || scrollX) scrollTo(0, 0);
  if (!home()) return;
  if (short() && Date.now() - tried > 1000) {
    tried = Date.now(); const s = $('shell'), a = $('app'), y = a.scrollTop;
    s.style.display = 'none'; void s.offsetHeight; s.style.display = ''; void s.offsetHeight; a.scrollTop = y;
    setTimeout(fit, 80); setTimeout(fit, 400);
  } else fit();
}
function fit() { if (typing()) return; tallest = Math.max(tallest, innerHeight); if (short()) root.style.setProperty('--h', innerHeight + 'px'); else root.style.removeProperty('--h'); }
export function watchFit() {
  addEventListener('focusout', () => { setTimeout(refit, 140); setTimeout(refit, 600); });
  addEventListener('resize', () => setTimeout(refit, 60)); document.addEventListener('visibilitychange', () => setTimeout(refit, 200));
  /* once a page is scrolled, keep its text from running under the clock */
  const a = $('app'); a.addEventListener('scroll', () => $('shell').classList.toggle('under', a.scrollTop > 6), { passive: true });
}
