import { $, $$, view, esc, ic, ib, btn, head, tabs, field, openSheet, closeSheet, sheetHead, today, gigDay, isTonight, dayName, plural, uid, ask, toast, li } from '../ui.js';
import { S, list, crateRecords, marksIn, saveThing, deleteThing, filtered, M, moods, matches } from '../store.js';
import { cover, small, dots, fill, grid } from '../covers.js';
import { go, back, render } from '../app.js';
import { fresh, tidy, moodChips, toggleMood, filterSheet, isOn } from './shelf.js';

const recsOf = c => crateRecords(c).map(x => x.r), when = c => c.date ? dayName(c.date) : 'No date yet';
const fan = c => { const x = recsOf(c).slice(0, 3); return `<div class="fan">${(x.length ? x : [null]).map((r, k) => cover(r, `left:${k * 20}px;border-radius:5px`)).join('')}</div>`; };
const counts = c => `${plural(recsOf(c).length, 'record')}${marksIn(c) ? `, ${plural(marksIn(c), 'track')} marked` : ''}`;

export function main() {
  const t = gigDay(), all = list('crates'), next = all.filter(c => !c.date || c.date >= t).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1), past = all.filter(c => c.date && c.date < t).sort((a, b) => a.date < b.date ? 1 : -1), hero = next[0];
  const row = c => `<button type="button" class="row" style="width:100%;gap:16px" data-go="/crate/${esc(c.id)}">${fan(c)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(c.name)}</span><span class="mut sm">${when(c)}, ${plural(recsOf(c).length, 'record')}</span></span></button>`;
  return {
    keep: true,
    html: `<main class="page">${head('Crates', false, ib('plus', 'New crate', 'data-a="new"'))}${hero ? `<button type="button" class="card l" style="border-radius:20px;gap:16px" data-go="/crate/${esc(hero.id)}"><span class="row"><span class="col grow"><span class="b">${isTonight(hero) ? 'Tonight' : hero.date ? 'Next, ' + when(hero) : 'Next'}</span><span class="fam" style="font-size:28px;overflow-wrap:anywhere">${esc(hero.name)}</span><span>${counts(hero)}</span></span>${ic('next')}</span>${recsOf(hero).length ? `<span class="four">${recsOf(hero).slice(0, 4).map(r => cover(r)).join('')}</span>` : ''}</button>` : `<div class="empty">${ic('crate', 56)}<h2 style="font-size:22px">Pack for a gig</h2><p class="mut lg">A crate holds the records you want to bring. Add as many as you like, then mark the tracks you plan to play.</p>${btn('New crate', 'new', '', 'plus', 'style="width:220px"')}</div>`}
    ${next.length > 1 ? `<h2 style="margin-top:6px">Coming up</h2>${next.slice(1).map(row).join('')}` : ''}${past.length ? `<h2 style="margin-top:6px">Past gigs</h2>${past.map(row).join('')}` : ''}</main>${tabs('Crates')}`,
    after: fill, acts: { new: () => editSheet(null, c => go(`/crate/${c.id}/fill`)) }
  };
}

