import { $, view, esc, ic, ib, btn, head, tabs, seg, vinyl, openSheet, closeSheet, sheetHead, sheetState, dayName, toast, today, plural } from '../ui.js';
import { siteName } from '../paste.js';
import { S, sides, M, photoBlob, saveRecord, list, saveThing, moods, matchesOf, sideOf } from '../store.js';
import { cover, stickers, dots, fill } from '../covers.js';
import { parseLink, resolveLink, embed, openURL } from '../player.js';
import { fit, findVideos } from '../lookup.js';
import { tracksNow } from '../collection.js';
import * as drive from '../drive.js';
import { PREVIEW } from '../config.js';
import { go, back, render } from '../app.js';
import { pill, pairSheet, pairStart, opened } from './pairs.js';
import { crateSheet } from './crates.js';
import { rescanSheet } from './add.js';
import { floating } from './tapping.js';
import { withValues, setSide, sideRpm, otherRpm, bpmAt } from '../tempo.js';

/* In the player (playing is true or false) a track's name plays it. On the record page it opens the track's info. */
const trackRow = (r, t, playing) => `<div class="track"><span class="p">${esc(t.pos)}</span><button type="button" class="n" ${playing === undefined ? `data-go="/stickers/${esc(r.id)}/${esc(t.id)}" aria-label="${esc(t.title || 'Untitled')}, info, stickers and note"` : `data-a="play" data-v="${esc(t.id)}" aria-label="Play ${esc(t.title || 'Untitled')}"`}>${esc(t.title || 'Untitled')}${t.note ? `<span class="mut" style="margin-left:7px;vertical-align:-3px;display:inline-block">${ic('note', 16)}</span>` : ''}</button>${pill(r, t)}${dots(t.moods)}${t.bpm || t.key ? `<span class="bpm num">${t.bpm || ''}${t.key ? `<span class="mut sm" style="display:block">${esc(t.key)}</span>` : ''}${playing === undefined && t.bpm && sideRpm(r, t) ? `<span class="mut xs" style="display:block">${bpmAt(t.bpm, sideRpm(r, t), otherRpm(sideRpm(r, t)))} at ${otherRpm(sideRpm(r, t))}</span>` : ''}</span>` : ''}<button type="button" class="hear" data-a="play" data-v="${esc(t.id)}" aria-label="${playing ? 'Playing' : 'Listen to'} ${esc(t.title)}">${ic(playing ? 'pause' : 'play', 20)}<span>${playing ? 'Playing' : 'Listen'}</span></button></div>`;
const outName = t => t.link?.type === 'sc' ? 'SoundCloud' : 'YouTube';
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* Hands the track to the YouTube app, where YouTube Premium keeps it playing with the screen locked. An iPhone Home Screen app
   would open a web address in a small browser of its own, so there it asks for the YouTube app by name. */
const openOut = (r, t) => {
  const l = t.link || sureVideo(r, t), url = l ? openURL(l) : `https://www.youtube.com/results?search_query=${encodeURIComponent([r.artist, t.title || r.title].filter(Boolean).join(' '))}`;
  document.querySelector('#pl iframe')?.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*');
  const web = () => window.open(url, '_blank', 'noopener');
  if (!iPhone || !url.startsWith('https://www.youtube.com/')) return web();
  location.href = url.replace('https://', 'youtube://');
  setTimeout(() => { if (!document.hidden) toast('YouTube app did not open?', 'Use the browser', web); }, 2500);
};
/* A video listed for this record under the track's own name is played straight away. */
const sureVideo = (r, t) => { if (!t.title) return null; const v = (r.videos || []).map(v => ({ v, l: parseLink(v.uri), f: fit(t.title, v.title, '') })).filter(x => x.l && x.f >= .84); return v.length === 1 ? { ...v[0].l, title: v[0].v.title } : null; };
const playTrack = async (id, tid, replace) => {
  const r = S.records.get(id), t = r.tracks.find(x => x.id === tid), l = t.link ? null : sureVideo(r, t);
  if (l) { const c = structuredClone(r); c.tracks.find(x => x.id === tid).link = l; await saveRecord(c); }
  return go(`/${t.link || l ? 'play' : 'link'}/${id}/${tid}`, replace);
};
const playAct = r => b => playTrack(r.id, b.dataset.v);

