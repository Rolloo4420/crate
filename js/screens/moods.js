import { $, here, esc, ic, dot, ib, btn, head, tabs, field, plural, uid, ask, toast, fmt } from '../ui.js';
import { S, moods, list, allMoods, saveThing, deleteMood, setting, norm, start } from '../store.js';
import { cover, fill, grid, stickers } from '../covers.js';
import { go, back, render, fail } from '../app.js';
import { dragSort } from '../dragsort.js';
import { wheelSheet } from '../wheel.js';

const COLS = ['#f5c93f', '#fb8b34', '#f0483c', '#ff8fb0', '#d774ea', '#8d6bff', '#4f83ff', '#9fd4ff', '#3cc4a4', '#9ccc4a', '#a9724a', '#f1ece4'];
const NAMES = ['yellow', 'orange', 'red', 'pink', 'violet', 'purple', 'blue', 'pale blue', 'teal', 'lime', 'brown', 'cream'];
const IDEAS = [['Raw', '#a8a29e'], ['Dreamy', '#9fd4ff'], ['Tense', '#8c2f4d'], ['Sunrise', '#ff8fb0'], ['Acid', '#9ccc4a'], ['Percussive', '#a9724a'], ['Dark', '#5a5570'], ['Euphoric', '#f5c93f']];
/* words that lean towards a colour, by place in COLS */
const HINT = [[/warm|sun|gold|happy|euphor|bright/, 0], [/fire|energy|summer/, 1], [/peak|hard|bang|rage|fast|heavy/, 2], [/love|sexy|soft|sunrise|sweet|roman/, 3], [/trip|psy|weird|hypno/, 4], [/dark|night|space|mystic/, 5], [/deep|sad|blue|melanch|water/, 6], [/dream|float|air|ambient|chill|cold|ice/, 7], [/clos|calm|fresh|after/, 8], [/groov|funk|acid|jungle|green/, 9], [/raw|earth|tribal|percuss|wood|dub/, 10], [/minimal|clean|open|intro|light/, 11]];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), dist = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i]));
function suggest(name, skip) {
  const used = moods().filter(m => m.id !== skip), near = c => used.map(m => ({ m, d: dist(c, m.color) })).sort((a, b) => a.d - b.d)[0];
  const h = HINT.find(([re]) => re.test(norm(name))), score = i => (near(COLS[i])?.d ?? 200) + (h && h[1] === i ? 90 : 0), best = COLS.map((_, i) => i).sort((a, b) => score(b) - score(a))[0], n = near(COLS[best]);
  const fits = h && h[1] === best && name.trim(), easy = n ? `is easy to tell from your ${n.m.name}` : '';
  return { c: COLS[best], text: `Suggested: ${NAMES[best]}${fits ? ` suits ${name.trim()}${easy ? ' and ' + easy : ''}` : easy ? ' ' + easy : ''}.` };
}

/* The order here is the order everywhere, except for the tabs on the shelf, which go from A to Z. */
let moving = false;
async function setOrder(ids) { await start(); for (const [i, id] of ids.entries()) { const m = S.moods.get(id); if (m && m.order !== i) await saveThing('moods', { ...m, order: i }); } }

