import { $, esc, ic, ib, btn, head, tabs, seg, vinyl, openSheet, closeSheet, sheetHead, dayName, toast, today, plural } from '../ui.js';
import { siteName } from '../paste.js';
import { S, sides, M, photoBlob, saveRecord, list, saveThing, moods } from '../store.js';
import { cover, stickers, dots, fill } from '../covers.js';
import { parseLink, resolveLink, embed, openURL } from '../player.js';
import { fit } from '../lookup.js';
import * as drive from '../drive.js';
import { PREVIEW } from '../config.js';
import { go, back, render } from '../app.js';
import { crateSheet } from './crates.js';
import { rescanSheet } from './add.js';

const trackRow = (r, t, playing) => `<div class="track"><span class="p">${esc(t.pos)}</span><button type="button" class="n" data-go="/stickers/${esc(r.id)}/${esc(t.id)}" aria-label="${esc(t.title || 'Untitled')}, change stickers">${esc(t.title || 'Untitled')}</button>${dots(t.moods)}<span class="bpm num">${t.bpm || ''}${t.key ? `<span class="mut sm" style="display:block">${esc(t.key)}</span>` : ''}</span><button type="button" class="play" data-a="play" data-v="${esc(t.id)}" aria-label="${playing ? 'Playing' : t.link ? 'Play' : 'Find and play'} ${esc(t.title)}" ${t.link ? '' : 'style="color:var(--mut)"'}>${ic(playing ? 'pause' : 'play', 20)}</button></div>`;
const playAct = r => b => { const t = r.tracks.find(x => x.id === b.dataset.v); return go(`/${t.link ? 'play' : 'link'}/${r.id}/${t.id}`); };

export function main({ id }) {
  const r = S.records.get(id); if (!r) return null; let url, dead = false;
  const line = [r.label, r.year].filter(Boolean).join(', '), src = siteName(r.ref?.src) || 'this page';
  return {
    keep: true,
    html: `<div class="hero">${ib('back', 'Back', 'data-back')}<div class="sleeve">${vinyl}${cover(r.photo ? r.id : '')}${stickers(r.moods, 34, 5)}</div>${ib('edit', 'Edit record', `data-go="/edit/${esc(id)}"`)}</div>
    <main class="page" style="padding-top:18px;gap:4px"><h1 style="font-size:28px;overflow-wrap:anywhere">${esc(r.title || 'Untitled')}</h1><p class="mut">${[esc(r.artist), esc(line)].filter(Boolean).join('. ')}</p>
    ${[r.genre, r.cat].some(Boolean) ? `<p class="mut sm">${esc([r.genre, r.cat].filter(Boolean).join(', '))}</p>` : ''}
    <div class="row" style="gap:10px;margin:12px 0 10px">${btn('Add to crate', 'crate', 's', 'crate')}${btn('Stickers', 'st', 'ghost s', 'mood')}</div>${btn('Rescan', 'scan', 'ghost s', 'search')}
    ${r.loc === 'away' ? `<p class="mut sm row" style="margin-bottom:8px">${ic('box', 18)}<span id="aw">Packed away. The sharp photo is in your backup.</span></p>` : ''}
    ${r.tracks.length ? sides(r).map(([k, ts], i) => `<h2 style="margin-top:${i ? 14 : 4}px">${k ? 'Side ' + esc(k) : 'Tracks'}</h2>${ts.map(t => trackRow(r, t)).join('')}`).join('') : `<p class="mut" style="margin:8px 0">No tracks yet.</p>${btn('Add the tracks', 'ed', 'ghost s')}`}
    ${r.ref ? `<p class="mut xs" style="margin-top:14px">Release data from <a href="${esc(r.ref.url)}" target="_blank" rel="noopener" style="color:inherit">${src}</a></p>` : ''}</main>${tabs('Shelf')}`,
    after: async el => {
      fill(el); if (!r.photo) return; let b = r.loc === 'here' ? await photoBlob(id) : null;
      if (!b && r.loc !== 'here') { b = await drive.viewSharp(r); if (b && !dead && $('#aw')) $('#aw').textContent = 'Packed away. Sharp photo loaded from your backup.'; }
      const i = $('.sleeve img', el); if (b && !dead && i) { url = URL.createObjectURL(b); const f = new Image(); f.src = url; await f.decode().catch(() => { }); if (!dead) { i.onload = () => i.classList.add('in-view'); i.src = url; } }
    },
    leave: () => { dead = true; if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); },
    acts: { play: playAct(r), st: () => go('/stickers/' + id), ed: () => go('/edit/' + id), scan: () => rescanSheet(id), crate: () => crateSheet(id) }
  };
}

