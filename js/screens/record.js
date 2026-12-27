import { errorText, $, esc, ic, ib, btn, head, tabs, seg, vinyl, openSheet, closeSheet, sheetHead, sheetState, dayName, toast, today, plural } from '../ui.js';
import { siteName } from '../paste.js';
import { S, sides, M, photoBlob, saveRecord, list, saveThing, moods, matchesOf } from '../store.js';
import { cover, mainStickers, dots, trackDots, fill } from '../covers.js';
import { parseLink, resolveLink, embed, openURL, tv, pausePlayer, resumePlayer } from '../player.js';
import { fit, sameTrack, findVideos } from '../lookup.js';
import { tracksNow } from '../collection.js';
import * as drive from '../drive.js';
import { PREVIEW } from '../config.js';
import { go, back, render } from '../app.js';
import { pill, pairSheet, pairStart, opened } from './pairs.js';
import { crateSheet, trackToCrate } from './crates.js';
import { rescanSheet } from './add.js';
import { mixPanel, underVideo } from './mix.js';
import { stickerSheet } from './stick.js';
import { floating } from './tapping.js';
import { hearSheet, prepare, prepared } from './hear.js';
import { viewPhoto, sharper } from '../viewer.js';
import { way, askWay, forgetOnce } from './where.js';
import { keyTag } from '../keyshow.js';
import { withValues } from '../tempo.js';
import { heardLength } from '../length.js';

/* In the player (playing is true or false) a track's name plays it. On the record page it opens the track's info. */
const trackRow = (r, t, playing) => { const twin = twins(r, t); return `<div class="track trk"><span class="p">${esc(t.pos)}</span>${twin.length ? '<div class="nm">' : ''}<button type="button" class="n" ${playing === undefined ? `data-go="/stickers/${esc(r.id)}/${esc(t.id)}" aria-label="${esc(t.title || 'Untitled')}, info, stickers and note"` : `data-a="play" data-v="${esc(t.id)}" aria-label="Play ${esc(t.title || 'Untitled')}"`}><span class="cut">${esc(t.title || 'Untitled')}</span>${t.note ? `<span class="mut" style="margin-left:6px;flex:none;display:flex">${ic('note', 15)}</span>` : ''}</button>${twin.length ? `<button type="button" class="twin" data-a="fix" data-v="${esc(t.id)}">Same ${t.link?.type === 'sc' ? 'link' : 'video'} as ${esc(twin.map(x => x.pos || x.title || 'another track').join(', '))}</button></div>` : ''}${pill(r, t)}${trackDots(t.moods)}${t.bpm || t.key ? `<span class="bpm num">${t.bpm || ''}${t.key ? `<span class="mut ${t.bpm ? '' : 'only'}">${esc(keyTag(t.key))}</span>` : ''}</span>` : ''}${t.off ? `<button type="button" class="hear off" data-a="play" data-v="${esc(t.id)}" aria-label="${esc(t.title)} is not online. Add a link">Not online</button>` : `<button type="button" class="hear" data-a="play" data-v="${esc(t.id)}" aria-label="${playing ? 'Playing' : 'Listen to'} ${esc(t.title)}">${ic(playing ? 'pause' : 'play', 20)}<span>${playing ? 'Playing' : 'Listen'}</span></button>`}</div>`; };
const outName = t => t.link?.type === 'sc' ? 'SoundCloud' : 'YouTube';
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* Hands the track to the YouTube app, where YouTube Premium keeps it playing with the screen locked. An iPhone Home Screen app
   would open a web address in a small browser of its own, so there it asks for the YouTube app by name. */
