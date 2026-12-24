import P from './icons.js';

/* Where we are is kept in the history entry, not the address: iPhone asks for the camera again each time the address changes (WebKit bug 215884). */
export const here = () => history.state?.p || decodeURI(location.hash.slice(1)) || '/';
/* The page scrolls inside #app, so the bar at the bottom never moves. */
export const view = () => document.getElementById('app');

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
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
  if (!n.firstChild) n.innerHTML = TABS.map(([l, i, to]) => `<button type="button" data-go="${to}" data-l="${l}">${l === 'Add' ? `<span class="add">${ic(i, 20)}</span>` : ic(i, 24)}<span>${l}</span></button>`).join('');
  $$('button', n).forEach(b => { const x = b.dataset.l === on; b.classList.toggle('on', x); x ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
}

/* toast */
let tt;
/* runs once the opening film is over, or now if it is not playing */
export const afterIntro = f => document.getElementById('intro') ? addEventListener('crate-intro-end', () => f(), { once: true }) : f();
/* small: a short message that takes little room and goes after 3 seconds, also when it has a button */
export function toast(msg, action, fn, small) { afterIntro(() => showToast(msg, action, fn, small)); }
function showToast(msg, action, fn, small) {
  const el = $('#toast'); el.classList.toggle('mini', !!small); el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  if (action) $('button', el).onclick = () => { el.classList.remove('on'); fn(); };
  el.classList.add('on'); clearTimeout(tt); stay = small ? 3000 : action ? 20000 : 3200; tt = setTimeout(hide, stay); swipe(el);
}
let stay = 0; const hide = () => $('#toast').classList.remove('on');
/* A message follows the finger and goes away when it is swiped up or to either side. A tap on it closes it too. */
function swipe(el) {
  el.style.transform = el.style.opacity = ''; el.classList.remove('held'); if (el.onpointerdown) return; let from = null, moved = false;
  const at = e => { const x = e.clientX - from.x, y = e.clientY - from.y, side = Math.abs(x) > Math.abs(y); return side ? [x, 0] : [0, y > 0 ? y / 5 : y]; }; // it hardly gives when pulled down
  el.onpointerdown = e => { from = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; moved = false; clearTimeout(tt); };
  el.onpointermove = e => {
    if (!from || e.pointerId !== from.id) return; const [x, y] = at(e); if (!moved && Math.hypot(x, y) < 6) return;
    if (!moved) { moved = true; el.classList.add('held'); el.setPointerCapture(e.pointerId); } el.style.transform = `translate(calc(-50% + ${x}px), ${y}px)`; el.style.opacity = 1 - Math.min(.7, Math.hypot(x, y) / 260);
  };
  el.onpointerup = el.onpointercancel = e => {
    if (!from || e.pointerId !== from.id) return; const [x, y] = at(e), d = Math.max(Math.abs(x), -y), fast = d / Math.max(1, e.timeStamp - from.t) > .4; from = null; el.classList.remove('held');
    if (e.type === 'pointerup' && moved && (d > 45 || d > 14 && fast)) { el.style.transform = x ? `translate(calc(-50% + ${Math.sign(x) * innerWidth}px), 0)` : 'translate(-50%, -140px)'; el.style.opacity = 0; return hide(); }
    el.style.transform = el.style.opacity = ''; tt = setTimeout(hide, Math.min(stay, 3000));
  };
  el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); } else if (!e.target.closest('button')) hide(); }, true);
}

/* bottom sheet, tied to the phone's back button */
export const sheetState = { acts: null, popping: null, from: null, onClose: null };
export function openSheet(html, acts = {}, after, onClose) {
  const l = $('#layer'), fresh = !sheetState.acts;
  l.innerHTML = `<div class="veil" data-veil><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
  sheetState.acts = acts; sheetState.onClose = onClose || null;
  if (fresh) { sheetState.from = document.activeElement; history.pushState({ ...history.state, sheet: 1 }, ''); $('#shell').inert = true; }
  const s = $('.sheet', l); after?.(s); (s.querySelector('[autofocus]') || s).focus({ preventScroll: true });
  return s;
}
export function dropSheet() {
  $('#layer').innerHTML = ''; $('#shell').inert = false;
  const c = sheetState.onClose; sheetState.acts = null; sheetState.onClose = null; c?.();
  sheetState.from?.isConnected && sheetState.from.focus({ preventScroll: true });
}
export function closeSheet() {
  if (!sheetState.acts) return Promise.resolve();
  dropSheet();
  return new Promise(r => { sheetState.popping = r; history.back(); });
}
export const sheetHead = t => `<div class="row"><h2 class="grow">${t}</h2>${ib('x', 'Close', 'data-close')}</div>`;
export function ask(title, body, ok, danger) {
  return new Promise(res => {
    let v = false;
    openSheet(`<h2>${title}</h2><p class="mut lg">${body}</p>${btn(ok, 'ok', danger ? 'danger' : '')}${btn('Cancel', 'no', 'ghost')}`,
      { ok: async () => { v = true; await closeSheet(); res(true); }, no: () => closeSheet() }, null, () => { if (!v) setTimeout(() => res(false), 30); });
  });
}
