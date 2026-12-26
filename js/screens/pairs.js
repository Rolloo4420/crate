/* Mixes well with: pairs the DJ found by ear, shown on both records. */
import { keyTag } from '../keyshow.js';
import { $, esc, ic, ib, btn, head, fmt, openSheet, closeSheet, sheetHead, sheetState, toast, here, view } from '../ui.js';
import { S, list, matchesOf, addPair, dropPair, search } from '../store.js';
import { small, dots, fill } from '../covers.js';
import { go, back, render } from '../app.js';

/* The records looked at most recently, because the match is usually one of them. */
let recent = []; export const opened = id => { recent = [id, ...recent.filter(x => x !== id)].slice(0, 12); };
const nameOf = (r, t) => t ? t.title || `${t.pos} on ${r.title}` : r.title || 'Untitled';
export const pill = (r, t) => { const n = matchesOf(r.id, t.id).length; return n ? `<button type="button" class="pill num" data-a="mix" data-v="${esc(t.id)}" aria-label="Mixes well with ${n}. See the list">${ic('pair', 17)}${n}</button>` : ''; };
const facts = t => t && (t.bpm || t.key) ? `<span class="num" style="text-align:right">${t.bpm || ''}${t.key ? `<span class="mut sm" style="display:block">${esc(keyTag(t.key))}</span>` : ''}</span>` : '';

/* redraw is for the player, where drawing the whole page again would stop the video. */
export function pairSheet(rid, tid = null, redraw = null) {
  const r = S.records.get(rid), t = r?.tracks.find(x => x.id === tid) || null; if (!r) return;
  if (!matchesOf(rid, t?.id).length) return go(`/pair/${rid}/${t?.id || '-'}`);
  let edited = false; const last = view().scrollTop, at = here();
  const html = () => { const ms = matchesOf(rid, t?.id); return `<div class="row"><h2 class="grow" style="overflow-wrap:anywhere">${esc(nameOf(r, t))} mixes well with</h2>${ib('x', 'Close', 'data-close')}</div>
    <div>${ms.map(m => `<div class="row sep" style="min-height:70px;gap:6px"><button type="button" class="row grow" style="padding:8px 0;min-width:0" data-a="open" data-v="${esc(m.r.id)}">${small(m.r, 52)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(nameOf(m.r, m.t))}</span><span class="mut sm cut">${esc([m.t?.pos, m.r.artist].filter(Boolean).join(', '))}</span></span>${facts(m.t)}</button>${ib('trash', `Remove ${esc(nameOf(m.r, m.t))}`, `data-a="rm" data-v="${esc(m.p.id)}" style="color:var(--mut);margin-right:-10px"`, 'plain')}</div>`).join('') || '<p class="mut">No matches left.</p>'}</div>${btn('Add another', 'add', '', 'plus')}`; };
  const show = () => fill(openSheet(html(), acts, null, () => { if (edited) setTimeout(async () => { if (here() === at && !sheetState.acts) { if (redraw) return redraw(); await render(); view().scrollTop = last; } }, 40); }));
  const acts = {
    open: async b => { edited = false; await closeSheet(); go('/record/' + b.dataset.v); }, add: async () => { edited = false; await closeSheet(); go(`/pair/${rid}/${t?.id || '-'}`); },
    rm: async b => { const p = S.pairs.get(b.dataset.v); await dropPair(p.id); edited = true; show(); toast('Removed', 'Undo', async () => { S.pairs.set(p.id, p); delete S.dels[p.id]; const { a, b: z } = p; S.pairs.delete(p.id); await addPair(a, z); if (sheetState.acts === acts) show(); else if (here() === at && redraw) redraw(); else render(); }); }
  };
  show();
}
/* From the record page: a record with tracks asks which one, because a mix is between tracks. */
export function pairStart(rid) {
  const r = S.records.get(rid); if (matchesOf(rid, null).length) return pairSheet(rid, null);
  if (!r.tracks.length) return go(`/pair/${rid}/-`);
  chooseTrack(r, 'Which track mixes well?', tid => go(`/pair/${rid}/${tid || '-'}`));
}
function chooseTrack(r, title, done) {
  openSheet(`${sheetHead(title)}<div>${r.tracks.map(t => `<button type="button" class="track" style="width:100%" data-a="t" data-v="${esc(t.id)}"><span class="p">${esc(t.pos)}</span><span class="n">${esc(t.title || 'Untitled')}</span>${dots(t.moods)}${facts(t)}</button>`).join('')}</div>${btn('The whole record', 't', 'ghost', '', 'data-v=""')}`,
    { t: async b => { await closeSheet(); await done(b.dataset.v || null); } });
}

