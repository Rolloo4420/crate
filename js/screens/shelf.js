import { $, $$, view, esc, ic, dot, fmt, plural, logo, ib, tabs, btn, goBtn, seg, openSheet, closeSheet, sheetHead, bar } from '../ui.js';
import { S, moods, filtered, search, BPM, shelves, shelfRecords, setting, list, allMoods, shelfColor } from '../store.js';
import { grid, small, dots, fill } from '../covers.js';
import { go, render } from '../app.js';
import { hasDraft, needsInfo, fromShelf } from './add.js';
import * as pile from '../pile.js';

export const fresh = () => ({ moods: [], lo: BPM[0], hi: BPM[1], sort: 'new' });
let F = fresh(); export const isOn = f => f.moods.length || f.lo > BPM[0] || f.hi < BPM[1];
/* A mood that was deleted must not keep hiding records. */
export const tidy = f => { f.moods = f.moods.filter(m => S.moods.has(m)); return f; };
export const resetFilter = () => { F = fresh(); };

/* az: the shelf shows its tabs from A to Z, whatever order was chosen on the Moods page */
export const moodChips = (f, az) => `<div class="chips slim" role="group" aria-label="Mood"><button type="button" class="chip ${f.moods.length ? '' : 'on'}" data-a="mood" data-v="" aria-pressed="${!f.moods.length}">All</button>${(az ? moods().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })) : moods()).map(m => { const on = f.moods.includes(m.id); return `<button type="button" class="chip ${on ? 'on' : ''}" data-a="mood" data-v="${esc(m.id)}" aria-pressed="${on}">${dot(m, 13)}<span>${esc(m.name)}</span></button>`; }).join('')}</div>`;
export const toggleMood = (f, v) => { f.moods = !v ? [] : f.moods.includes(v) ? f.moods.filter(x => x !== v) : f.moods.length === 1 ? [v] : [...f.moods, v]; };

/* mood, BPM and sort, used on the shelf and while filling a crate */
export function filterSheet(f, done, shelf) {
  let g = structuredClone(f);
  const count = () => filtered(g, shelf).length, label = () => `Show ${plural(count(), 'record')}`;
  const pct = v => (v - BPM[0]) / (BPM[1] - BPM[0]) * 100, all = () => g.lo <= BPM[0] && g.hi >= BPM[1] ? 'Any' : `${g.lo} to ${g.hi}`;
  const html = () => `${sheetHead('Filter')}<div class="lab">Mood</div><div class="wrap">${moods().map(m => { const on = g.moods.includes(m.id); return `<button type="button" class="chip ${on ? 'on' : ''}" data-a="m" data-v="${esc(m.id)}" aria-pressed="${on}">${dot(m, 17)}<span>${esc(m.name)}</span></button>`; }).join('')}</div>
  <div class="row"><span class="lab grow">BPM</span><span class="b num" id="bp">${all()}</span></div>
  <div class="rng"><div class="ln"></div><div class="fl" id="fl"></div><input type="range" aria-label="Lowest BPM" id="lo" min="${BPM[0]}" max="${BPM[1]}" value="${g.lo}"><input type="range" aria-label="Highest BPM" id="hi" min="${BPM[0]}" max="${BPM[1]}" value="${g.hi}"></div>
  <div class="lab">Sort by</div>${seg([['new', 'Newest'], ['title', 'Title'], ['artist', 'Artist']], g.sort, 'sort')}
  <div class="row" style="gap:10px">${btn('Clear', 'clear', 'ghost', '', 'style="flex:1"')}${btn(label(), 'show', '', '', 'style="flex:2" id="show"')}</div>`;
  const acts = {
    m: b => { const v = b.dataset.v; g.moods = g.moods.includes(v) ? g.moods.filter(x => x !== v) : [...g.moods, v]; again(); }, sort: b => { g.sort = b.dataset.v; again(); }, clear: () => { g = { ...fresh(), sort: g.sort }; again(); },
    show: async () => { await closeSheet(); Object.assign(f, g); done(); }
  };
  const wire = s => {
    const lo = $('#lo', s), hi = $('#hi', s), up = () => { $('#bp', s).textContent = all(); $('#fl', s).style.cssText = `left:${pct(g.lo)}%;width:${pct(g.hi) - pct(g.lo)}%`; $('#show span', s).textContent = label(); };
    lo.oninput = () => { g.lo = Math.min(+lo.value, g.hi - 1); lo.value = g.lo; up(); }; hi.oninput = () => { g.hi = Math.max(+hi.value, g.lo + 1); hi.value = g.hi; up(); }; up();
  };
  const again = () => { const y = $('.sheet').scrollTop; openSheet(html(), acts, wire); $('.sheet').scrollTop = y; };
  openSheet(html(), acts, wire);
}

