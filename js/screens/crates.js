import { $, $$, here, view, esc, ic, ib, btn, head, tabs, field, openSheet, closeSheet, sheetHead, sheetState, today, gigDay, isTonight, dayName, plural, uid, ask, toast, li, showChip } from '../ui.js';
import { S, list, crateRecords, marksIn, saveThing, deleteThing, filtered, M, moods, matches } from '../store.js';
import { keyTag } from '../keyshow.js';
import { cover, small, dots, fill, grid } from '../covers.js';
import { go, back, render, fail } from '../app.js';
import { dragSort } from '../dragsort.js';
import { underVideo } from './mix.js';
import { lineLength, lengthOf, showLength, readLength, typeLength, total, findLengths } from '../length.js';
import { fresh, tidy, moodChips, toggleMood, filterSheet, isOn } from './shelf.js';

const recsOf = c => crateRecords(c).map(x => x.r), when = c => c.date ? dayName(c.date) : 'No date yet';
const fan = c => { const x = recsOf(c).slice(0, 3); return `<div class="fan">${(x.length ? x : [null]).map((r, k) => cover(r, `left:${k * 20}px;border-radius:5px`)).join('')}</div>`; };
const counts = c => `${plural(recsOf(c).length, 'record')}${marksIn(c) ? `, ${plural(marksIn(c), 'track')} marked` : ''}`;