export function main() {
  if (moods().length < 2) moving = false; if (moving) return arrange();
  const n = new Map(); for (const r of S.records.values()) for (const m of allMoods(r)) n.set(m, (n.get(m) || 0) + 1);
  const have = new Set(moods().map(m => norm(m.name))), ideas = IDEAS.filter(([x]) => !have.has(norm(x))).slice(0, 4);
  return {
    html: `<main class="page" style="gap:14px">${head('Moods', false, (moods().length > 1 ? '<button type="button" class="link" data-a="move">Rearrange</button>' : '') + ib('plus', 'New mood', 'data-go="/mood/new"'))}<div>${moods().map(m => { const c = n.get(m.id) || 0, t = plural(c, 'record'); return `<div class="li mrow"><button type="button" class="all" data-go="/mood/${esc(m.id)}" aria-label="Edit ${esc(m.name)}"></button>${dot(m, 30)}<span class="grow b cut" style="font-size:14.5px">${esc(m.name)}</span>${c ? `<button type="button" class="num" data-go="/mood/${esc(m.id)}/records" aria-label="Show the ${t} with ${esc(m.name)}">${t}</button>` : `<span class="num">${t}</span>`}<span class="mut">${ic('next', 15)}</span></div>`; }).join('') || '<p class="mut">No moods yet. Add one to start sorting.</p>'}</div>
    ${ideas.length ? `<div class="card"><span class="b" style="font-size:16px">Ideas for more moods</span><div class="wrap">${ideas.map(([x, c]) => `<button type="button" class="chip" data-a="idea" data-v="${x}" data-c="${c}">${dot({ id: x, name: x, color: c }, 17)}<span>${x}</span></button>`).join('')}</div></div>` : ''}</main>${tabs('Moods')}`,
    acts: { move: () => { moving = true; return render(); }, idea: b => { seed = [b.dataset.v, b.dataset.c]; go('/mood/new'); } }
  };
}
/* the three corners stickers can sit in; the top right belongs to the BPM */
const corners = () => [['', 'Bottom left'], ['tl', 'Top left'], ['br', 'Bottom right']].map(([v, n]) => { const on = (S.set.corner || '') === v; return `<button type="button" class="cnr ${v} ${on ? 'on' : ''}" aria-pressed="${on}" aria-label="Stickers ${n.toLowerCase()} on every record" data-a="cnr" data-v="${v}"></button>`; }).join('');
function arrange() {
  const sample = list('records').filter(r => r.photo).sort((a, b) => b.added - a.added)[0], pv = () => `${cover(sample || '')}${stickers(moods().slice(0, 3).map(m => m.id), 38, 3)}${corners()}`, show = () => { const el = $('#cv'); if (el) { el.innerHTML = pv(); fill(el); } };
  return {
    html: `<main class="page" style="gap:14px">${head('Moods', false, btn('Done', 'done', 's', '', 'style="width:auto;min-height:44px;padding:0 20px"'))}<p class="mut sm" style="margin:-6px 0 -4px">This applies to every record.</p><div class="cw" id="cv" style="width:200px;align-self:center">${pv()}</div><p class="mut sm center" style="margin:-4px 0">Tap a corner to move the stickers there</p><p class="mut sm" style="margin:0 0 -4px">Drag by the handles to change the order. The tabs on the Shelf stay in A to Z order.</p><div id="mo">${moods().map(m => `<div class="li mrow mv" data-k="${esc(m.id)}">${dot(m, 30)}<span class="grow b cut" style="font-size:14.5px">${esc(m.name)}</span><button type="button" class="ib plain grip mut" aria-label="Move ${esc(m.name)}. Use the arrow keys.">${ic('drag')}</button></div>`).join('')}</div></main>${tabs('Moods')}`,
    after: el => { fill(el); dragSort($('#mo', el), '.mv', '.grip', ids => setOrder(ids).then(show).catch(fail), true); },
    leave: () => { if (here() !== '/moods') moving = false; },
    acts: { cnr: async b => { const v = b.dataset.v; await setting({ corner: v }); await setting({ meta: Date.now() }); show(); $(`#cv [data-v="${v}"]`)?.focus({ preventScroll: true }); }, done: () => { moving = false; return render(); } }
  };
}
/* every record with this sticker, on the record itself or on one of its tracks */
export function records({ id }) {
  const m = S.moods.get(id); if (!m) return null; const recs = list('records').filter(r => allMoods(r).has(id)).sort((a, b) => b.added - a.added); let stop;
  return {
    keep: true,
    html: `<main class="page" style="gap:16px"><div class="head"><button type="button" class="ib" data-back aria-label="Back">${ic('back')}</button>${dot(m, 30)}<div class="col grow"><h1 class="cut">${esc(m.name)}</h1><span class="mut xs">${plural(recs.length, 'record')}</span></div></div>
    ${!recs.length ? '<div class="empty"><h2>No records here now</h2><p class="mut">Put this sticker on a record and it shows up here.</p></div>' : '<div class="grid"></div>'}</main>${tabs('Moods')}`,
    after: el => { const g = $('.grid', el); if (g) stop = grid(g, recs, { small: true, tap: r => go('/record/' + r) }); }, leave: () => stop?.()
  };
}
let seed = null;
export function edit({ id }) {
  const old = id === 'new' ? null : S.moods.get(id); if (id !== 'new' && !old) return null;
  const m = old ? { ...old } : { id: uid(), name: seed?.[0] || '', color: seed?.[1] || suggest('').c, order: Math.max(-1, ...moods().map(x => x.order)) + 1 }, picked = !!(old || seed); seed = null; let own = picked;
  const sample = list('records').find(r => r.photo && old && r.moods.includes(old.id)) || list('records').find(r => r.photo);
  let custom = COLS.includes(m.color) ? null : m.color; // a colour of their own stays in the row after trying another
  const closest = c => { const n = moods().filter(x => x.id !== m.id).map(x => ({ x, d: dist(c, x.color) })).sort((a, b) => a.d - b.d)[0]; return n && n.d < 60 ? `Looks a lot like your ${n.x.name}` : n ? 'Easy to tell from your other stickers' : 'Your first sticker'; };
  const paint = el => { if (!COLS.includes(m.color)) custom = m.color; const own_ = $('#own', el); own_.hidden = !custom; if (custom) { own_.dataset.v = custom; own_.style.background = custom; } $('#pv', el).innerHTML = dot({ ...m, name: m.name || 'Mood' }, 54); el.querySelectorAll('.cols [data-a=col]').forEach(b => { const on = b.dataset.v === m.color; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const s = suggest(m.name, m.id); $('#sg', el).innerHTML = `${dot({ id: 'sg', name: 'Suggested colour', color: s.c }, 24)}<span class="grow">${esc(s.text)}</span>`; $('#sg', el).dataset.v = s.c; };
  /* A changed mood is kept however the page is left, not only by Save: a new colour used to be lost without a word. */
  let done = false;
  const keepIt = () => {
    if (done || !old || S.moods.get(old.id) !== old) return; done = true;
    const name = m.name.trim(), x = { ...m, name: name && !moods().some(y => y.id !== m.id && norm(y.name) === norm(name)) ? name : old.name };
    if (x.name === old.name && x.color === old.color) return;
    S.moods.set(x.id, x); // at once, because the next page is drawn before the saving has finished
    saveThing('moods', x).then(() => toast(`${x.name} saved`, 'Undo', () => saveThing('moods', { ...old }).then(() => /^\/($|moods|records?\/|mood\/)/.test(here()) && render()).catch(fail))).catch(fail);
  };
  return {
    html: `<main class="page foot1" style="gap:20px">${head(old ? 'Edit mood' : 'New mood', true)}<div class="col" style="align-items:center;gap:12px"><div class="cw" style="width:170px">${cover(sample?.id || '')}<div class="stk" id="pv" style="left:12px;bottom:12px"></div></div><span class="mut sm">How it looks on a sleeve</span></div>
    ${field('Name', 'mn', m.name, 'maxlength="24" placeholder="Dreamy"')}<div class="lab">Sticker colour</div><div class="cols">${COLS.map(c => `<button type="button" data-a="col" data-v="${esc(c)}" aria-label="${NAMES[COLS.indexOf(c)]}" style="background:${c}"></button>`).join('')}<button type="button" data-a="col" id="own" aria-label="Your own colour" hidden></button><button type="button" class="allc" data-a="wheel"><i>${ic('plus', 14)}</i><span>All colours</span></button></div>
    <button type="button" class="card h" id="sg" data-a="use" style="align-items:center"></button>${old ? btn('Delete this mood', 'del', 'none', 'trash') : ''}</main><div class="foot">${btn('Save mood', 'save')}</div>`,
    after: el => { fill(el); paint(el); $('#mn', el).oninput = e => { m.name = e.target.value; if (!own) m.color = suggest(m.name, m.id).c; paint(el); }; },
    acts: {
      wheel: () => wheelSheet(m, closest, c => { own = true; m.color = c; paint($('#app')); }),
      col: b => { own = true; m.color = b.dataset.v; paint($('#app')); }, use: b => { own = true; m.color = b.dataset.v; paint($('#app')); },
      save: async () => { m.name = m.name.trim(); if (!m.name) { $('#mn').focus(); return toast('Give the mood a name first.'); } if (moods().some(x => x.id !== m.id && norm(x.name) === norm(m.name))) return toast('You already have a mood with that name.'); await start(); await saveThing('moods', m); done = true; back('/moods'); },
      del: async () => { const n = list('records').filter(r => allMoods(r).has(m.id)).length; if (!await ask(`Delete ${esc(m.name)}?`, n ? `Its sticker comes off ${plural(n, 'record')}. The records stay.` : 'No records use it.', 'Delete it', true)) return; await deleteMood(m.id); done = true; back('/moods'); }
    }, leave: keepIt
  };
}