function editSheet(c, done) {
  openSheet(`${sheetHead(c ? 'Edit crate' : 'New crate')}${field('Name of the gig', 'cn', c?.name || '', 'maxlength="60" placeholder="Boat party"')}<div class="field"><label for="cd">Date</label><input class="in" type="date" id="cd" value="${esc(c ? c.date : today())}"></div>${btn(c ? 'Save' : 'Start packing', 'ok')}`, {
    ok: async () => { const name = $('#cn').value.trim(), date = $('#cd').value; if (!name) { $('#cn').focus(); return toast('Give the crate a name first.'); } const x = await saveThing('crates', { ...(c || { id: uid(), items: [], order: null, created: Date.now() }), name, date }); await closeSheet(); done(x); }
  });
}
export function crateSheet(rid) {
  const t = gigDay(), cs = list('crates').filter(c => !c.date || c.date >= t).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
  const put = async c => { if (!c.items.some(i => i.rid === rid)) { c.items = [...c.items, { rid, marks: [] }]; await saveThing('crates', c); } };
  if (!cs.length) return editSheet(null, async c => { await put(c); toast(`Added to ${c.name}`); });
  openSheet(`${sheetHead('Add to crate')}<div>${cs.map(c => { const on = c.items.some(i => i.rid === rid); return li('crate', esc(c.name), `${when(c)}, ${plural(recsOf(c).length, 'record')}`, `data-a="c" data-v="${esc(c.id)}"`, on ? `<span class="warn">${ic('check')}</span>` : `<span class="mut">${ic('plus', 20)}</span>`); }).join('')}</div>${btn('New crate', 'n', 'ghost')}`, {
    c: async b => { const c = S.crates.get(b.dataset.v), on = c.items.some(i => i.rid === rid); if (on) { c.items = c.items.filter(i => i.rid !== rid); if (c.order) c.order = c.order.filter(o => o.rid !== rid); await saveThing('crates', c); } else await put(c); await closeSheet(); toast(on ? `Taken out of ${c.name}` : `Added to ${c.name}`); },
    n: async () => { await closeSheet(); editSheet(null, async c => { await put(c); toast(`Added to ${c.name}`); }); }
  });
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
  const c = S.crates.get(id); if (!c) return null; const xs = crateRecords(c);
  const row = ({ i, r }) => { const mk = r.tracks.filter(t => i.marks.includes(t.id)); return `<div class="row sep" style="min-height:76px"><button type="button" class="row grow" style="padding:9px 0" data-go="/record/${esc(r.id)}">${small(r, 56)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(r.title || 'Untitled')}</span>${mk.length ? `<span class="row sm" style="gap:6px"><span class="warn">${ic('star', 14)}</span><span class="cut">${esc(mk.map(t => `${t.pos} ${t.title}`).join(', '))}</span></span>` : `<span class="mut sm cut">${esc(r.artist)}</span>`}</span>${dots(r.moods, 16, 3)}</button>${ib(mk.length ? 'star' : 'mark', mk.length ? 'Change marked tracks' : 'Mark a track', `data-a="mark" data-v="${esc(r.id)}" style="color:var(${mk.length ? '--o' : '--mut'});margin-right:-10px"`, 'plain')}</div>`; };
  const again = () => setTimeout(render, 40);
  const markSheet = rid => {
    const it = c.items.find(i => i.rid === rid), r = S.records.get(rid);
    const html = () => `${sheetHead(esc(r.title))}<p class="mut" style="margin-top:-8px">Mark the tracks you want to play.</p><div>${r.tracks.map(t => { const on = it.marks.includes(t.id); return `<button type="button" class="track" style="width:100%" aria-pressed="${on}" data-a="t" data-v="${esc(t.id)}"><span class="p">${esc(t.pos)}</span><span class="n">${esc(t.title || 'Untitled')}</span>${dots(t.moods)}<span class="bpm num">${t.bpm || ''}</span><span style="color:var(${on ? '--o' : '--mut'})">${ic(on ? 'star' : 'mark')}</span></button>`; }).join('') || '<p class="mut">This record has no tracks yet.</p>'}</div><div class="row" style="gap:10px">${btn('Take out', 'out', 'ghost')}${btn('Done', 'ok')}</div>`;
    const acts = {
      t: async b => { const v = b.dataset.v, on = it.marks.includes(v); it.marks = on ? it.marks.filter(x => x !== v) : [...it.marks, v]; c.order = remark(c.order, rid, v, on); await saveThing('crates', c); openSheet(html(), acts, null, again); }, ok: () => closeSheet(),
      out: async () => { c.items = c.items.filter(i => i.rid !== rid); if (c.order) c.order = c.order.filter(o => o.rid !== rid); await saveThing('crates', c); await closeSheet(); }
    };
    openSheet(html(), acts, null, again);
  };
  return {
    keep: true, back: () => go('/crates', true),
    html: `<main class="page ${xs.length ? 'foot1' : ''}" style="gap:12px">${head(esc(c.name), true, ib('more', 'Crate options', 'data-a="opt"') + ib('plus', 'Add records', `data-go="/crate/${esc(id)}/fill"`))}<div class="row" style="gap:18px;font-size:16px"><span><b>${recsOf(c).length}</b> records</span><span><b>${marksIn(c)}</b> marked tracks</span><span class="mut grow" style="text-align:right">${isTonight(c) ? 'Tonight' : when(c)}</span></div>
    <div>${xs.map(row).join('') || `<div class="empty"><p class="mut lg">Nothing packed yet.</p>${btn('Add records', 'add', '', 'plus', 'style="width:220px"')}</div>`}</div></main>${xs.length ? `<div class="foot base">${c.order?.length ? btn('See the running order', 'ord') : btn('Crate is ready', 'ready')}</div>` : tabs('Crates')}`,
    after: fill,
    acts: {
      add: () => go(`/crate/${id}/fill`), ready: () => go(`/crate/${id}/ready`), ord: () => go(`/crate/${id}/order`), mark: b => markSheet(b.dataset.v),
      opt: () => openSheet(`${sheetHead(esc(c.name))}<div>${li('edit', 'Name and date', '', 'data-a="e"', '')}${li('crate', 'Copy to a new crate', 'Reuse these records for another gig', 'data-a="c"', '')}${c.order?.length ? li('drag', 'Drop the running order', 'The records stay in the crate', 'data-a="o"', '') : ''}${li('trash', 'Delete this crate', 'The records stay on your shelf', 'data-a="d"', '')}</div>`, {
        e: async () => { await closeSheet(); editSheet(c, render); }, o: async () => { c.order = null; await saveThing('crates', c); await closeSheet(); render(); },
        c: async () => { await closeSheet(); const n = { ...structuredClone(c), id: uid(), name: c.name + ' again', date: '', created: Date.now() }; delete n.demo; editSheet(n, x => go('/crate/' + x.id, true)); },
        d: async () => { await closeSheet(); if (await ask(`Delete ${esc(c.name)}?`, 'Your records stay on the shelf.', 'Delete it', true)) { await deleteThing('crates', id); go('/crates', true); } }
      })
    }
  };
}