const openOut = (r, t) => {
  const l = linkOf(r, t), url = l ? openURL(l) : `https://www.youtube.com/results?search_query=${encodeURIComponent([r.artist, t.title || r.title].filter(Boolean).join(' '))}`;
  pausePlayer();
  const web = () => window.open(url, '_blank', 'noopener');
  if (!iPhone || !url.startsWith('https://www.youtube.com/')) return web();
  location.href = url.replace('https://', 'youtube://');
  setTimeout(() => { if (!document.hidden) toast('YouTube app did not open?', 'Use the browser', web); }, 2500);
};
/* A video listed for this record under the track's own name is played straight away, unless two tracks have that name. */
const listed = (r, t) => { if (!t.title) return null; const v = (r.videos || []).map(v => ({ v, l: parseLink(v.uri) })).filter(x => x.l && sameTrack(r, t, x.v.title)); return v.length === 1 ? { ...v[0].l, title: v[0].v.title } : null; };
const sureVideo = (r, t) => { const l = listed(r, t); return l && !r.tracks.some(x => x.id !== t.id && listed(r, x)?.id === l.id) ? l : null; };
/* The link to play. Before 2.2 look-alike names could give two tracks one video: such a link is checked again, unless you chose it yourself. */
export const linkOf = (r, t) => { const l = t.link; return t.off ? null : !l ? sureVideo(r, t) : l.mine || l.type !== 'yt' || !r.tracks.some(x => x.id !== t.id && x.link?.id === l.id) ? l : sureVideo(r, t); };
/* The other tracks that play the same video, until you say it is the right one: some videos do hold a whole side. */
const twins = (r, t) => {
  const l = t.link && !t.link.ok && linkOf(r, t); if (!l) return [];
  return r.tracks.filter(x => { if (x.id === t.id || x.off) return false; const o = x.link ? linkOf(r, x) : listed(r, x); return !!o && o.type === l.type && (l.type === 'yt' ? o.id === l.id && (o.start || 0) === (l.start || 0) : o.url === l.url); });
};
/* Saves a track's link. Without one the track counts as not online, and Crate finds no video for it by itself again. */
const setLink = async (id, tid, l) => { const c = structuredClone(S.records.get(id)), t = c.tracks.find(x => x.id === tid); delete t.link; delete t.off; if (l) t.link = l; else t.off = true; await saveRecord(c); };
/* The part of playing that must happen inside the tap. */
const playNow = (r, t) => {
  if (PREVIEW) return; const l = linkOf(r, t), w = way();
  if (w === 'yt') tv.start(l); else if (w === 'sc') { if (t.link?.mine) tv.start(l); } else if (w === 'app' && opensOut(r, t)) openOut(r, t);
};
/* The YouTube app gets the track's video, or a search for it. It waits when there is a list to choose from, or a SoundCloud link. */
const opensOut = (r, t) => { if (t.off) return false; const l = linkOf(r, t); return l ? l.type === 'yt' : !(r.videos || []).length; };
/* away: where to go when the music plays outside Crate. started: playNow has already run. */
const playTrack = async (id, tid, { replace, away, started } = {}) => {
  const r = S.records.get(id), t = r.tracks.find(x => x.id === tid);
  if (t.off) return go(`/link/${id}/${tid}`, replace);
  if (!started) { forgetOnce(); if (!way()) return askWay({ now: () => playNow(r, t), then: () => playTrack(id, tid, { replace, away, started: true }) }); playNow(r, t); }
  const w = way(), l = linkOf(r, t);
  if (w === 'app' && opensOut(r, t)) return away && go(away, replace);
  if (w === 'sc' && t.link?.type !== 'sc' && !t.link?.mine) return go(`/link/${id}/${tid}`, replace);
  if (l && l !== t.link) { const c = structuredClone(r); c.tracks.find(x => x.id === tid).link = l; await saveRecord(c); }
  return go(`/${l ? 'play' : 'link'}/${id}/${tid}`, replace);
};
/* A suggestion plays when it has a video. Otherwise its record opens, ready for the turntable. */
const mixed = replace => {
  const has = (r, t) => t && (linkOf(r, t)); let started = false;
  return { now: (r, t) => { forgetOnce(); started = !!(has(r, t) && way()); if (started) playNow(r, t); }, then: (r, t) => has(r, t) ? playTrack(r.id, t.id, { replace, away: '/record/' + r.id, started }) : go('/record/' + r.id) };
};
/* For Rescan: what a track can be heard from, and playing it inside Crate with the microphone on. now() runs inside the tap. */
export const heardFrom = (id, tid) => { const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); return t && linkOf(r, t)?.type || ''; };
export const hearIt = (id, tid) => {
  const r = S.records.get(id), l = linkOf(r, r.tracks.find(x => x.id === tid));
  return { now: () => { prepare(id, tid); if (!PREVIEW) tv.start(l); }, then: async () => { const c = structuredClone(S.records.get(id)), t = c.tracks.find(x => x.id === tid); if (t.link !== l && JSON.stringify(t.link) !== JSON.stringify(l)) { t.link = l; await saveRecord(c); } return go(`/play/${id}/${tid}`); } };
};
const playAct = r => b => playTrack(r.id, b.dataset.v);

