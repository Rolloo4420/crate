import P from './icons.js';

/* Where we are is kept in the history entry, not the address: iPhone asks for the camera again each time the address changes (WebKit bug 215884). */
export const here = () => history.state?.p || decodeURI(location.hash.slice(1)) || '/';
/* The page scrolls inside #app, so the bar at the bottom never moves. */
export const view = () => document.getElementById('app');

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/* Crate's own messages are written for people; the browser's are not. */
export const errorText = e => e?.message && (e.name === 'Error' || e.code && typeof e.code === 'string') ? e.message : 'That did not work. Try again.';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => MAP[c]);
export const fmt = n => Number(n || 0).toLocaleString('en-US');
export const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
export const bytes = n => n >= 1e9 ? (n / 1e9).toFixed(n < 1e10 ? 1 : 0) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : n > 0 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : '0 MB';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const today = (d = new Date()) => { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/* A gig runs past midnight, so until nine in the morning the day before still counts as tonight. */
export const gigDay = (now = new Date()) => today(new Date(now.getTime() - 9 * 3600e3));
export const isTonight = c => !!c.date && c.date >= gigDay() && c.date <= today();
export const dayName = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
export function ago(ts) {
  if (!ts) return 'Never';
  const d = new Date(ts), a = new Date(); const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return days === 0 ? 'Today ' + t : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === a.getFullYear() ? undefined : 'numeric' });
}

export const ic = (n, s = 22) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