/* Taking a star off never costs a record its place in the running order: it stays there as the whole record. */
function remark(order, rid, tid, off) {
  if (!order) return order;
  if (off) return order.filter(o => o.tid !== tid || !order.some(x => x !== o && x.rid === rid)).map(o => o.tid === tid ? { rid, tid: null } : o);
  const k = order.findIndex(o => o.rid === rid && !o.tid); return k < 0 ? order : order.map((o, i) => i === k ? { rid, tid } : o);
}

export function ready({ id }) {
  const c = S.crates.get(id); if (!c) return null; const x = recsOf(c), p = x.slice(0, 5), m = (p.length - 1) / 2;
  return {
    html: `<main class="full center" style="justify-content:center;gap:16px;align-items:center"><div class="pile" style="width:${132 + (p.length - 1) * 42}px">${p.map((r, k) => cover(r, `left:${k * 42}px;top:${Math.abs(k - m) * 11}px;transform:rotate(${(k - m) * 5}deg)`)).join('')}</div><h1 style="font-size:30px">Your crate is ready</h1><p class="mut lg">${plural(x.length, 'record is', 'records are')} packed for ${esc(c.name)}. Want to plan the order you play them in?</p><div class="col" style="gap:10px;width:100%;margin-top:18px">${btn('Plan a running order', 'y')}${btn('Keep it loose', 'n', 'ghost')}</div><p class="mut sm">You can change this at any time.</p></main>`,
    after: fill, acts: { y: async () => { if (!c.order?.length) { const mk = crateRecords(c).flatMap(({ i }) => i.marks.map(t => ({ rid: i.rid, tid: t }))); c.order = mk.length ? mk : c.items.map(i => ({ rid: i.rid, tid: null })); await saveThing('crates', c); } go(`/crate/${id}/order`, true); }, n: () => back('/crate/' + id) }
  };
}

