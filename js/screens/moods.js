import { $, esc, ic, dot, ib, btn, head, tabs, field, plural, uid, ask, toast, fmt } from '../ui.js';
import { S, moods, list, allMoods, saveThing, deleteMood, norm, start } from '../store.js';
import { cover, fill, grid, small, dots } from '../covers.js';
import { go, back, render } from '../app.js';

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

export function main() {
  const n = new Map(); for (const r of S.records.values()) for (const m of allMoods(r)) n.set(m, (n.get(m) || 0) + 1);
  const have = new Set(moods().map(m => norm(m.name))), ideas = IDEAS.filter(([x]) => !have.has(norm(x))).slice(0, 4);
  return {
    html: `<main class="page" style="gap:14px">${head('Moods', false, ib('plus', 'New mood', 'data-go="/mood/new"'))}<div>${moods().map(m => { const c = n.get(m.id) || 0, t = plural(c, 'record'); return `<div class="li mrow"><button type="button" class="all" data-go="/mood/${esc(m.id)}" aria-label="Edit ${esc(m.name)}"></button>${dot(m, 30)}<span class="grow b cut" style="font-size:14.5px">${esc(m.name)}</span>${c ? `<button type="button" class="num" data-go="/mood/${esc(m.id)}/records" aria-label="Show the ${t} with ${esc(m.name)}">${t}</button>` : `<span class="num">${t}</span>`}<span class="mut">${ic('next', 15)}</span></div>`; }).join('') || '<p class="mut">No moods yet. Add one to start sorting.</p>'}</div>
    ${ideas.length ? `<div class="card"><span class="b" style="font-size:16px">Ideas for more moods</span><div class="wrap">${ideas.map(([x, c]) => `<button type="button" class="chip" data-a="idea" data-v="${x}" data-c="${c}">${dot({ id: x, name: x, color: c }, 17)}<span>${x}</span></button>`).join('')}</div></div>` : ''}</main>${tabs('Moods')}`,
    acts: { idea: b => { seed = [b.dataset.v, b.dataset.c]; go('/mood/new'); } }
  };
}
/* every record with this sticker, on the record itself or on one of its tracks */
export function records({ id }) {
  const m = S.moods.get(id); if (!m) return null; const recs = list('records').filter(r => allMoods(r).has(id)).sort((a, b) => b.added - a.added); let stop;
  const where = r => { const t = r.tracks.filter(t => t.moods.includes(id)).map(t => t.pos || t.title); return r.moods.includes(id) ? t.length ? `Whole record, also ${t.join(', ')}` : 'Whole record' : `Only ${t.length > 1 ? 'tracks' : 'track'} ${t.join(', ')}`; };
  const rows = globalThis.ROWS;
  return {
    keep: true,
    html: `<main class="page" style="gap:16px"><div class="head"><button type="button" class="ib" data-back aria-label="Back">${ic('back')}</button>${dot(m, 30)}<div class="col grow"><h1 class="cut">${esc(m.name)}</h1><span class="mut xs">${plural(recs.length, 'record')}</span></div></div>
    ${!recs.length ? '<div class="empty"><h2>No records here now</h2><p class="mut">Put this sticker on a record and it shows up here.</p></div>' : rows ? `<div>${recs.map(r => `<button type="button" class="li" data-go="/record/${esc(r.id)}">${small(r, 56)}<span class="col grow"><span class="b cut">${esc(r.title || 'Untitled')}</span><span class="mut sm cut">${esc(r.artist)}</span><span class="mut xs cut">${esc(where(r))}</span></span><span class="num mut">${r.tracks[0]?.bpm || ''}</span></button>`).join('')}</div>` : '<div class="grid"></div>'}</main>${tabs('Moods')}`,
    after: el => { fill(el); const g = $('.grid', el); if (g) stop = grid(g, recs, { small: true, tap: r => go('/record/' + r) }); }, leave: () => stop?.()
  };
}
let seed = null;
export function edit({ id }) {
  const old = id === 'new' ? null : S.moods.get(id); if (id !== 'new' && !old) return null;
  const m = old ? { ...old } : { id: uid(), name: seed?.[0] || '', color: seed?.[1] || suggest('').c, order: Math.max(-1, ...moods().map(x => x.order)) + 1 }, picked = !!(old || seed); seed = null; let own = picked;
  const sample = list('records').find(r => r.photo && old && r.moods.includes(old.id)) || list('records').find(r => r.photo);
  const cols = [...new Set([...COLS, m.color])];
  const paint = el => { $('#pv', el).innerHTML = dot({ ...m, name: m.name || 'Mood' }, 54); el.querySelectorAll('.cols button').forEach(b => { const on = b.dataset.v === m.color; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const s = suggest(m.name, m.id); $('#sg', el).innerHTML = `${dot({ id: 'sg', name: 'Suggested colour', color: s.c }, 24)}<span class="grow">${esc(s.text)}</span>`; $('#sg', el).dataset.v = s.c; };
  return {
    html: `<main class="page foot1" style="gap:20px">${head(old ? 'Edit mood' : 'New mood', true)}<div class="col" style="align-items:center;gap:12px"><div class="cw" style="width:170px">${cover(sample?.id || '')}<div class="stk" id="pv" style="left:12px;bottom:12px"></div></div><span class="mut sm">How it looks on a sleeve</span></div>
    ${field('Name', 'mn', m.name, 'maxlength="24" placeholder="Dreamy"')}<div class="lab">Sticker colour</div><div class="cols">${cols.map(c => `<button type="button" data-a="col" data-v="${esc(c)}" aria-label="${NAMES[COLS.indexOf(c)] || 'Current colour'}" style="background:${esc(c)}"></button>`).join('')}</div>
    <button type="button" class="card h" id="sg" data-a="use" style="align-items:center"></button>${old ? btn('Delete this mood', 'del', 'none', 'trash') : ''}</main><div class="foot">${btn('Save mood', 'save')}</div>`,
    after: el => { fill(el); paint(el); $('#mn', el).oninput = e => { m.name = e.target.value; if (!own) m.color = suggest(m.name, m.id).c; paint(el); }; },
    acts: {
      col: b => { own = true; m.color = b.dataset.v; paint($('#app')); }, use: b => { own = true; m.color = b.dataset.v; paint($('#app')); },
      save: async () => { m.name = m.name.trim(); if (!m.name) { $('#mn').focus(); return toast('Give the mood a name first.'); } if (moods().some(x => x.id !== m.id && norm(x.name) === norm(m.name))) return toast('You already have a mood with that name.'); await start(); await saveThing('moods', m); back('/moods'); },
      del: async () => { const n = list('records').filter(r => allMoods(r).has(m.id)).length; if (!await ask(`Delete ${esc(m.name)}?`, n ? `Its sticker comes off ${plural(n, 'record')}. The records stay.` : 'No records use it.', 'Delete it', true)) return; await deleteMood(m.id); back('/moods'); }
    }
  };
}