let n = 0;
/* One worn paper sticker. */
export function dot(m, s = 16) {
  if (!m) return '';
  const u = 'k' + n++, k = [...m.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
  return `<svg role="img" aria-label="${esc(m.name)}" width="${s}" height="${s}" viewBox="0 0 100 100" style="overflow:visible;transform:rotate(${[-14, 9, -4, 16, 3][k]}deg)"><defs><clipPath id="${u}"><circle cx="50" cy="50" r="47"/></clipPath></defs><circle cx="51" cy="54" r="47" fill="#000" opacity=".4"/><g clip-path="url(#${u})"><path fill="#eee4d2" d="M0 0h100v100H0z"/><circle cx="${49 + k % 3}" cy="${49 + k % 2 * 2}" r="43.500" fill="${esc(m.color)}"/><path d="M8 62q18 26 46 30-30 10-50-18z" fill="#eee4d2" opacity=".55"/></g><path d="M63 9.500A47 47 0 0192 41Q71 36 63 9.500z" fill="#000" opacity=".28"/><path d="M66 5.500A47 47 0 0195 37Q74 32 66 5.500z" fill="#f6eedf"/></svg>`;
}
export const vinyl = `<svg class="vinyl" aria-hidden="true" viewBox="0 0 210 210"><circle cx="105" cy="105" r="104" fill="#0a090a"/><g fill="none" stroke="#2f2a2d" stroke-width="1.500"><circle cx="105" cy="105" r="90"/><circle cx="105" cy="105" r="76"/><circle cx="105" cy="105" r="62"/></g><circle cx="105" cy="105" r="34" fill="#f3d9a4"/><circle cx="105" cy="105" r="4" fill="#0a090a"/></svg>`;
export const logo = (s, r) => `<img src="icons/crate-logo.svg" width="${s}" height="${s}" alt="" style="border-radius:${r}px">`;

/* Stop, on both pages that listen. Before enough was heard it is grey and only closes; after that it is orange and uses what was heard.
   Measured on 370 tracks: 60 seconds instead of 20 finds a few more keys and BPMs, so the line under it asks for the full time. */
export const stopBtn = full => btn('Stop', 'stop', 'ghost') + `<p class="mut sm center longer">For best accuracy, listen for the full ${full}.</p>`;
export function enough(foot, yes) {
  const b = foot?.querySelector('[data-a=stop]'); if (!b || b.classList.contains('ghost') === !yes) return;
  b.classList.toggle('ghost', !yes); yes ? b.setAttribute('aria-label', 'Stop, and use what it has heard') : b.removeAttribute('aria-label'); b.nextElementSibling.classList.toggle('on', yes);
}
export const btn = (label, a, cls = '', icon = '', attrs = '') => `<button type="button" class="btn ${cls}" data-a="${a}" ${attrs}>${icon ? ic(icon, 20) : ''}<span>${label}</span></button>`;
export const goBtn = (label, to, cls = '', icon = '') => `<button type="button" class="btn ${cls}" data-go="${to}">${icon ? ic(icon, 20) : ''}<span>${label}</span></button>`;
export const ib = (icon, label, attrs, cls = '') => `<button type="button" class="ib ${cls}" aria-label="${esc(label)}" ${attrs}>${ic(icon)}</button>`;
export const head = (title, back, right = '') => `<div class="head ${back ? 'back' : ''}">${back ? ib('back', 'Back', 'data-back') : ''}<h1>${title}</h1>${right}</div>`;
export const field = (label, id, value, attrs = '') => `<div class="field grow"><label for="${id}">${label}</label><input class="in" id="${id}" value="${esc(value)}" autocomplete="off" ${attrs}></div>`;
export const seg = (xs, on, a) => `<div class="seg" role="group">${xs.map(([v, l]) => `<button type="button" data-a="${a}" data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
export const bar = (pct, color) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, pct))}%${color ? ';background:' + esc(color) : ''}"></i></div>`;
export const li = (icon, title, sub, attrs, right) => `<button type="button" class="li" ${attrs}>${ic(icon, 24)}<span class="col grow"><span class="b" style="font-size:16px">${title}</span>${sub ? `<span class="mut sm">${sub}</span>` : ''}</span>${right ?? `<span class="mut">${ic('next', 18)}</span>`}</button>`;
const TABS = [['Shelf', 'shelf', '/'], ['Crates', 'crate', '/crates'], ['Add', 'plus', '/add'], ['Moods', 'mood', '/moods'], ['More', 'more', '/more']];
/* A screen names its tab; the bar itself is built once and stays put between screens. */
export const tabs = on => `<i hidden data-tab="${on}"></i>`;
export function paintTabs(on) {
  const n = $('#tabs'); n.hidden = !on; if (!on) return;
  if (!n.firstChild) n.innerHTML = TABS.map(([l, i, to]) => `<button type="button" data-go="${to}" data-l="${l}"${l === 'More' && document.documentElement.classList.contains('upd') ? ' aria-label="More, a new version is ready"' : ''}>${l === 'Add' ? `<span class="add">${ic(i, 20)}</span>` : ic(i, 24)}<span>${l}</span></button>`).join('');
  $$('button', n).forEach(b => { const x = b.dataset.l === on; b.classList.toggle('on', x); x ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
}

/* toast */
let tt;
/* runs once the opening film is over, or now if it is not playing */
export const afterIntro = f => document.getElementById('intro') ? addEventListener('crate-intro-end', () => f(), { once: true }) : f();
/* small: a short message that takes little room and goes after 3 seconds, also when it has a button */
export function toast(msg, action, fn, small) { afterIntro(() => showToast(msg, action, fn, small)); }
function showToast(msg, action, fn, small) {
  const el = $('#toast'); settle(el); el.classList.toggle('mini', !!small); el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  if (action) $('button', el).onclick = () => { hide(); fn(); };
  el.classList.add('on'); clearTimeout(tt); stay = small ? 3000 : action ? 8000 : 3200; tt = setTimeout(hide, stay);
}
let stay = 0, from = null, moved = false, gone; const hide = () => $('#toast').classList.remove('on');
export const hideToast = hide;
export const toastUp = () => $('#toast').classList.contains('on') || !!document.getElementById('intro');
/* Back to its resting place at once, unseen: a new message must not fly in from where the last one was swiped to. */
function settle(el) {
  clearTimeout(gone); from = null; el.classList.remove('dragged'); if (!el.style.transform) return;
  el.style.transition = 'none'; el.style.transform = el.style.opacity = ''; el.getBoundingClientRect(); el.style.transition = '';
}
/* A message follows the finger and goes away when it is swiped up or to either side. A tap on it closes it too. */
function swipe(el) {
  /* The way it goes is chosen once, when the finger starts to move, so that a slanted swipe does not make it jump. */
  const at = e => { const d = from.side ? e.clientX - from.x : e.clientY - from.y; return from.side || d < 0 ? d : d / 5; }; // it hardly gives when pulled down
  const put = d => { el.style.transform = `translate(-50%, 0) translate(${from.side ? `${d}px, 0` : `0, ${d}px`})`; el.style.opacity = 1 - Math.min(.6, Math.abs(d) / 300); };
  el.onpointerdown = e => { if (from || !e.isPrimary || !el.classList.contains('on')) return; from = { x: e.clientX, y: e.clientY, id: e.pointerId, trail: [] }; moved = false; clearTimeout(tt); };
  el.onpointermove = e => {
    if (!from || e.pointerId !== from.id) return;
    if (!moved) { const x = e.clientX - from.x, y = e.clientY - from.y; if (Math.hypot(x, y) < 6) return; moved = true; Object.assign(from, { side: Math.abs(x) > Math.abs(y), x: e.clientX, y: e.clientY }); el.classList.add('dragged'); el.setPointerCapture(e.pointerId); }
    const d = at(e); put(d); from.trail = [...from.trail.filter(p => e.timeStamp - p.t < 80), { d, t: e.timeStamp }];
  };
  el.onpointerup = el.onpointercancel = e => {
    if (!from || e.pointerId !== from.id) return; const f = from; from = null; if (!moved) { tt = setTimeout(hide, Math.min(stay, 3000)); return; }
    const a = f.trail[0], z = f.trail.at(-1), d = z.d, v = z.t > a.t && e.timeStamp - z.t < 60 ? (z.d - a.d) / (z.t - a.t) : 0, way = Math.sign(d); // v: pixels per millisecond as the finger let go
    el.classList.remove('dragged');
    if (e.type === 'pointerup' && (f.side || d < 0) && (Math.abs(d) > 45 && v * way > -.1 || Math.abs(d) > 8 && v * way > .35)) {
      const far = f.side ? (innerWidth + el.offsetWidth) / 2 + 10 : el.offsetTop + el.offsetHeight + 10, left = Math.max(40, far - Math.abs(d)), ms = Math.min(260, Math.max(110, left / Math.max(.9, Math.abs(v))));
      el.style.transition = `transform ${ms}ms ease-out, opacity ${ms}ms ease-out`; el.style.transform = `translate(-50%, 0) translate(${f.side ? `${way * far}px, 0` : `0, ${-far}px`})`; el.style.opacity = 0; hide();
      gone = setTimeout(() => settle(el), ms + 40); return;
    }
    el.style.transform = el.style.opacity = ''; tt = setTimeout(hide, Math.min(stay, 3000));
  };
  el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } else if (!e.target.closest('button')) hide(); }, true);
}
swipe($('#toast'));