export function order({ id }) {
  const c = S.crates.get(id); if (!c) return null;
  const ok = (c.order || []).filter(o => S.records.has(o.rid)); let O = ok.map(o => ({ ...o }));
  const info = o => { const r = S.records.get(o.rid), t = r.tracks.find(x => x.id === o.tid); return { r, t, bpm: t ? t.bpm : r.tracks.find(x => x.bpm)?.bpm, moods: t?.moods.length ? t.moods : r.moods }; };
  const chart = () => {
    const p = O.map(info).map((x, i) => ({ ...x, i })).filter(x => x.bpm); if (p.length < 2) return p.length || !O.length ? '' : `<p class="mut sm">Add BPM to your tracks to see how the set moves.</p>`;
    const lo = Math.min(...p.map(x => x.bpm)), hi = Math.max(...p.map(x => x.bpm)), X = i => 14 + i * 326 / Math.max(1, O.length - 1), Y = b => hi === lo ? 37 : 60 - (b - lo) / (hi - lo) * 46;
    return `<svg role="img" aria-label="BPM from ${p[0].bpm} at the start to ${p.at(-1).bpm} at the end" width="100%" viewBox="0 0 354 74"><path d="M${p.map(x => `${X(x.i).toFixed(1)} ${Y(x.bpm).toFixed(1)}`).join('L')}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>${p.map(x => `<circle cx="${X(x.i).toFixed(1)}" cy="${Y(x.bpm).toFixed(1)}" r="${p.length > 16 ? 5 : 8}" fill="${esc(M(x.moods)[0]?.color || '#c2bbb7')}" stroke="var(--bg)" stroke-width="3"/>`).join('')}</svg><div class="row mut xs num" style="justify-content:space-between;margin-top:-4px"><span>${lo} BPM slowest</span><span>${hi} fastest</span></div>`;
  };
  const item = (o, k) => { const { r, t, bpm } = info(o), n = t?.title || r.title || 'Untitled'; return `<div class="oi" data-k="${k}"><span class="no num">${k + 1}</span><button type="button" class="row grow" style="padding:10px 0" data-a="it" data-v="${k}">${small(r, 48)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(n)}</span><span class="mut sm cut">${t ? `${esc(t.pos)}, ${esc(r.title)}` : esc(r.artist)}</span></span><span class="num">${bpm || ''}</span></button><button type="button" class="ib plain grip mut" aria-label="Move ${esc(n)}. Use the arrow keys." data-g="${k}">${ic('drag')}</button></div>`; };
  const loose = () => crateRecords(c).filter(({ i }) => !O.some(o => o.rid === i.rid));
  const body = () => `<div id="ch">${chart()}</div><div class="ord">${O.map(item).join('')}</div>${loose().length ? `<h2 style="margin-top:10px">Still loose in the crate</h2><div>${loose().map(({ r }) => `<button type="button" class="row sep" style="width:100%;min-height:64px" data-a="in" data-v="${esc(r.id)}">${small(r, 44)}<span class="col grow"><span class="b cut">${esc(r.title)}</span><span class="mut sm cut">${esc(r.artist)}</span></span><span class="mut">${ic('plus', 20)}</span></button>`).join('')}</div>` : ''}`;
  const paint = () => { const b = $('#bd'); b.innerHTML = body(); fill(b); }, move = (a, b) => { if (b < 0 || b >= O.length || a === b) return; O.splice(b, 0, O.splice(a, 1)[0]); save(); paint(); };
  /* every change is kept at once, so closing Crate halfway loses nothing */
  const save = () => { const now = S.crates.get(id); if (!now) return; now.order = O.map(o => ({ ...o })); return saveThing('crates', now); };
  return {
    html: `<main class="page foot1" style="gap:12px">${head('Running order', true)}<div id="bd" class="col" style="gap:9px">${body()}</div></main><div class="foot">${btn('Save order', 'save')}</div>`,
    after: el => {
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
      in: b => { const it = c.items.find(i => i.rid === b.dataset.v); O.push(...(it.marks.length ? it.marks.map(t => ({ rid: it.rid, tid: t })) : [{ rid: it.rid, tid: null }])); save(); paint(); },
      it: b => {
        const k = +b.dataset.v, { r, t } = info(O[k]);
        openSheet(`${sheetHead(esc(t?.title || r.title))}<div class="lab">Which track?</div><div class="wrap">${[{ id: '', pos: '', title: 'Whole record' }, ...r.tracks].map(x => `<button type="button" class="chip ${(O[k].tid || '') === x.id ? 'on' : ''}" data-a="t" data-v="${esc(x.id)}"><span>${esc(`${x.pos} ${x.title}`.trim())}</span></button>`).join('')}</div><div class="row" style="gap:10px">${btn('Open record', 'open', 'ghost')}${btn('Take out of order', 'x', 'ghost')}</div>`, {
          t: async y => { O[k].tid = y.dataset.v || null; save(); await closeSheet(); paint(); }, x: async () => { O.splice(k, 1); save(); await closeSheet(); paint(); }, open: async () => { await closeSheet(); go('/record/' + r.id); }
        });
      }
    }
  };
}