export function main({ id }) {
  const r = S.records.get(id); if (!r) return null; opened(id); let url, dead = false, unbar;
  const line = [r.label, r.year].filter(Boolean).join(', '), src = siteName(r.ref?.src) || 'this page';
  return {
    keep: true,
    html: `<div class="pin">${ib('back', 'Back', 'data-back')}<span class="t cut" aria-hidden="true">${esc(r.title || 'Untitled')}</span>${ib('edit', 'Edit record', `data-go="/edit/${esc(id)}"`)}</div><div class="hero"><div class="sleeve">${vinyl}${cover(r)}${mainStickers(r, 34)}${r.photo ? `<button type="button" class="look" data-a="look" aria-label="See the photo large"><i>${ic('expand', 18)}</i></button>` : ''}</div></div>
    <main class="page" style="padding-top:18px;gap:4px"><h1 style="font-size:28px;overflow-wrap:anywhere">${esc(r.title || (r.todo ? 'Needs info' : 'Untitled'))}</h1><p class="mut">${[esc(r.artist), esc(line)].filter(Boolean).join('. ')}</p>
    ${[r.genre, r.cat].some(Boolean) ? `<p class="mut sm">${esc([r.genre, r.cat].filter(Boolean).join(', '))}</p>` : ''}
    ${r.todo ? `<div style="margin-top:12px">${btn('Fill in the info', 'fill', 's', 'search')}</div>` : ''}<div class="acts" style="margin:14px 0 18px">${btn('Add to crate', 'crate', r.todo ? 'ghost' : '', 'crate')}${btn('Stickers', 'st', 'ghost', 'mood')}${btn('Mix next', 'next', 'ghost', 'pair')}${btn('Rescan', 'scan', 'ghost', 'search')}</div>
    ${r.loc === 'away' ? `<p class="mut sm row" style="margin-bottom:8px">${ic('box', 18)}<span id="aw">Packed away. The sharp photo is in your backup.</span></p>` : ''}
    ${r.tracks.length ? sides(r).map(([k, ts], i) => `<h2 style="margin-top:${i ? 14 : 4}px">${k ? 'Side ' + esc(k) : 'Tracks'}</h2>${ts.map(t => trackRow(r, t)).join('')}`).join('') : `<p class="mut" style="margin:8px 0" id="tr">${r.bare && S.set.discogs ? 'Getting the tracks from Discogs…' : 'No tracks yet.'}</p>${btn('Add the tracks', 'ed', 'ghost s')}`}
    <div class="acts one" style="margin-top:16px">${btn(matchesOf(id, null).length ? `This record mixes well with ${matchesOf(id, null).length}` : 'Add a record that mixes well', 'pair', 'ghost', 'pair')}</div>
    ${r.ref ? `<p class="mut xs" style="margin-top:14px">${r.ref.src === 'discogs' ? 'Data provided by' : 'Release data from'} <a href="${esc(r.ref.url)}" target="_blank" rel="noopener" style="color:inherit">${src}</a></p>` : ''}</main>${tabs('Shelf')}`,
    after: async el => {
      fill(el); const pin = $('.pin', el), hero = $('.hero', el), h1 = $('h1', el), bar = () => { const edge = 60 + parseFloat(getComputedStyle(pin.firstElementChild).marginTop) - 8, top = el.getBoundingClientRect().top + edge; pin.classList.toggle('solid', hero.getBoundingClientRect().bottom < top + 2); pin.classList.toggle('named', h1.getBoundingClientRect().bottom < top + 6); }; el.addEventListener('scroll', bar, { passive: true }); unbar = () => el.removeEventListener('scroll', bar);
      if (!PREVIEW && ['', 'yt'].includes(way())) for (const t of r.tracks) { const l = linkOf(r, t); if (l?.type === 'yt') { tv.warm(l); break; } }
      if (r.bare) tracksNow(id).then(ok => ok && !dead && !sheetState.acts && render()).catch(e => { if (!dead && $('#tr')) $('#tr').textContent = 'No tracks yet. ' + errorText(e); });
      if (!r.photo) return; let b = r.loc === 'here' ? await photoBlob(id) : null;
      if (!b && r.loc !== 'here') { b = await drive.viewSharp(r); if (b && !dead && $('#aw')) $('#aw').textContent = 'Packed away. Sharp photo loaded from your backup.'; }
      const i = $('.sleeve img', el); if (b && !dead && i) { url = URL.createObjectURL(b); const f = new Image(); f.src = url; await f.decode().catch(() => { }); if (!dead) { i.onload = () => i.classList.add('in-view'); i.src = url; sharper(url); } }
    },
    leave: () => { dead = true; unbar?.(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); },
    acts: { look: () => viewPhoto($('.sleeve img')?.src, r.title || 'this record'), fill: () => go('/rescan/' + id), next: () => mixPanel(id, null, mixed(false)), play: playAct(r), fix: b => fixSheet(id, b.dataset.v, render), mix: b => pairSheet(id, b.dataset.v), pair: () => pairStart(id), st: () => go('/stickers/' + id), ed: () => go('/edit/' + id), scan: () => rescanSheet(id), crate: () => crateSheet(id) }
  };
}