export function play({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t?.link) return null; let stop;
  return {
    top: true,
    html: `<main><div class="row" style="padding:calc(var(--top) + 8px) 18px 12px">${ib('back', 'Back', 'data-back')}<div class="col grow"><h1 class="cut" style="font-size:18px">${esc(t.title || 'Untitled')}</h1><span class="mut sm cut">${esc(r.title)}, ${esc(t.pos)}</span></div></div>
    <div class="player" id="pl" ${t.link.type === 'sc' ? 'style="aspect-ratio:auto;height:300px"' : ''}></div><div class="page" style="padding-top:16px;gap:14px">
    <p id="er" class="card" hidden></p><div class="row" style="gap:14px">${dots(t.moods, 24)}<span class="grow">${esc(M(t.moods).map(m => m.name).join(', ')) || '<span class="mut">No stickers on this track</span>'}</span>${t.bpm ? `<span class="b lg num">${t.bpm} BPM${t.key ? ` &nbsp;${esc(t.key)}` : ''}</span>` : ''}</div>
    <div class="row" style="gap:10px">${btn('Stickers', 'st', 'ghost s', 'mood')}${btn('Change link', 'ln', 'ghost s', 'link')}</div>
    <a class="link sm mut" href="${esc(openURL(t.link))}" target="_blank" rel="noopener">Open in ${t.link.type === 'yt' ? 'YouTube' : 'SoundCloud'}</a>
    <h2>On this record</h2><div style="margin-top:-10px">${r.tracks.map(x => trackRow(r, x, x.id === tid)).join('')}</div></div></main>`,
    after: el => { if (PREVIEW) { $('#pl', el).innerHTML = '<div class="empty"><h2>Music plays here in the real app</h2><p class="mut">This look-around copy is not allowed to open the YouTube or SoundCloud player.</p></div>'; return; } stop = embed($('#pl', el), t.link, m => { const e = $('#er'); if (e) { e.hidden = false; e.innerHTML = `<span>${esc(m)}</span><span class="mut sm">Choose another link, or open it in YouTube.</span>`; } }); }, leave: () => stop?.(),
    acts: { st: () => go(`/stickers/${id}/${tid}`), ln: () => go(`/link/${id}/${tid}`), play: b => { if (b.dataset.v === tid) return; const x = r.tracks.find(y => y.id === b.dataset.v); return go(`/${x.link ? 'play' : 'link'}/${id}/${x.id}`, true); } }
  };
}

const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function link({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t) return null;
  const vids = (r.videos || []).map(v => ({ ...v, l: parseLink(v.uri), f: fit(t.title, v.title, r.artist) })).filter(v => v.l).sort((a, b) => b.f - a.f).slice(0, 6);
  let sel = vids.length && vids[0].f > .5 ? 0 : -1, on = t.link?.type === 'sc' ? 'sc' : 'yt'; const q = encodeURIComponent(`${r.artist} ${t.title || r.title}`);
  const site = () => on === 'yt' ? ['YouTube', `https://www.youtube.com/results?search_query=${q}`] : ['SoundCloud', `https://soundcloud.com/search?q=${q}`];
  const body = () => `${on === 'yt' && vids.length ? `<div class="lab">Videos listed for this record</div>${vids.map((v, i) => `<button type="button" class="vid ${i === sel ? 'on' : ''}" aria-pressed="${i === sel}" data-a="v" data-v="${i}"><span class="im" style="background-image:url(https://i.ytimg.com/vi/${v.l.id}/mqdefault.jpg)">${ic('play', 22)}</span><span class="col grow"><span class="b">${esc(v.title)}</span>${v.dur ? `<span class="mut sm">${mmss(v.dur)}</span>` : ''}</span></button>`).join('')}` : ''}
    <a class="btn ghost" href="${site()[1]}" target="_blank" rel="noopener">${ic('search', 20)}<span>Find it on ${site()[0]}</span></a><p class="mut sm" style="margin-top:-6px">Opens a search for this track. Tap Share, then Copy link, and come back here.</p>`;
  const use = async l => { l = await resolveLink(l); const c = structuredClone(S.records.get(id)); c.tracks.find(x => x.id === tid).link = { ...l, title: l.title || '' }; await saveRecord(c); go(`/play/${id}/${tid}`, true); };
  const foot = () => sel >= 0 || $('#ln')?.value.trim();
  const up = () => { $('#bd').innerHTML = body(); $('#use').disabled = !foot(); };
  return {
    html: `<main class="page foot1">${head(`Link ${esc(t.pos)} ${esc(t.title)}`, true)}${seg([['yt', 'YouTube'], ['sc', 'SoundCloud']], on, 'on')}<div id="bd" class="col" style="gap:16px">${body()}</div>
    <div class="field"><label for="ln">Paste the link here</label><div class="row" style="gap:10px"><input class="in grow" id="ln" style="height:50px" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="YouTube or SoundCloud link">${navigator.clipboard?.readText ? btn('Paste', 'paste', 'ghost', '', 'style="width:auto;min-height:50px;border-radius:12px"') : ''}</div></div>
    ${t.link ? btn('Remove the link', 'rm', 'none') : ''}</main><div class="foot">${btn('Use this link', 'use', '', '', `id="use" ${sel < 0 ? 'disabled' : ''}`)}</div>`,
    after: el => { $('#ln', el).oninput = () => { if ($('#ln').value.trim()) sel = -1; up(); }; },
    acts: {
      on: b => { on = b.dataset.v; document.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); up(); }, v: b => { sel = +b.dataset.v; $('#ln').value = ''; up(); },
      paste: async () => { let x; try { x = await navigator.clipboard.readText(); } catch { return toast('Press and hold in the box to paste instead.'); } $('#ln').value = x.trim(); sel = -1; up(); if (!parseLink(x)) toast('That is not a YouTube or SoundCloud track link.'); },
      use: async b => { const x = $('#ln').value.trim(), l = x ? parseLink(x) : { ...vids[sel].l, title: vids[sel].title }; if (!l) return toast('That is not a YouTube or SoundCloud track link.'); b.disabled = true; try { await use(l); } finally { b.disabled = false; } },
      rm: async () => { const c = structuredClone(r); delete c.tracks.find(x => x.id === tid).link; await saveRecord(c); back('/record/' + id); }
    }
  };
}