let q = '', qFor = '';
export function add({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid) || null; if (!r) return null; if (qFor !== id + tid) { q = ''; qFor = id + tid; }
  const row = (x, sub, to, name = x.title) => `<button type="button" class="row" style="width:100%" data-a="${to ? 'track' : 'rec'}" data-v="${esc(x.id)}" ${to ? `data-t="${esc(to)}"` : ''}>${small(x)}<span class="col grow"><span class="b cut" style="font-size:16px">${esc(name || 'Untitled')}</span><span class="mut sm cut">${sub}</span></span></button>`;
  const by = x => esc([x.artist, x.label].filter(Boolean).join(', '));
  const results = () => {
    if (q.trim()) {
      const f = search(q), recs = f.recs.filter(x => x !== r), tracks = f.tracks.filter(x => x.r !== r);
      if (!recs.length && !tracks.length) return `<p class="mut">Nothing on your shelf matches “${esc(q)}”.</p>`;
      return `${tracks.length ? `<h2>Tracks</h2>${tracks.slice(0, 40).map(x => row(x.r, esc([x.t.pos, x.r.artist, x.r.title].filter(Boolean).join(', ')), x.t.id, x.t.title)).join('')}` : ''}${recs.length ? `<h2>Records</h2>${recs.slice(0, 40).map(x => row(x, by(x))).join('')}${recs.length > 40 ? `<p class="mut sm">${fmt(recs.length - 40)} more. Add a word to narrow it down.</p>` : ''}` : ''}`;
    }
    const seen = recent.map(x => S.records.get(x)).filter(x => x && x !== r), rest = list('records').filter(x => x !== r && !seen.includes(x)).sort((a, b) => b.added - a.added).slice(0, 30);
    if (!seen.length && !rest.length) return '<p class="mut lg">Add another record first, then come back to pair them.</p>';
    return `${seen.length ? `<h2>Just looked at</h2>${seen.map(x => row(x, by(x))).join('')}` : ''}${rest.length ? `<h2>${seen.length ? 'Newest' : 'Your records'}</h2>${rest.map(x => row(x, by(x))).join('')}` : ''}`;
  };
  const save = async (rid, other) => { q = ''; const ok = await addPair({ rid: id, tid: t?.id }, { rid, tid: other }); back('/record/' + id); toast(ok ? 'Saved. It shows on both records.' : 'You already saved that pair.'); };
  return {
    html: `<main class="page" style="gap:16px"><div class="stay">${head('Mixes well with', true)}<p class="mut cut" style="margin-top:-6px">${esc(t ? `${t.pos} ${nameOf(r, t)}` : nameOf(r, null))}</p><input class="in search" type="search" enterkeyhint="search" aria-label="Find the other record or track" placeholder="Find the other record or track" value="${esc(q)}"></div><div id="res" class="col" style="gap:14px">${results()}</div></main>`,
    after: el => { const i = $('input', el), x = $('#res', el); fill(x); let w; i.oninput = () => { q = i.value; clearTimeout(w); w = setTimeout(() => { x.innerHTML = results(); fill(x); }, S.records.size > 3000 ? 160 : 40); }; },
    acts: {
      track: b => save(b.dataset.v, b.dataset.t),
      rec: b => { const x = S.records.get(b.dataset.v); return x.tracks.length > 1 ? chooseTrack(x, 'Which track?', y => save(x.id, y)) : save(x.id, x.tracks[0]?.id); }
    }
  };
}