const SAY = { load: 'Getting the player ready…', ready: 'Starting…', wait: 'Loading the video…', play: 'Playing from YouTube.', tap: 'Tap the video to start it.' };
/* A name may break after a space, a slash or a dash, never inside a word; a word that is too long ends in dots. */
const words = s => s.split(/(?<=[\s/-])/).map(w => `<span class="w">${esc(w.trimEnd())}</span>${/\s$/.test(w) ? ' ' : '<wbr>'}`).join('');
export function play({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t?.link) return null; const rows = () => { const h = $('#here'); if (h) h.innerHTML = S.records.get(id).tracks.map(x => trackRow(S.records.get(id), x, x.id === tid)).join(''); };
  let stop, measure, gone = false; const player = { pause: pausePlayer, resume: resumePlayer }, worn = t => { const n = M(t.moods).map(m => m.name); return `${dots(t.moods, 24)}<span class="two">${n.length > 2 ? `${words(n[0])} +${n.length - 1}` : words(n.join(', ')) || '<span class="mut">No stickers on this track</span>'}</span>`; }; const now = t => `${t.bpm ? `<span>${t.bpm} BPM</span>` : ''}${t.key ? `<span class="${t.bpm ? 'mut' : ''}">${esc(keyTag(t.key))}</span>` : ''}`;
  const ear = () => hearSheet(id, tid, player, () => { const u = S.records.get(id)?.tracks.find(x => x.id === tid), n = $('#now'); if (u && n) { n.innerHTML = now(u); rows(); } });
  return {
    top: true,
    html: `<main class="held"><div style="flex:none"><div class="row" style="padding:calc(var(--top) + 8px) 18px 12px">${ib('back', 'Back', 'data-back')}<div class="col grow"><h1 class="cut" style="font-size:18px">${esc(t.title || 'Untitled')}</h1><span class="mut sm cut">${esc(r.title)}, ${esc(t.pos)}</span></div></div>
    <div class="player" id="pl" ${t.link.type === 'sc' ? 'style="aspect-ratio:auto;height:300px"' : ''}>${t.link.type === 'yt' ? `<div class="pic" style="background-image:url(https://i.ytimg.com/vi/${esc(t.link.id)}/mqdefault.jpg)"></div><div class="spin"></div>` : ''}</div></div><div class="page" id="pg" style="padding-top:16px;gap:14px">
    <p id="er" class="card" hidden></p><div class="row" style="margin:-14px 0;gap:10px"><p class="mut sm grow" id="say" role="status">${t.link.type === 'yt' ? SAY.load : 'If it does not start by itself, tap the player.'}</p><button type="button" class="wrong" data-a="fix" data-v="${esc(tid)}">Wrong track?</button></div><div class="row wornrow"><span class="row" id="worn">${worn(t)}</span><span class="row"><span class="b num" id="now">${now(t)}</span><button type="button" class="stko" data-a="stick" aria-label="Stickers for this track">${ic('mood', 24)}</button><button type="button" class="earo" data-a="ear" aria-label="Hear the BPM and key">${ic('mic', 24)}</button>${floating.small()}</span></div>
    <div class="acts">${btn('Mix next', 'next', '', 'pair')}${btn('Add to crate', 'crate', 'ghost', 'crate')}${btn('Track info', 'st', 'ghost', 'info')}${btn('Change link', 'ln', 'ghost', 'link')}${btn(`Open in ${outName(t)}`, 'out', 'ghost', 'out', `data-v="${esc(tid)}"`)}</div>${t.link.type === 'yt' ? '<p class="mut xs center" style="margin-top:-4px">YouTube Premium keeps playing with the phone locked</p>' : ''}
    ${t.note ? `<div class="card h" style="align-items:flex-start">${ic('note', 20)}<span class="grow" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(t.note)}</span></div>` : ''}
    <h2>On this record</h2><div style="margin-top:-10px" id="here">${r.tracks.map(x => trackRow(r, x, x.id === tid)).join('')}</div></div></main>`,
    after: el => { if (prepared(id, tid)) setTimeout(() => { if (!gone && !sheetState.acts) ear(); }, 300); $('#dock').innerHTML = floating.html(); floating.start($('#dock'), async bpm => { const c = structuredClone(S.records.get(id)), i = c.tracks.findIndex(x => x.id === tid); c.tracks[i] = withValues(c.tracks[i], { bpm }, 'tap'); await saveRecord(c); /* the page is not drawn again, because that would stop the video */ const u = S.records.get(id).tracks.find(x => x.id === tid); $('#now').innerHTML = now(u); rows(); toast(`${t.pos || 'Track'} saved at ${bpm} BPM`); }); if (PREVIEW) { $('#pl', el).innerHTML = '<div class="empty"><h2>Music plays here in the real app</h2><p class="mut">This look-around copy is not allowed to open the YouTube or SoundCloud player.</p></div>'; return; } stop = embed($('#pl', el), t.link, (what, m) => { const e = $('#er'); if (SAY[what]) { $('#say').textContent = SAY[what]; if (what === 'play') { measure ||= setTimeout(() => { if (!gone && tv.long?.id === t.link.id) heardLength(id, tid, t.link.id, tv.long.s).catch(() => { }); }, 35000); /* past an advert */ e.hidden = true; $('#pl .spin')?.remove(); } /* it would keep turning behind the video */ return; } if (e) { $('#say').textContent = ''; e.hidden = false; e.innerHTML = `<span>${esc(m)}</span><div class="row" style="gap:10px">${btn('YouTube', 'out', 's', 'out', `data-v="${esc(tid)}"`)}${btn('Other video', 'ln', 'ghost s', 'link')}</div>`; } }); }, leave: () => { gone = true; clearTimeout(measure); stop?.(); },
    acts: { stick: () => stickerSheet(id, tid, player, () => { const u = S.records.get(id)?.tracks.find(x => x.id === tid), w = $('#worn'); if (u && w) { w.innerHTML = worn(u); rows(); } }), ear, tap: () => floating.open(), crate: () => trackToCrate(id, tid, player), next: () => mixPanel(id, tid, mixed(true), { pause: pausePlayer, resume: resumePlayer }), mix: b => pairSheet(id, b.dataset.v, rows), fix: b => fixSheet(id, b.dataset.v, rows, tid), st: () => go(`/stickers/${id}/${tid}`), ln: () => go(`/link/${id}/${tid}`), out: b => openOut(r, r.tracks.find(x => x.id === b.dataset.v)), play: b => b.dataset.v === tid ? resumePlayer() : playTrack(id, b.dataset.v, { replace: true }) }
  };
}