/* 33 or 45 for one side. Neither is lit until the person has said which. */
const speed = (r, k) => `<div class="seg rpm" role="group" aria-label="Speed of ${k ? 'side ' + esc(k) : 'this record'}">${['33', '45'].map(v => `<button type="button" data-a="rpm" data-v="${v}" data-k="${esc(k)}" class="${r.rpm?.[k] === v ? 'on' : ''}" aria-pressed="${r.rpm?.[k] === v}" aria-label="${v} rpm">${v}</button>`).join('')}</div>`;
export function main({ id }) {
  const r = S.records.get(id); if (!r) return null; opened(id); let url, dead = false, unbar;
  const line = [r.label, r.year].filter(Boolean).join(', '), src = siteName(r.ref?.src) || 'this page';
  return {
    keep: true,
    html: `<div class="pin">${ib('back', 'Back', 'data-back')}<span class="t cut" aria-hidden="true">${esc(r.title || 'Untitled')}</span>${ib('edit', 'Edit record', `data-go="/edit/${esc(id)}"`)}</div><div class="hero"><div class="sleeve">${vinyl}${cover(r)}${stickers(r.moods, 34, 5)}</div></div>
    <main class="page" style="padding-top:18px;gap:4px"><h1 style="font-size:28px;overflow-wrap:anywhere">${esc(r.title || 'Untitled')}</h1><p class="mut">${[esc(r.artist), esc(line)].filter(Boolean).join('. ')}</p>
    ${[r.genre, r.cat].some(Boolean) ? `<p class="mut sm">${esc([r.genre, r.cat].filter(Boolean).join(', '))}</p>` : ''}
    <div class="row" style="gap:10px;margin:12px 0 10px">${btn('Add to crate', 'crate', 's', 'crate')}${btn('Stickers', 'st', 'ghost s', 'mood')}</div>${btn('Rescan', 'scan', 'ghost s', 'search')}
    ${r.loc === 'away' ? `<p class="mut sm row" style="margin-bottom:8px">${ic('box', 18)}<span id="aw">Packed away. The sharp photo is in your backup.</span></p>` : ''}
    ${r.tracks.length ? sides(r).map(([k, ts], i) => `<div class="row" style="margin-top:${i ? 14 : 4}px"><h2 class="grow">${k ? 'Side ' + esc(k) : 'Tracks'}</h2>${speed(r, k)}</div>${ts.map(t => trackRow(r, t)).join('')}`).join('') : `<p class="mut" style="margin:8px 0" id="tr">${r.bare && S.set.discogs ? 'Getting the tracks from Discogs…' : 'No tracks yet.'}</p>${btn('Add the tracks', 'ed', 'ghost s')}`}
    <div style="margin-top:16px">${btn(matchesOf(id, null).length ? `This record mixes well with ${matchesOf(id, null).length}` : 'Add a record that mixes well', 'pair', 'ghost s', 'pair')}</div>
    ${r.ref ? `<p class="mut xs" style="margin-top:14px">${r.ref.src === 'discogs' ? 'Data provided by' : 'Release data from'} <a href="${esc(r.ref.url)}" target="_blank" rel="noopener" style="color:inherit">${src}</a></p>` : ''}</main>${tabs('Shelf')}`,
    after: async el => {
      fill(el); const pin = $('.pin', el), hero = $('.hero', el), h1 = $('h1', el), bar = () => { const edge = 60 + parseFloat(getComputedStyle(pin.firstElementChild).marginTop) - 8, top = el.getBoundingClientRect().top + edge; pin.classList.toggle('solid', hero.getBoundingClientRect().bottom < top + 2); pin.classList.toggle('named', h1.getBoundingClientRect().bottom < top + 6); }; el.addEventListener('scroll', bar, { passive: true }); unbar = () => el.removeEventListener('scroll', bar);
      if (r.bare) tracksNow(id).then(ok => ok && !dead && !sheetState.acts && render()).catch(e => { if (!dead && $('#tr')) $('#tr').textContent = 'No tracks yet. ' + e.message; });
      if (!r.photo) return; let b = r.loc === 'here' ? await photoBlob(id) : null;
      if (!b && r.loc !== 'here') { b = await drive.viewSharp(r); if (b && !dead && $('#aw')) $('#aw').textContent = 'Packed away. Sharp photo loaded from your backup.'; }
      const i = $('.sleeve img', el); if (b && !dead && i) { url = URL.createObjectURL(b); const f = new Image(); f.src = url; await f.decode().catch(() => { }); if (!dead) { i.onload = () => i.classList.add('in-view'); i.src = url; } }
    },
    leave: () => { dead = true; unbar?.(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); },
    acts: {
      rpm: async b => {
        const k = b.dataset.k, v = b.dataset.v, first = !r.rpm?.[k]; if (!await setSide(id, k, v)) return; const y = view().scrollTop; await render(); view().scrollTop = y;
        $(`.rpm [data-k="${CSS.escape(k)}"][data-v="${v}"]`)?.focus({ preventScroll: true }); toast(`${k ? 'Side ' + k : 'Record'} set to ${v}${!first && S.records.get(id).tracks.some(t => sideOf(t.pos) === k && t.bpm) ? '. Its BPMs changed to match' : ''}`);
      }, play: playAct(r), mix: b => pairSheet(id, b.dataset.v), pair: () => pairStart(id), st: () => go('/stickers/' + id), ed: () => go('/edit/' + id), scan: () => rescanSheet(id), crate: () => crateSheet(id)
    }
  };
}