export function main() {
  tidy(F); const shelf = S.shelves.get(S.set.shelf) || null, recs = filtered(F, shelf?.id), all = S.records.size, on = isOn(F);
  const count = shelf || on ? `${shelf ? esc(shelf.name) + ', ' : ''}${plural(recs.length, 'record')}` : plural(all, 'record');
  let stop;
  const empty = !all ? `<div class="empty"><div style="width:170px;opacity:.9">${logo(170, 38)}</div><h2 style="font-size:24px;margin-top:10px">Your shelf is empty</h2><p class="mut lg">Take a picture of your first record to start it.</p><div style="width:260px;display:flex;flex-direction:column;gap:10px;margin-top:8px">${btn('Add a record', 'add', '', 'plus')}${goBtn('Bring in my Discogs collection', '/discogs', 'none')}</div></div>`
    : `<div class="empty"><h2>Nothing fits that filter</h2><p class="mut">${on ? 'Try another mood or a wider BPM range.' : 'This shelf has no records yet.'}</p>${on ? btn('Clear the filter', 'clear', 'ghost s', '', 'style="width:auto"') : ''}</div>`;
  return {
    keep: true, tab: 'Shelf',
    html: `<main class="page" style="gap:14px"><div class="stay"><div class="row"><div class="row grow" style="gap:11px">${logo(46, 11)}<div class="col grow"><h1 style="font-size:28px">Crate</h1>${S.shelves.size ? `<button type="button" class="mut xs row" style="gap:4px;margin:-6px 0;padding:6px 0" data-a="shelves"><span class="cut">${count}</span>${ic('down', 14)}</button>` : `<span class="mut xs">${count}</span>`}</div></div>${ib('search', 'Search', 'data-go="/search"')}${ib('filter', on ? 'Filter, on' : 'Filter', 'data-a="filter"', on ? 'on' : '')}</div>${all ? moodChips(F, true) : ''}</div>
    ${hasDraft() ? `<button type="button" class="card h" style="align-items:center" data-a="draft">${ic('edit')}<span class="grow b">Finish the record you were adding</span>${ic('next', 18)}</button>` : ''}
    ${pile.count() ? `<button type="button" class="card h" style="align-items:center" data-a="pile">${ic('photo')}<span class="grow b">${plural(pile.count(), 'photo')} waiting to be saved</span>${ic('next', 18)}</button>` : ''}
    ${needsInfo().length ? `<button type="button" class="card h" style="align-items:center;padding:12px 16px" data-go="/needs"><span class="cnt num">${fmt(needsInfo().length)}</span><span class="grow b">Needs info</span>${ic('next', 18)}</button>` : ''}
    ${recs.length ? '<div class="grid"></div>' : empty}</main>${tabs('Shelf')}`,
    after: el => { const g = $('.grid', el); if (g) stop = grid(g, recs, { small: true, tap: id => go('/record/' + id) }); }, leave: () => stop?.(),
    acts: {
      add: () => go('/add'), pile: () => { fromShelf(); go('/add/photos'); }, draft: () => go(hasDraft()), clear: () => { F = { ...fresh(), sort: F.sort }; render(); }, mood: b => { toggleMood(F, b.dataset.v); const x = $('.chips').scrollLeft; render().then(() => { $('.chips').scrollLeft = x; }); }, filter: () => filterSheet(F, render, shelf?.id),
      shelves: () => openSheet(`${sheetHead('Shelves')}<div>${[{ id: '', name: 'All records', n: all }, ...shelves().map(s => ({ ...s, n: shelfRecords(s.id).length }))].map(s => `<button type="button" class="li" data-a="pick" data-v="${esc(s.id)}">${s.color ? `<span style="width:16px;height:16px;border-radius:50%;background:${esc(shelfColor(s))}"></span>` : ic('shelf', 18)}<span class="grow b">${esc(s.name)}${s.packed ? ' <span class="mut sm">packed away</span>' : ''}</span><span class="mut num">${fmt(s.n)}</span>${(S.set.shelf || '') === s.id ? `<span class="warn">${ic('check', 20)}</span>` : ''}</button>`).join('')}</div>`,
        { pick: async b => { await setting({ shelf: b.dataset.v || null }); await closeSheet(); view().scrollTop = 0; render(); } })
    }
  };
}