const rated = (r, t, vs) => vs.map(v => ({ ...v, l: parseLink(v.uri), f: fit(t.title, `${v.title} ${v.by || ''}`, r.artist) })).filter(v => v.l).sort((a, b) => b.f - a.f).slice(0, 6);
const wordsFor = (r, t) => [r.artist, t.title || r.title].filter(Boolean).join(' ');
const siteFor = (on, q) => on === 'yt' ? ['YouTube', `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`] : ['SoundCloud', `https://soundcloud.com/search?q=${encodeURIComponent(q)}`];
/* Removes a track's link, or says that it never had one, with a way back. */
const notOnline = async (id, tid) => { const was = S.records.get(id).tracks.find(x => x.id === tid).link; await setLink(id, tid, null); toast(was ? 'Link removed' : 'Not online', 'Undo', async () => { const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t?.off) return; const c = structuredClone(r), y = c.tracks.find(x => x.id === tid); delete y.off; if (was) y.link = was; await saveRecord(c); if (!sheetState.acts) render(); }, true); };
/* "Wrong track?": another video, no link at all, or a word that it is right after all. now is the track on the player screen; paint redraws the rows. */
function fixSheet(id, tid, paint, now) {
  const r = S.records.get(id), t = r.tracks.find(x => x.id === tid), l = linkOf(r, t), on = l?.type === 'sc' || way() === 'sc' ? 'sc' : 'yt', words = wordsFor(r, t), [name, url] = siteFor(on, words);
  let vids = rated(r, t, r.videos || []), from = 'Videos listed for this record', note = '', busy = false, done;
  const row = (v, i) => { const cur = v.l.id === l?.id; return `<button type="button" class="fixr" ${cur ? 'aria-current="true"' : ''} data-a="v" data-v="${i}"><span class="im" style="background-image:url(https://i.ytimg.com/vi/${v.l.id}/mqdefault.jpg)">${ic('play', 20)}</span><span class="col grow" style="gap:2px"><span class="b">${esc(v.title)}</span><span class="mut sm">${[v.dur ? mmss(v.dur) : esc(v.by || ''), cur ? tid === now ? 'playing now' : 'used now' : ''].filter(Boolean).join(', ')}</span></span>${cur ? '' : '<span class="b sm" style="color:var(--o);flex:none">Use this</span>'}</button>`; };
  const list = () => `${busy ? '<div class="spin"></div>' : ''}${note ? `<p class="mut" role="status">${esc(note)}</p>` : ''}${vids.length ? `<div class="lab">${from}</div>${vids.map(row).join('')}` : ''}`;
  const show = () => { const b = $('#fixl'); if (b) b.innerHTML = list(); };
  const use = async x => {
    const out = x.type === 'yt' && way() === 'app'; if (!PREVIEW) out ? openOut(r, { ...t, off: false, link: { ...x, mine: true } }) : tv.start(x);
    x = await resolveLink(x); await setLink(id, tid, { ...x, title: x.title || '', mine: true }); await closeSheet(); return out ? render() : go(`/play/${id}/${tid}`, !!now);
  };
  openSheet(`${sheetHead('Find the right one')}<p class="mut" style="margin-top:-10px">${esc(`${t.pos} ${t.title}`.trim())}</p><div id="fixl" class="col" style="gap:10px">${list()}</div>
    <div class="row" style="gap:10px">${on === 'yt' && S.set.yt && !PREVIEW ? btn(`Search ${name}`, 'find', 'ghost s') : `<a class="btn ghost s" href="${url}" target="_blank" rel="noopener"><span>Search ${name}</span></a>`}${btn('Paste a link', 'paste', 'ghost s')}</div>
    ${btn('Not online: remove the link', 'off', 'ghost s')}${t.link ? btn('This is the right one', 'ok', 'none') : ''}`, {
    v: b => { const v = vids[+b.dataset.v]; return v.l.id === l?.id ? closeSheet() : use({ ...v.l, title: v.title }); },
    find: async b => { b.disabled = busy = true; note = ''; show(); try { const v = rated(r, t, await findVideos(words)); if (v.length) { vids = v; from = 'Found on YouTube'; } else note = 'YouTube has nothing under this name.'; } catch (e) { note = e.message; } busy = b.disabled = false; show(); },
    paste: async () => { let x; try { x = await navigator.clipboard.readText(); } catch { await closeSheet(); return go(`/link/${id}/${tid}`); } const p = parseLink(x); if (!p) return toast(x.trim() ? 'What you copied is not a YouTube or SoundCloud track link.' : 'Nothing copied yet. Copy the link first.'); return use(p); },
    off: async () => { await closeSheet(); await notOnline(id, tid); return tid === now ? back('/record/' + id) : paint(); },
    ok: async () => { await closeSheet(); await setLink(id, tid, { ...S.records.get(id).tracks.find(x => x.id === tid).link, mine: true, ok: true }); toast('Kept'); paint(); }
  }, s => { s.setAttribute('aria-label', 'Find the right one'); if (now) done = underVideo(s, { pause: pausePlayer, resume: resumePlayer }); }, () => done?.());
}