/* Starts the video already on screen, when it was paused or did not start by itself. */
const resume = () => { const f = $('#pl iframe'); if (f) f.contentWindow.postMessage(JSON.stringify(f.src.includes('youtube') ? { event: 'command', func: 'playVideo', args: [] } : { method: 'play' }), new URL(f.src).origin); };
export function play({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t?.link) return null; let stop; const now = t => t.bpm ? `${t.bpm} BPM${t.key ? ` &nbsp;${esc(t.key)}` : ''}` : '';
  return {
    top: true,
    html: `<main><div class="row" style="position:sticky;top:0;z-index:4;background:var(--bg);padding:calc(var(--top) + 8px) 18px 12px">${ib('back', 'Back', 'data-back')}<div class="col grow"><h1 class="cut" style="font-size:18px">${esc(t.title || 'Untitled')}</h1><span class="mut sm cut">${esc(r.title)}, ${esc(t.pos)}</span></div></div>
    <div class="player" id="pl" ${t.link.type === 'sc' ? 'style="aspect-ratio:auto;height:300px"' : ''}></div><div class="page" id="pg" style="padding-top:16px;gap:14px;padding-bottom:calc(var(--bot) + 170px)">
    <p id="er" class="card" hidden></p><p class="mut sm" style="margin:-4px 0">If it does not start by itself, tap the ${t.link.type === 'yt' ? 'video' : 'player'}.</p><div class="row" style="gap:14px">${dots(t.moods, 24)}<span class="grow">${esc(M(t.moods).map(m => m.name).join(', ')) || '<span class="mut">No stickers on this track</span>'}</span><span class="b lg num" id="now">${now(t)}</span></div>
    <div class="row" style="gap:10px">${btn('Track info', 'st', 'ghost s', 'info')}${btn('Change link', 'ln', 'ghost s', 'link')}</div>
    ${btn(`Open in ${outName(t)}`, 'out', 'ghost s', 'out', `data-v="${esc(tid)}"`)}${t.link.type === 'yt' ? '<p class="mut sm" style="margin-top:-6px">With YouTube Premium it keeps playing there when you lock the phone.</p>' : ''}
    ${t.note ? `<div class="card h" style="align-items:flex-start">${ic('note', 20)}<span class="grow" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(t.note)}</span></div>` : ''}
    <h2>On this record</h2><div style="margin-top:-10px" id="here">${r.tracks.map(x => trackRow(r, x, x.id === tid)).join('')}</div></div></main>`,
    after: el => { $('#dock').innerHTML = floating.html(); floating.start($('#dock'), async bpm => { const c = structuredClone(S.records.get(id)), i = c.tracks.findIndex(x => x.id === tid); c.tracks[i] = withValues(c.tracks[i], { bpm }, 'tap'); await saveRecord(c); /* the page is not drawn again, because that would stop the video */ const u = S.records.get(id).tracks.find(x => x.id === tid); $('#now').innerHTML = now(u); $('#here').innerHTML = S.records.get(id).tracks.map(x => trackRow(S.records.get(id), x, x.id === tid)).join(''); toast(`${t.pos || 'Track'} saved at ${bpm} BPM`); }); if (PREVIEW) { $('#pl', el).innerHTML = '<div class="empty"><h2>Music plays here in the real app</h2><p class="mut">This look-around copy is not allowed to open the YouTube or SoundCloud player.</p></div>'; return; } stop = embed($('#pl', el), t.link, m => { const e = $('#er'); if (e) { e.hidden = false; e.innerHTML = `<span>${esc(m)}</span><span class="mut sm">Choose another link, or open it in YouTube.</span>`; } }); }, leave: () => stop?.(),
    acts: { mix: b => pairSheet(id, b.dataset.v), st: () => go(`/stickers/${id}/${tid}`), ln: () => go(`/link/${id}/${tid}`), out: b => openOut(r, r.tracks.find(x => x.id === b.dataset.v)), play: b => b.dataset.v === tid ? resume() : playTrack(id, b.dataset.v, true) }
  };
}