/* bottom sheet, tied to the phone's back button */
export const sheetState = { acts: null, popping: null, from: null, onClose: null };
/* Switches off what lies behind a panel. A panel under the video leaves the video and the Back button alone: they are in plain sight, so
   they must work. An iPhone also once stopped taking any taps while the player was switched off and its video ended (Rami, 26 Dec 2026). */
export function still(on, video) {
  $('#shell').inert = on && !video; for (const s of ['#pg', '#dock', '#tabs']) { const e = $(s); if (e) e.inert = !!(on && video); }
}
export function openSheet(html, acts = {}, after, onClose) {
  const l = $('#layer'), fresh = !sheetState.acts;
  l.innerHTML = `<div class="veil" data-veil><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
  sheetState.acts = acts; sheetState.onClose = onClose || null;
  if (fresh) { sheetState.from = document.activeElement; history.pushState({ ...history.state, sheet: 1 }, ''); still(true); }
  const s = $('.sheet', l); after?.(s); (s.querySelector('[autofocus]') || s).focus({ preventScroll: true });
  return s;
}
export function dropSheet() {
  $('#layer').innerHTML = ''; still(false);
  const c = sheetState.onClose; sheetState.acts = null; sheetState.onClose = null; c?.();
  sheetState.from?.isConnected && sheetState.from.focus({ preventScroll: true });
}
export function closeSheet() {
  if (!sheetState.acts) return Promise.resolve();
  dropSheet();
  return new Promise(r => { sheetState.popping = r; history.back(); });
}
/* Brings the chosen chip into view by moving its row alone. scrollIntoView would push a panel that is still sliding in to the side as well. */
export const showChip = el => { const c = $('.chip.on', el), x = c?.closest('.chips'); if (x) x.scrollLeft = c.offsetLeft - x.offsetLeft - (x.clientWidth - c.offsetWidth) / 2; };
export const sheetHead = t => `<div class="row"><h2 class="grow">${t}</h2>${ib('x', 'Close', 'data-close')}</div>`;
export function ask(title, body, ok, danger) {
  return new Promise(res => {
    let v = false;
    openSheet(`<h2>${title}</h2><p class="mut lg">${body}</p>${btn(ok, 'ok', danger ? 'danger' : '')}${btn('Cancel', 'no', 'ghost')}`,
      { ok: async () => { v = true; await closeSheet(); res(true); }, no: () => closeSheet() }, null, () => { if (!v) setTimeout(() => res(false), 30); });
  });
}