const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function link({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t) return null;
  const rate = vs => rated(r, t, vs), words = wordsFor(r, t);
  let vids = rate(r.videos || []), on = t.link?.type === 'sc' || way() === 'sc' ? 'sc' : 'yt', from = 'Videos listed for this record', busy = false, note = '', gone = false;
  const site = () => siteFor(on, words);
  const body = () => `${on === 'yt' && busy ? '<div class="spin"></div>' : ''}${on === 'yt' && note ? `<p class="mut">${esc(note)}</p>` : ''}${on === 'yt' && vids.length ? `<div class="lab">${from}</div>${vids.map((v, i) => `<button type="button" class="vid ${v.l.id === t.link?.id ? 'on' : ''}" data-a="v" data-v="${i}"><span class="im" style="background-image:url(https://i.ytimg.com/vi/${v.l.id}/mqdefault.jpg)">${ic('play', 22)}</span><span class="col grow"><span class="b">${esc(v.title)}</span>${v.dur || v.by ? `<span class="mut sm">${v.dur ? mmss(v.dur) : esc(v.by)}</span>` : ''}<span class="here">Listen here</span></span></button>`).join('')}` : ''}
    <div class="card" style="gap:12px"><span class="b lg">${vids.length && on === 'yt' ? 'Not the right one?' : 'Two steps, once per track'}</span><span><b>1.</b> Find the track, tap Share, then Copy link.</span><a class="btn s" href="${site()[1]}" target="_blank" rel="noopener" style="${vids.length && on === 'yt' ? 'background:var(--sf2);color:var(--ink)' : ''}">${ic('search', 20)}<span>Find it on ${site()[0]}</span></a><span><b>2.</b> Come back here and tap Paste and listen.</span>${btn('Paste and listen', 'paste', 'ghost s', 'play')}</div>
    ${on === 'yt' && !S.set.yt ? `<button type="button" class="link sm mut" data-go="/autofill">Let Crate find the tracks by itself${ic('next', 16)}</button>` : ''}`;
  const use = async l => {
    const out = l.type === 'yt' && way() === 'app'; if (!PREVIEW) out ? openOut(r, { ...t, off: false, link: { ...l, mine: true } }) : tv.start(l);
    l = await resolveLink(l); await setLink(id, tid, { ...l, title: l.title || '', mine: true }); out ? back('/record/' + id) : go(`/play/${id}/${tid}`, true);
  };
  const foot = () => !!$('#ln')?.value.trim();
  const up = () => { if (gone) return; $('#bd').innerHTML = body(); $('#use').hidden = !foot(); };
  const hunt = async () => {
    if (PREVIEW || !S.set.yt || !words || linkOf(r, t) || vids.some(v => sameTrack(r, t, v.title))) return; busy = true; up();
    try { const v = rate(await findVideos(words)); vids = [...v, ...vids]; from = 'Found on YouTube'; note = v.length ? v[0].f < .5 ? 'No clear match. Check before you pick one.' : '' : 'YouTube has nothing under this name. Try SoundCloud.'; } catch (e) { note = e.message; }
    busy = false; up();
  };
  return {
    html: `<main class="page">${head(`Play ${esc(t.pos)} ${esc(t.title)}`, true)}${seg([['yt', 'YouTube'], ['sc', 'SoundCloud']], on, 'on')}<div id="bd" class="col" style="gap:16px">${body()}</div>
    <div class="field"><label for="ln">Or put the link here</label><input class="in" id="ln" style="height:50px" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="YouTube or SoundCloud link"></div>${btn('Listen here', 'use', 's', 'play', 'id="use" hidden')}
    ${t.off ? '' : btn(t.link ? 'Not online: remove the link' : 'This track is not online', 'rm', 'none')}</main>${tabs('Shelf')}`,
    after: el => { $('#ln', el).oninput = () => { $('#use').hidden = !foot(); }; hunt(); }, leave: () => { gone = true; gone = true; },
    acts: {
      on: b => { on = b.dataset.v; document.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); up(); }, v: b => { const v = vids[+b.dataset.v]; return use({ ...v.l, title: v.title }); },
      paste: async () => { let x; try { x = await navigator.clipboard.readText(); } catch { $('#ln').focus(); return toast('Press and hold in the box, then tap Paste.'); } const l = parseLink(x); if (!l) return toast(x.trim() ? 'What you copied is not a YouTube or SoundCloud track link.' : 'Nothing copied yet. Copy the link first.'); await use(l); },
      use: async b => { const x = $('#ln').value.trim(), l = parseLink(x); if (!l) return toast('That is not a YouTube or SoundCloud track link.'); b.disabled = true; try { await use(l); } finally { b.disabled = false; } },
      rm: async () => { await notOnline(id, tid); back('/record/' + id); }
    }
  };
}