const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function link({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t) return null;
  const rate = vs => vs.map(v => ({ ...v, l: parseLink(v.uri), f: fit(t.title, `${v.title} ${v.by || ''}`, r.artist) })).filter(v => v.l).sort((a, b) => b.f - a.f).slice(0, 6);
  let vids = rate(r.videos || []), on = t.link?.type === 'sc' ? 'sc' : 'yt', from = 'Videos listed for this record', busy = false, note = '', gone = false; const words = [r.artist, t.title || r.title].filter(Boolean).join(' '), q = encodeURIComponent(words);
  const site = () => on === 'yt' ? ['YouTube', `https://www.youtube.com/results?search_query=${q}`] : ['SoundCloud', `https://soundcloud.com/search?q=${q}`];
  const body = () => `${on === 'yt' && busy ? '<div class="spin"></div>' : ''}${on === 'yt' && note ? `<p class="mut">${esc(note)}</p>` : ''}${on === 'yt' && vids.length ? `<div class="lab">${from}</div>${vids.map((v, i) => `<button type="button" class="vid ${v.l.id === t.link?.id ? 'on' : ''}" data-a="v" data-v="${i}"><span class="im" style="background-image:url(https://i.ytimg.com/vi/${v.l.id}/mqdefault.jpg)">${ic('play', 22)}</span><span class="col grow"><span class="b">${esc(v.title)}</span>${v.dur || v.by ? `<span class="mut sm">${v.dur ? mmss(v.dur) : esc(v.by)}</span>` : ''}<span class="here">Listen here</span></span></button>`).join('')}` : ''}
    <div class="card" style="gap:12px"><span class="b lg">${vids.length && on === 'yt' ? 'Not the right one?' : 'Two steps, once per track'}</span><span><b>1.</b> Find the track, tap Share, then Copy link.</span><a class="btn s" href="${site()[1]}" target="_blank" rel="noopener" style="${vids.length && on === 'yt' ? 'background:var(--sf2);color:var(--ink)' : ''}">${ic('search', 20)}<span>Find it on ${site()[0]}</span></a><span><b>2.</b> Come back here and tap Paste and listen.</span>${btn('Paste and listen', 'paste', 'ghost s', 'play')}</div>
    ${on === 'yt' && !S.set.yt ? `<button type="button" class="link sm mut" data-go="/autofill">Let Crate find the tracks by itself${ic('next', 16)}</button>` : ''}`;
  const use = async l => { l = await resolveLink(l); const c = structuredClone(S.records.get(id)); c.tracks.find(x => x.id === tid).link = { ...l, title: l.title || '' }; await saveRecord(c); go(`/play/${id}/${tid}`, true); };
  const foot = () => !!$('#ln')?.value.trim();
  const up = () => { if (gone) return; $('#bd').innerHTML = body(); $('#use').hidden = !foot(); };
  const hunt = async () => {
    if (PREVIEW || !S.set.yt || !words || t.link || vids[0]?.f >= .84) return; busy = true; up();
    try { const v = rate(await findVideos(words)); vids = [...v, ...vids]; from = 'Found on YouTube'; note = v.length ? v[0].f < .5 ? 'No clear match. Check before you pick one.' : '' : 'YouTube has nothing under this name. Try SoundCloud.'; } catch (e) { note = e.message; }
    busy = false; up();
  };
  return {
    html: `<main class="page">${head(`Play ${esc(t.pos)} ${esc(t.title)}`, true)}${seg([['yt', 'YouTube'], ['sc', 'SoundCloud']], on, 'on')}<div id="bd" class="col" style="gap:16px">${body()}</div>
    <div class="field"><label for="ln">Or put the link here</label><input class="in" id="ln" style="height:50px" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="YouTube or SoundCloud link"></div>${btn('Listen here', 'use', 's', 'play', 'id="use" hidden')}
    ${t.link ? btn('Remove the link', 'rm', 'none') : ''}</main>${tabs('Shelf')}`,
    after: el => { $('#ln', el).oninput = () => { $('#use').hidden = !foot(); }; hunt(); }, leave: () => { gone = true; },
    acts: {
      on: b => { on = b.dataset.v; document.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); up(); }, v: b => { const v = vids[+b.dataset.v]; return use({ ...v.l, title: v.title }); },
      paste: async () => { let x; try { x = await navigator.clipboard.readText(); } catch { $('#ln').focus(); return toast('Press and hold in the box, then tap Paste.'); } const l = parseLink(x); if (!l) return toast(x.trim() ? 'What you copied is not a YouTube or SoundCloud track link.' : 'Nothing copied yet. Copy the link first.'); await use(l); },
      use: async b => { const x = $('#ln').value.trim(), l = parseLink(x); if (!l) return toast('That is not a YouTube or SoundCloud track link.'); b.disabled = true; try { await use(l); } finally { b.disabled = false; } },
      rm: async () => { const c = structuredClone(r); delete c.tracks.find(x => x.id === tid).link; await saveRecord(c); back('/record/' + id); }
    }
  };
}