/* Crates still to come: by date until you drag them into your own order (pos). One made after that has no place yet, so it comes first. */
const byDate = (a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1, place = c => Number.isFinite(c.pos) ? c.pos : -1;
const coming = () => { const t = gigDay(); return list('crates').filter(c => !c.date || c.date >= t).sort((a, b) => place(a) - place(b) || byDate(a, b)); };
async function setOrder(ids) { for (const [i, id] of ids.entries()) { const c = S.crates.get(id); if (c && c.pos !== i) await saveThing('crates', { ...c, pos: i }); } }
let editing = false;
function arrange(next, past) {
  const row = (c, move) => `<div class="oi ei ${move ? 'mv' : ''}" data-k="${esc(c.id)}"><button type="button" class="ib plain bin" data-a="del" data-v="${esc(c.id)}" aria-label="Delete ${esc(c.name)}">${ic('trash', 21)}</button><span class="col grow"><span class="b cut" style="font-size:15px">${esc(c.name)}</span><span class="mut cut" style="font-size:12px">${when(c)}, ${plural(recsOf(c).length, 'record')}</span></span><button type="button" class="ib plain mut" data-a="ed" data-v="${esc(c.id)}" aria-label="Name and date of ${esc(c.name)}">${ic('edit', 20)}</button>${move ? `<button type="button" class="ib plain grip mut" aria-label="Move ${esc(c.name)}. Use the arrow keys.">${ic('drag', 22)}</button>` : ''}</div>`;
  return {
    keep: true,
    html: `<main class="page">${head('Edit crates', false, '<button type="button" class="link" data-a="done">Done</button>')}${next.length > 1 ? '<p class="mut sm" style="margin-top:-6px">Drag to change the order. The first one is the big card.</p>' : ''}<div class="col" style="gap:8px" id="cl">${next.map(c => row(c, next.length > 1)).join('')}</div>${past.length ? `<h2 style="margin-top:6px">Past gigs</h2><div class="col" style="gap:8px">${past.map(c => row(c)).join('')}</div>` : ''}</main>${tabs('Crates')}`,
    after: el => { if (next.length > 1) dragSort($('#cl', el), '.mv', '.grip', ids => setOrder(ids).catch(fail), true); },
    leave: () => { if (here() !== '/crates') editing = false; },
    acts: {
      done: () => { editing = false; return render(); }, ed: b => editSheet(S.crates.get(b.dataset.v), render),
      del: async b => { const c = S.crates.get(b.dataset.v); if (c && await ask(`Delete ${esc(c.name)}?`, 'Your records stay on the shelf.', 'Delete it', true)) { await deleteThing('crates', c.id); return render(); } }
    }
  };
}

export function main() {
  const t = gigDay(), all = list('crates'), next = coming(), past = all.filter(c => c.date && c.date < t).sort((a, b) => a.date < b.date ? 1 : -1), hero = next[0]; if (!all.length) editing = false; if (editing) return arrange(next, past);
  const row = c => `<button type="button" class="row" style="width:100%;gap:16px" data-go="/crate/${esc(c.id)}">${fan(c)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(c.name)}</span><span class="mut sm">${when(c)}, ${plural(recsOf(c).length, 'record')}</span></span></button>`;
  return {
    keep: true,
    html: `<main class="page">${head('Crates', false, (all.length ? '<button type="button" class="link" data-a="edit">Edit</button>' : '') + ib('plus', 'New crate', 'data-a="new"'))}${hero ? `<button type="button" class="card l" style="border-radius:20px;gap:16px" data-go="/crate/${esc(hero.id)}"><span class="row"><span class="col grow"><span class="b">${isTonight(hero) ? 'Tonight' : hero.date ? 'Next, ' + when(hero) : 'Next'}</span><span class="fam" style="font-size:28px;overflow-wrap:anywhere">${esc(hero.name)}</span><span>${counts(hero)}</span></span>${ic('next')}</span>${recsOf(hero).length ? `<span class="four">${recsOf(hero).slice(0, 4).map(r => cover(r)).join('')}</span>` : ''}</button>` : `<div class="empty">${ic('crate', 56)}<h2 style="font-size:22px">Pack for a gig</h2><p class="mut lg">A crate holds the records you want to bring. Add as many as you like, then mark the tracks you plan to play.</p>${btn('New crate', 'new', '', 'plus', 'style="width:220px"')}</div>`}
    ${next.length > 1 ? `<h2 style="margin-top:6px">Coming up</h2>${next.slice(1).map(row).join('')}` : ''}${past.length ? `<h2 style="margin-top:6px">Past gigs</h2>${past.map(row).join('')}` : ''}</main>${tabs('Crates')}`,
    after: fill, acts: { edit: () => { editing = true; return render(); }, new: () => editSheet(null, c => go(`/crate/${c.id}/fill`)) }
  };
}

function editSheet(c, done) {
  openSheet(`${sheetHead(c ? 'Edit crate' : 'New crate')}${field('Name of the gig', 'cn', c?.name || '', 'maxlength="60" placeholder="Boat party"')}<div class="field"><label for="cd">Date</label><input class="in" type="date" id="cd" value="${esc(c ? c.date : today())}"></div>${btn(c ? 'Save' : 'Start packing', 'ok')}`, {
    ok: async () => { const name = $('#cn').value.trim(), date = $('#cd').value; if (!name) { $('#cn').focus(); return toast('Give the crate a name first.'); } const x = await saveThing('crates', { ...(c || { id: uid(), items: [], order: null, created: Date.now() }), name, date }); await closeSheet(); done(x); }
  });
}
export function crateSheet(rid) {
  const cs = coming();
  const put = async c => { if (!c.items.some(i => i.rid === rid)) { c.items = [...c.items, { rid, marks: [] }]; await saveThing('crates', c); } };
  if (!cs.length) return editSheet(null, async c => { await put(c); toast(`Added to ${c.name}`); });
  openSheet(`${sheetHead('Add to crate')}<div>${cs.map(c => { const on = c.items.some(i => i.rid === rid); return li('crate', esc(c.name), `${when(c)}, ${plural(recsOf(c).length, 'record')}`, `data-a="c" data-v="${esc(c.id)}"`, on ? `<span class="warn">${ic('check')}</span>` : `<span class="mut">${ic('plus', 20)}</span>`); }).join('')}</div>${btn('New crate', 'n', 'ghost')}`, {
    c: async b => { const c = S.crates.get(b.dataset.v), on = c.items.some(i => i.rid === rid); if (on) { c.items = c.items.filter(i => i.rid !== rid); if (c.order) c.order = c.order.filter(o => o.rid !== rid); await saveThing('crates', c); } else await put(c); await closeSheet(); toast(on ? `Taken out of ${c.name}` : `Added to ${c.name}`); },
    n: async () => { await closeSheet(); editSheet(null, async c => { await put(c); toast(`Added to ${c.name}`); }); }
  });
}

/* From the player: one track into a crate. The record comes along if it is not in there yet, and the track is marked.
   It waits loose under the running order, unless the order was still asking which track of this record to play. */
export function trackToCrate(rid, tid, player) {
  const r = S.records.get(rid), cs = coming, has = c => c.items.some(i => i.rid === rid && i.marks.includes(tid)); let done; if (!r) return;
  const put = async id => {
    const was = S.crates.get(id), c = structuredClone(was), it = c.items.find(i => i.rid === rid), t = r.tracks.find(x => x.id === tid), name = [t.pos, t.title].filter(Boolean).join(' ') || 'Track';
    if (it) it.marks = [...it.marks, tid]; else c.items = [...c.items, { rid, marks: [tid] }];
    c.order = remark(c.order, rid, tid); await saveThing('crates', c); if (sheetState.acts) await closeSheet();
    toast(`${name} is in ${c.name}`, 'Undo', async () => { const now = S.crates.get(id); if (!now) return; const i = now.items.find(x => x.rid === rid), n = structuredClone(now); if (!i) return; if (it) n.items.find(x => x.rid === rid).marks = i.marks.filter(x => x !== tid); else n.items = n.items.filter(x => x.rid !== rid); if (n.order) n.order = was.order?.some(o => o.rid === rid) ? remark(n.order, rid, tid, true) : n.order.filter(o => o.rid !== rid); await saveThing('crates', n); });
  };
  const html = () => `${sheetHead('Add to a crate')}<div class="row" style="gap:12px;margin-top:-6px">${small(r, 48)}<span class="col grow" style="gap:1px"><span class="b cut">${esc(r.title || 'Untitled')}</span><span class="mut s cut">${esc(r.artist)}</span></span></div>${r.tracks.length > 1 ? `<div class="chips slim" role="group" aria-label="Track to add">${r.tracks.map(t => `<button type="button" class="chip ${t.id === tid ? 'on' : ''}" aria-pressed="${t.id === tid}" data-a="tr" data-v="${esc(t.id)}"><span>${esc(`${t.pos} ${t.title}`.trim() || 'Untitled')}</span></button>`).join('')}</div>` : ''}
    <div id="tc">${cs().map(c => li('crate', esc(c.name), `${when(c)}, ${plural(recsOf(c).length, 'record')}`, `data-a="c" data-v="${esc(c.id)}"${has(c) ? ' aria-label="' + esc(c.name) + ', already has this track"' : ''}`, `<span style="color:var(--o)">${ic(has(c) ? 'check' : 'plus', 20)}</span>`)).join('') || '<p class="mut">You have no crates coming up yet.</p>'}</div>${btn('New crate', 'n', 'ghost')}`;
  const draw = s => { const x = $('.chips', s)?.scrollLeft; s.innerHTML = html(); if (x) $('.chips', s).scrollLeft = x; fill(s); };
  openSheet('', {
    tr: b => { tid = b.dataset.v; const s = $('.sheet'); draw(s); $('.chip.on', s)?.focus({ preventScroll: true }); },
    c: async b => { const c = S.crates.get(b.dataset.v); if (has(c)) return toast(`Already in ${c.name}`); b.disabled = true; await put(c.id); },
    n: async () => { await closeSheet(); editSheet(null, c => put(c.id)); }
  }, s => { s.setAttribute('aria-label', 'Add to a crate'); s.classList.add('tocrate'); done = underVideo(s, player); draw(s); showChip(s); }, () => done?.());
}

let CF = null;
export function fill_({ id }) {
  const c = S.crates.get(id); if (!c) return null; if (CF?.id !== id) CF = { ...fresh(), id }; tidy(CF); const { id: _, ...f } = CF; const recs = filtered(f); let stop; const n = () => plural(recsOf(c).length, 'record') + ' in the crate', inside = r => c.items.some(i => i.rid === r), match = r => matches(r).some(m => inside(m.r.id)), hint = () => c.items.some(i => matches(i.rid).some(m => !inside(m.r.id)));
  return {
    keep: true,
    html: `<main class="page foot1" style="gap:14px"><div class="stay">${head('Add to ' + esc(c.name), true, ib('filter', 'Filter', 'data-a="filter"', isOn(CF) ? 'on' : ''))}${moodChips(CF)}</div>${recs.length ? '<div class="grid"></div>' : `<div class="empty"><p class="mut lg">${S.records.size ? 'Nothing fits that filter.' : 'Your shelf is empty. Add some records first.'}</p></div>`}</main><div class="foot base"><div class="row"><span class="col grow"><span class="b" id="n" aria-live="polite">${n()}</span><span class="mut sm row" id="lg" style="gap:6px" ${hint() ? '' : 'hidden'}><span class="warn">${ic('pair', 16)}</span>mixes well with it</span></span>${btn('Done', 'done', '', '', 'style="width:130px"')}</div></div>`,
    after: el => { const g = $('.grid', el); if (g) stop = grid(g, recs, { picked: r => c.items.some(i => i.rid === r), match, tap: async (r, redraw) => { if (c.items.some(i => i.rid === r)) { c.items = c.items.filter(i => i.rid !== r); if (c.order) c.order = c.order.filter(o => o.rid !== r); } else c.items = [...c.items, { rid: r, marks: [] }]; redraw(r); for (const m of matches(r)) redraw(m.r.id); $('#lg').hidden = !hint(); $('#n').textContent = n(); await saveThing('crates', c); } }); }, leave: () => stop?.(),
    acts: { done: () => history.state?.d > 1 ? go('/crate/' + id, true) : go('/crate/' + id), mood: b => { toggleMood(CF, b.dataset.v); const x = $('.chips').scrollLeft; render().then(() => { $('.chips').scrollLeft = x; }); }, filter: () => filterSheet(CF, render) }
  };
}
export { fill_ as fill };

export function crate({ id }) {
  const c = S.crates.get(id); if (!c) return null; const xs = crateRecords(c), line = chart(inOrder(c), true);
  const row = ({ i, r }) => { const mk = r.tracks.filter(t => i.marks.includes(t.id)); return `<div class="row sep packed"><button type="button" class="row grow" data-go="/record/${esc(r.id)}">${small(r, 56)}<span class="col grow"><span class="b cut">${esc(r.title || 'Untitled')}</span>${mk.length ? mk.map(t => `<span class="row s"><span class="warn">${ic('star', 14)}</span><span class="cut">${esc(`${t.pos} ${t.title}`.trim())}</span>${t.bpm || t.key ? `<span class="num bk">${t.bpm || ''}${t.key ? ` <span class="mut">${esc(keyTag(t.key))}</span>` : ''}</span>` : ''}</span>`).join('') : `<span class="mut s cut">${esc(r.artist)}</span>`}</span>${dots(r.moods, 16, 3)}</button>${ib(mk.length ? 'star' : 'mark', mk.length ? 'Change marked tracks' : 'Mark a track', `data-a="mark" data-v="${esc(r.id)}" style="color:var(${mk.length ? '--o' : '--mut'});margin-right:-10px"`, 'plain')}</div>`; };
  const again = () => setTimeout(render, 40);
  const markSheet = rid => {
    const it = c.items.find(i => i.rid === rid), r = S.records.get(rid);
    const html = () => `${sheetHead(esc(r.title))}<p class="mut" style="margin-top:-8px">Mark the tracks you want to play.</p><div>${r.tracks.map(t => { const on = it.marks.includes(t.id); return `<button type="button" class="track" style="width:100%" aria-pressed="${on}" data-a="t" data-v="${esc(t.id)}"><span class="p">${esc(t.pos)}</span><span class="n">${esc(t.title || 'Untitled')}</span>${dots(t.moods)}<span class="bpm num bk">${t.bpm || ''}${t.key ? ` <span class="mut">${esc(keyTag(t.key))}</span>` : ''}</span><span style="color:var(${on ? '--o' : '--mut'})">${ic(on ? 'star' : 'mark')}</span></button>`; }).join('') || '<p class="mut">This record has no tracks yet.</p>'}</div><div class="row" style="gap:10px">${btn('Take out', 'out', 'ghost')}${btn('Done', 'ok')}</div>`;
    const acts = {
      t: async b => { const v = b.dataset.v, on = it.marks.includes(v); it.marks = on ? it.marks.filter(x => x !== v) : [...it.marks, v]; c.order = remark(c.order, rid, v, on); await saveThing('crates', c); openSheet(html(), acts, null, again); }, ok: () => closeSheet(),
      out: async () => { c.items = c.items.filter(i => i.rid !== rid); if (c.order) c.order = c.order.filter(o => o.rid !== rid); await saveThing('crates', c); await closeSheet(); }
    };
    openSheet(html(), acts, null, again);
  };
  return {
    keep: true, back: () => go('/crates', true),
    html: `<main class="page ${xs.length ? 'foot1' : ''}" style="gap:12px">${head(esc(c.name), true, ib('more', 'Crate options', 'data-a="opt"') + ib('plus', 'Add records', `data-go="/crate/${esc(id)}/fill"`))}<div class="tally"><span><b>${recsOf(c).length}</b> records</span><span><b>${marksIn(c)}</b> marked tracks</span><span class="mut">${isTonight(c) ? 'Tonight' : when(c)}</span></div>
    <div>${xs.map(row).join('') || `<div class="empty"><p class="mut lg">Nothing packed yet.</p>${btn('Add records', 'add', '', 'plus', 'style="width:220px"')}</div>`}</div></main>${xs.length ? `<div class="foot base">${line ? `<button type="button" class="line" data-a="ord" aria-label="See the running order">${line}</button>` : ''}${c.order?.length ? btn('See the running order', 'ord') : btn('Crate is ready', 'ready')}</div>` : tabs('Crates')}`,
    after: fill,
    acts: {
      add: () => go(`/crate/${id}/fill`), ready: () => go(`/crate/${id}/ready`), ord: () => go(`/crate/${id}/order`), mark: b => markSheet(b.dataset.v),
      opt: () => openSheet(`${sheetHead(esc(c.name))}<div>${li('edit', 'Name and date', '', 'data-a="e"', '')}${li('crate', 'Copy to a new crate', 'Reuse these records for another gig', 'data-a="c"', '')}${c.order?.length ? li('drag', 'Drop the running order', 'The records stay in the crate', 'data-a="o"', '') : ''}${li('trash', 'Delete this crate', 'The records stay on your shelf', 'data-a="d"', '')}</div>`, {
        e: async () => { await closeSheet(); editSheet(c, render); }, o: async () => { c.order = null; await saveThing('crates', c); await closeSheet(); render(); },
        c: async () => { await closeSheet(); const n = { ...structuredClone(c), id: uid(), name: c.name + ' again', date: '', created: Date.now() }; delete n.demo; delete n.pos; editSheet(n, x => go('/crate/' + x.id, true)); },
        d: async () => { await closeSheet(); if (await ask(`Delete ${esc(c.name)}?`, 'Your records stay on the shelf.', 'Delete it', true)) { await deleteThing('crates', id); go('/crates', true); } }
      })
    }
  };
}

/* Taking a star off never costs a record its place in the running order: it stays there as the whole record. */
function remark(order, rid, tid, off) {
  if (!order) return order;
  if (off) return order.filter(o => o.tid !== tid || !order.some(x => x !== o && x.rid === rid)).map(o => o.tid === tid ? { rid, tid: null } : o);
  const k = order.findIndex(o => o.rid === rid && !o.tid && !o.whole); return k < 0 ? order : order.map((o, i) => i === k ? { rid, tid } : o);
}

export function ready({ id }) {
  const c = S.crates.get(id); if (!c) return null; const x = recsOf(c), p = x.slice(0, 5), m = (p.length - 1) / 2;
  return {
    html: `<main class="full center" style="justify-content:center;gap:16px;align-items:center"><div class="pile" style="width:${132 + (p.length - 1) * 42}px">${p.map((r, k) => cover(r, `left:${k * 42}px;top:${Math.abs(k - m) * 11}px;transform:rotate(${(k - m) * 5}deg)`)).join('')}</div><h1 style="font-size:30px">Your crate is ready</h1><p class="mut lg">${plural(x.length, 'record is', 'records are')} packed for ${esc(c.name)}. Want to plan the order you play them in?</p><div class="col" style="gap:10px;width:100%;margin-top:18px">${btn('Plan a running order', 'y')}${btn('Keep it loose', 'n', 'ghost')}</div><p class="mut sm">You can change this at any time.</p></main>`,
    after: fill, acts: { y: async () => { if (!c.order?.length) { const mk = crateRecords(c).flatMap(({ i }) => i.marks.map(t => ({ rid: i.rid, tid: t }))); c.order = mk.length ? mk : c.items.map(i => entry(i.rid)); await saveThing('crates', c); } go(`/crate/${id}/order`, true); }, n: () => back('/crate/' + id) }
  };
}

/* One line of a running order: a track, a whole record if the person chose that (whole), or a record still waiting for its track. */
const info = o => { const r = S.records.get(o.rid), t = r.tracks.find(x => x.id === o.tid); return { r, t, ask: !t && !o.whole && r.tracks.length > 0, bpm: (t || r.tracks.find(x => x.bpm))?.bpm, key: (t || r.tracks.find(x => x.bpm))?.key, moods: t?.moods.length ? t.moods : r.moods }; };
const entry = (rid, tid = null) => { const t = S.records.get(rid)?.tracks || []; return { rid, tid: tid || (t.length === 1 ? t[0].id : null) }; };
const inOrder = c => (c.order || []).filter(o => S.records.has(o.rid));
function chart(O, mini) {
  const p = O.map(info).map((x, i) => ({ ...x, i })).filter(x => x.bpm); if (p.length < 2) return mini || p.length || !O.length ? '' : `<p class="mut sm">Add BPM to your tracks to see how the set moves.</p>`;
  const lo = Math.min(...p.map(x => x.bpm)), hi = Math.max(...p.map(x => x.bpm)), H = mini ? 52 : 74, X = i => 14 + i * 326 / Math.max(1, O.length - 1), Y = b => hi === lo ? H / 2 : H - 14 - (b - lo) / (hi - lo) * (H - 28), many = p.length > 16;
  const svg = `<svg role="img" aria-label="BPM from ${p[0].bpm} at the start to ${p.at(-1).bpm} at the end" width="100%" viewBox="0 0 354 ${H}" style="display:block"><path d="M${p.map(x => `${X(x.i).toFixed(1)} ${Y(x.bpm).toFixed(1)}`).join('L')}" fill="none" stroke="var(--ink)" stroke-width="${mini ? 2.5 : 3}" stroke-linejoin="round"/>${p.map(x => `<circle cx="${X(x.i).toFixed(1)}" cy="${Y(x.bpm).toFixed(1)}" r="${many ? 5 : mini ? 6.5 : 8}" fill="${esc(M(x.moods)[0]?.color || '#c2bbb7')}" stroke="var(${mini ? '--sf' : '--bg'})" stroke-width="${mini ? 2.5 : 3}"/>`).join('')}</svg>`;
  return mini ? svg : `${svg}<div class="row mut xs num" style="justify-content:space-between;margin-top:-4px"><span>${lo} BPM slowest</span><span>${hi} fastest</span></div>`;
}

export function order({ id }) {
  const c = S.crates.get(id); if (!c) return null;
  let O = inOrder(c).map(o => ({ ...o })), gone = false;
  const lengthLine = o => { const { r, t, ask: wait } = info(o); return wait ? { s: 0, gap: true } : lineLength(r, t, true); };
  const sumUp = () => { const x = total(O.map(lengthLine)), n = O.filter(o => info(o).t).length, m = O.length - n; return `<span class="fam">${x.text}</span><span class="mut sm">${x.gaps ? `${x.gaps} without a length` : [n && plural(n, 'track'), m && plural(m, 'record')].filter(Boolean).join(', ')}</span>`; };
  const item = (o, k) => { const { r, t, bpm, key, ask: wait } = info(o), none = !wait && lengthLine(o).gap, n = t?.title || r.title || 'Untitled'; return `<div class="oi" data-k="${k}"><span class="no num">${k + 1}</span><button type="button" class="row grow" data-a="it" data-v="${k}">${small(r, 48)}<span class="col grow"><span class="b cut">${esc(n)}</span><span class="mut cut s">${none ? '<span class="warn nolen">No length</span>' : ''}${t ? esc([t.pos, r.title].filter(Boolean).join(', ')) : wait ? 'No track yet' : esc(r.artist)}</span></span>${wait ? '<span class="which">Which track?</span>' : `<span class="num two-up">${bpm ? `<span>${bpm}</span>` : ''}${key ? `<span class="mut">${esc(keyTag(key))}</span>` : ''}</span>`}</button><button type="button" class="ib plain grip mut" aria-label="Move ${esc(n)}. Use the arrow keys." data-g="${k}">${ic('drag')}</button></div>`; };
  /* a marked track that is not in the order yet waits below, also when another track of its record is already in */
  const loose = () => crateRecords(c).flatMap(({ i, r }) => { const mine = O.filter(o => o.rid === r.id), mk = r.tracks.filter(t => i.marks.includes(t.id)); return mk.length ? mine.some(o => o.whole) ? [] : mk.filter(t => !mine.some(o => o.tid === t.id)).map(t => ({ r, t })) : mine.length ? [] : [{ r }]; });
  const body = () => { const l = loose(); return `<div id="ch">${chart(O)}</div><div class="ord">${O.map(item).join('')}</div>${l.length ? `<h2 style="margin-top:10px">Still loose in the crate</h2><div class="loose">${l.map(({ r, t }) => `<button type="button" class="row sep" data-a="in" data-v="${esc(r.id)}" data-t="${esc(t?.id || '')}">${small(r, 44)}<span class="col grow"><span class="b cut">${esc(t?.title || r.title || 'Untitled')}</span><span class="mut cut s">${t ? esc([t.pos, r.title].filter(Boolean).join(', ')) : esc(r.artist)}</span></span><span class="mut">${ic('plus', 20)}</span></button>`).join('')}</div>` : ''}`; };
  const paint = () => { const b = $('#bd'); b.innerHTML = body(); fill(b); $('#sum').innerHTML = O.length ? sumUp() : ''; }, move = (a, b) => { if (b < 0 || b >= O.length || a === b) return; O.splice(b, 0, O.splice(a, 1)[0]); save(); paint(); };
  /* every change is kept at once, so closing Crate halfway loses nothing */
  const save = () => { const now = S.crates.get(id); if (!now) return; now.order = O.map(o => ({ ...o })); return saveThing('crates', now); };
  return {
    html: `<main class="page foot1" style="gap:12px">${head('Running order', true)}<div id="bd" class="col" style="gap:9px">${body()}</div></main><div class="foot"><div class="row"><span class="col grow sum" id="sum" role="status">${O.length ? sumUp() : ''}</span>${btn('Save order', 'save')}</div></div>`,
    leave: () => { gone = true; },
    after: el => {
      findLengths(O.map(o => o.rid), () => !gone, () => { if (!$('.oi.drag')) paint(); }).catch(() => { });
      fill(el); const bd = $('#bd', el);
      bd.onkeydown = e => { const g = e.target.closest('[data-g]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); const k = +g.dataset.g, to = k + (e.key === 'ArrowUp' ? -1 : 1); move(k, to); $(`[data-g="${Math.max(0, Math.min(O.length - 1, to))}"]`)?.focus(); };
      bd.onpointerdown = e => {
        const g = e.target.closest('[data-g]'); if (!g) return; e.preventDefault(); const k = +g.dataset.g, els = $$('.oi', bd), me = els[k], h = els.length > 1 ? els[1].offsetTop - els[0].offsetTop : 81, sc = view(), y0 = e.clientY + sc.scrollTop; let to = k, cy = e.clientY, raf;
        g.setPointerCapture(e.pointerId); me.classList.add('drag');
        const upd = () => { const dy = Math.max(-k * h, Math.min((O.length - 1 - k) * h, cy + sc.scrollTop - y0)); /* never past the ends, or the page grows and scrolls away */ me.style.transform = `translate(6px,${dy}px)`; to = Math.max(0, Math.min(O.length - 1, k + Math.round(dy / h))); els.forEach((x, i) => { if (i !== k) x.style.transform = i > k && i <= to ? `translateY(${-h}px)` : i < k && i >= to ? `translateY(${h}px)` : ''; }); };
        const tick = () => { const s = cy < 110 && to > 0 ? -9 : cy > innerHeight - 170 && to < O.length - 1 ? 9 : 0; if (s) { sc.scrollTop += s; upd(); } raf = requestAnimationFrame(tick); }; tick();
        g.onpointermove = x => { cy = x.clientY; upd(); }; g.onpointerup = g.onpointercancel = x => { cancelAnimationFrame(raf); g.onpointermove = g.onpointerup = g.onpointercancel = null; if (x.type === 'pointercancel' || to === k) paint(); else move(k, to); };
      };
    },
    acts: {
      save: async () => { await save(); toast('Order saved'); back('/crate/' + id); },
      in: b => { O.push(entry(b.dataset.v, b.dataset.t)); save(); paint(); },
      it: b => {
        const k = +b.dataset.v, { r, t } = info(O[k]);
        openSheet(`${sheetHead(esc(t?.title || r.title))}<div class="lab">Which track?</div><div class="wrap">${[{ id: '', pos: '', title: 'Whole record' }, ...r.tracks].map(x => `<button type="button" class="chip ${(x.id ? O[k].tid === x.id : !O[k].tid && !info(O[k]).ask) ? 'on' : ''}" data-a="t" data-v="${esc(x.id)}"><span>${esc(`${x.pos} ${x.title}`.trim())}</span></button>`).join('')}</div>${t ? `<div class="row lenbox">${field('Length, like 6:12', 'tl', showLength(lengthOf(r, t)), 'inputmode="numeric" maxlength="5" placeholder="6:12" enterkeyhint="done"')}${btn('Save', 'len')}</div>` : ''}<div class="row" style="gap:10px">${btn('Open record', 'open', 'ghost')}${btn('Take out of order', 'x', 'ghost')}</div>`, {
          t: async y => { O[k] = y.dataset.v ? { rid: r.id, tid: y.dataset.v } : { rid: r.id, tid: null, whole: true }; save(); await closeSheet(); paint(); }, len: async () => { const s = readLength($('#tl').value); if (s === null) { $('#tl').focus(); return toast('Type the length as minutes and seconds, like 6:12.'); } await typeLength(r.id, t.id, s); await closeSheet(); paint(); }, x: async () => { O.splice(k, 1); save(); await closeSheet(); paint(); }, open: async () => { await closeSheet(); go('/record/' + r.id); }
        });
      }
    }
  };
}