let q = '';
export function searchScreen() {
  const results = () => {
    if (!q.trim()) return `<p class="mut">Find a record or track by title, artist, label or catalogue number.</p>`;
    const { recs, tracks } = search(q), away = recs.concat(tracks.map(x => x.r)).find(r => S.shelves.get(r.shelf)?.packed && r.loc === 'away');
    if (!recs.length && !tracks.length) return `<div class="empty"><h2>No match for “${esc(q)}”</h2><p class="mut">Check the spelling, or try fewer words.</p></div>`;
    const row = (r, sub, m, to) => `<button type="button" class="row" style="width:100%" data-go="${to}">${small(r)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(r.title || 'Untitled')}</span><span class="mut sm cut">${sub}</span></span>${dots(m, 16)}</button>`;
    return `${recs.length ? `<h2>Records</h2>${recs.slice(0, 40).map(r => row(r, esc([r.artist, r.year].filter(Boolean).join(', ')), r.moods, '/record/' + r.id)).join('')}${recs.length > 40 ? `<p class="mut sm">${fmt(recs.length - 40)} more. Add a word to narrow it down.</p>` : ''}` : ''}
    ${tracks.length ? `<h2 style="margin-top:8px">Tracks</h2>${tracks.slice(0, 60).map(({ r, t }) => row(r, esc(`${t.pos} ${t.title}, ${r.artist}`), t.moods, '/record/' + r.id)).join('')}${tracks.length > 60 ? `<p class="mut sm">${fmt(tracks.length - 60)} more tracks.</p>` : ''}` : ''}
    ${away ? `<div class="card h">${ic('box')}<div class="col grow"><span class="b">${esc(away.title)} is packed away</span><span class="mut sm">You can still add it to a crate. Its sharp photo is in your backup.</span></div></div>` : ''}`;
  };
  return {
    keep: true, html: `<main class="page" style="gap:18px"><div class="stay" style="flex-direction:row;align-items:center;gap:10px"><input class="in search grow" type="search" enterkeyhint="search" aria-label="Search records and tracks" placeholder="Search" value="${esc(q)}">${ib('x', 'Close search', 'data-a="x"')}</div><div id="res" class="col" style="gap:14px">${results()}</div></main>${tabs('Shelf')}`,
    after: el => { const i = $('input', el), r = $('#res', el); fill(r); let t; i.oninput = () => { q = i.value; clearTimeout(t); t = setTimeout(() => { r.innerHTML = results(); fill(r); }, S.records.size > 3000 ? 160 : 40); }; if (!q) i.focus(); },
    acts: { x: () => { q = ''; go('/', true); } }
  };
}
