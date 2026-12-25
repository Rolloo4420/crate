/* The colour wheel: every colour a sticker can have. Around it is the colour, towards the middle it gets paler, the bar makes it darker. */
import { $, dot, btn, openSheet, closeSheet, sheetHead, esc } from './ui.js';

export const toHex = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(5) + f(3) + f(1); };
export const toHSV = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); return [!d ? 0 : 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4), v ? d / v : 0, v]; };
const HUES = [[15, 'red'], [40, 'orange'], [68, 'yellow'], [95, 'lime'], [150, 'green'], [190, 'turquoise'], [250, 'blue'], [285, 'purple'], [340, 'pink'], [361, 'red']];
const say = (h, s, v) => v < .12 ? 'black' : s < .1 ? v > .9 ? 'white' : 'grey' : `${v < .5 ? 'dark ' : s < .45 ? 'pale ' : ''}${HUES.find(([z]) => h < z)[1]}`;

export function wheelSheet(m, note, use) {
  let [h, s, v] = toHSV(m.color);
  const hex = () => toHex(h, s, v);
  openSheet(`${sheetHead('All colours')}<div class="row" style="gap:14px"><span id="wd" style="flex:none;display:flex"></span><div class="col grow"><span class="b lg cut">${esc(m.name.trim() || 'Your sticker')}</span><span class="mut sm" id="wn" role="status"></span></div></div>
    <div class="wheel" id="wh" role="slider" tabindex="0" aria-label="Colour" aria-valuemin="0" aria-valuemax="359"><i class="knob"></i></div>
    <div class="shadebar" id="wb"><input type="range" id="wv" min="0" max="100" step="1" value="${Math.round(v * 100)}" aria-label="Brightness"></div>${btn('Use this colour', 'use')}`, {
    use: async () => { const c = hex(); await closeSheet(); use(c); }
  }, el => {
    const w = $('#wh', el), k = $('.knob', w), bar = $('#wv', el);
    const paint = () => {
      const c = hex(), a = h * Math.PI / 180; $('#wd', el).innerHTML = dot({ ...m, name: m.name || 'Mood', color: c }, 54); $('#wn', el).textContent = note(c);
      k.style.cssText = `left:${50 + 50 * s * Math.cos(a)}%;top:${50 + 50 * s * Math.sin(a)}%;background:${toHex(h, s, 1)}`; w.setAttribute('aria-valuenow', Math.round(h) % 360); w.setAttribute('aria-valuetext', say(h, s, v));
      $('#wb', el).style.setProperty('--full', toHex(h, s, 1)); bar.style.setProperty('--now', c);
    };
    const pick = e => { const r = w.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; s = Math.min(1, Math.hypot(x, y)); if (s > .02) h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; else s = 0; if (v < .15) { v = 1; bar.value = 100; } paint(); }; // black all over the wheel would look broken
    w.onpointerdown = e => { if (e.button) return; e.preventDefault(); w.setPointerCapture(e.pointerId); pick(e); w.onpointermove = pick; }; w.onpointerup = w.onpointercancel = () => { w.onpointermove = null; };
    w.onkeydown = e => { const d = { ArrowRight: [5, 0], ArrowLeft: [-5, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[e.key]; if (!d) return; e.preventDefault(); h = (h + d[0] + 360) % 360; s = Math.max(0, Math.min(1, s + d[1])); paint(); };
    bar.oninput = () => { v = bar.value / 100; paint(); }; paint();
  });
}
