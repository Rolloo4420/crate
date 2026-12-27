import { keySheet, keysNow } from '../keyshow.js';
import { toastUp, $, here, view, esc, ic, ib, btn, goBtn, head, tabs, field, li, bar, logo, fmt, plural, bytes, ago, openSheet, closeSheet, sheetHead, toast, ask } from '../ui.js';
import { moreOpened, takeUpdate } from '../updates.js';
import * as db from '../db.js';
import { S, M, list, moods, real, unsaved, health, setting, start, planSplit, applySplit, clearShelves, shelves, shelfRecords, saveThing, saveRecord, putRecords, deleteRecords, deleteThing, dropPhotos, usedBytes, filtered, blank, newTrack, norm, shelfColor } from '../store.js';
import { canFolder, folder, pickFolder, saveToFolder, planParts, buildPart, markSaved, handOver, canPick, fileName, lookInside, restoreSet, verifyFiles, unpackFiles } from '../backup.js';
import * as drive from '../drive.js';
import { loadImage, makePhoto } from '../photo.js';
import { findVideos } from '../lookup.js';
import { WAYS, askWay } from './where.js';
import { readRekordbox, forgetRekordbox, fillShelf, askWeb } from '../tempo.js';
import { cover, fill, grid } from '../covers.js';
import { VERSION, SPLIT_AT, PREVIEW } from '../config.js';
import { go, back, render, fail } from '../app.js';
import { tokenSteps, tokenField, saveToken } from './collection.js';
import { fresh, moodChips, toggleMood } from './shelf.js';

const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => PREVIEW || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let prompt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
const tick = (t = '') => p => { const x = $('#prog'); if (x) x.innerHTML = `${bar(p * 100, 'var(--o)')}<span class="mut sm num">${t} ${Math.round(p * 100)}%</span>`; };
const pick = multiple => new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.multiple = multiple; i.hidden = true; const end = x => { i.remove(); r(x); }; i.onchange = () => end([...i.files]); i.oncancel = () => end([]); document.body.append(i); i.click(); });
let awake; const busy = async fn => { try { awake = await navigator.wakeLock?.request('screen')?.catch(() => null); return await fn(); } finally { awake?.release?.()?.catch(() => { }); awake = null; } };

/* ---- starting ---- */
export function welcome() {
  if (S.set.started) return null;
  const dash = '<div style="aspect-ratio:1;border:2px dashed var(--line);border-radius:5px"></div>';
  return {
    html: `<main class="full"><div class="row" style="gap:10px;margin-bottom:8px">${logo(38, 9)}<span class="fam" style="font-size:22px">Crate</span></div><div class="four" style="margin-bottom:14px">${dash.repeat(!installed() && iOS ? 4 : 8)}</div>
    <h1>Your records, ready for the gig</h1><p class="mut lg">Take a picture of each record, stick your moods on it, and pack a crate for the night.</p>
    ${!installed() && iOS ? `<div class="card h">${ic('info')}<span class="grow">First, add Crate to your Home Screen: tap Share, then <b>Add to Home Screen</b>, and open it from there. Otherwise iPhone can clear your records after a week without use.</span></div>` : ''}
    <div class="col" style="gap:10px;margin-top:auto;padding-top:16px">${btn('Start my shelf', 'go')}${btn('Look around with sample records', 'demo', 'ghost')}${btn('Bring back a backup', 'back', 'none')}</div></main>`,
    acts: { go: async () => { await start(); go('/', true); }, back: () => go('/restore'), demo: async b => { b.disabled = true; $('span', b).textContent = 'Setting up…'; await addSamples(); go('/', true); } }
  };
}
export async function addSamples() {
  const { default: X } = await import('../samples.js'), ids = []; await start();
  for (const [i, x] of X.entries()) {
    const url = new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 100 100">${x.svg}</svg>`], { type: 'image/svg+xml' }), img = await loadImage(url);
    const r = { ...blank(), id: 'demo-' + i, demo: true, title: x.t, artist: x.a, label: x.label, genre: x.genre, year: String(x.year), cat: 'NV ' + String(i + 7).padStart(3, '0'), moods: x.m.filter(m => S.moods.has(m)), added: Date.now() - i * 1000 };
    r.tracks = x.tr.map(([n, b], k) => ({ ...newTrack('AB'[Math.floor(k / Math.ceil(x.tr.length / 2))] + (k % Math.ceil(x.tr.length / 2) + 1)), id: `demo-${i}-${k}`, title: n, bpm: b, len: 300 + (i * 37 + k * 53) % 150, moods: r.moods.slice(k % 2, k % 2 + 1) }));
    await saveRecord(r, await makePhoto(img, { x: 0, y: 0, s: img.naturalWidth })); ids.push(r.id);
  }
  const d = new Date(), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await saveThing('crates', { id: 'demo-crate', demo: true, name: 'Boat party', date: iso, created: Date.now(), order: null, items: [0, 3, 6, 9, 8, 1, 7].map((n, k) => ({ rid: 'demo-' + n, marks: k % 2 ? [] : [`demo-${n}-0`] })) });
}
const samples = () => list('records').filter(r => r.demo);

/* ---- more ---- */
export async function more() {
  moreOpened();
  drive.warm(); // Google's window only opens straight from a tap, so its script has to be here already
  const h = await health(), s = samples().length;
  const line = { temporary: 'This browser is not saving anything', pending: `${plural(h.pend, 'photo')} still to bring back`, backup: `${plural(h.un, 'record is', 'records are')} not backed up yet`, meta: 'Crates or moods changed since your last backup', pack: 'This phone is low on space', split: 'Your collection is ready to be split', good: h.recs ? 'All good' : 'Nothing to look after yet' }[h.advice];
  return {
    keep: true,
    html: `<main class="page" style="gap:10px">${head('More', false, `<span class="mut sm">Version ${VERSION}</span>`)}<div class="card o h upd-card"><span class="col grow"><span class="b lg">A new version is ready</span><span class="sm">Your records stay safe.</span></span><button type="button" class="btn" data-a="upd">Update</button></div><div class="card" style="gap:12px"><div class="col"><span class="b lg">Back up your collection</span><span class="mut sm">${h.last ? 'Last backup: ' + ago(h.last) : 'No backup yet. A copy keeps your records safe if you lose this phone.'}</span></div>
    ${drive.available() ? btn('Back up with Google', 'dr', '', 'cloud') + goBtn('Save a backup file', '/backup', 'ghost', 'file') : btn('Back up now', 'bk', '', 'file')}${goBtn('Restore from a backup', '/restore', 'ghost', 'box')}</div><button type="button" class="card h" style="align-items:center;margin-bottom:6px" data-go="/health"><span class="${h.advice === 'good' ? 'ok' : 'warn'}">${ic('heart', 28)}</span><span class="col grow"><span class="b lg">Collection health</span><span class="mut sm">${line}</span></span>${ic('next', 18)}</button>
    <div>${li('split', 'Shelves', S.shelves.size ? plural(S.shelves.size, 'shelf', 'shelves') : 'Split or pack away', 'data-go="/shelves"')}${li('play', 'Where to listen', WAYS[S.set.listen]?.[1] || 'Crate asks when you tap Listen', 'data-a="way"')}${li('pair', 'How keys are shown', keysNow(), 'data-a="keys"')}${li('search', 'Autofill', S.set.discogs ? 'Using Discogs' : 'Using MusicBrainz. Discogs knows more vinyl', 'data-go="/autofill"')}${li('disc', 'Discogs collection', 'Bring in every record you listed there', 'data-go="/discogs"')}${li('mood', 'Moods and stickers', plural(moods().length, 'mood'), 'data-go="/moods"')}${installed() ? '' : li('plus', 'Add Crate to your Home Screen', 'Opens like an app, and keeps your records safer', 'data-a="inst"')}${s ? li('trash', 'Remove the sample records', `${plural(s, 'made-up record')}`, 'data-a="demo"', '') : ''}${li('play', 'Watch the intro', 'What Crate does, in 20 seconds', 'data-a="intro"', '')}${li('info', 'About Crate', 'Version ' + VERSION, 'data-go="/about"')}</div></main>${tabs('More')}`,
    acts: { upd: takeUpdate, intro: () => window.crateIntro?.(), keys: () => keySheet(() => render()), way: () => askWay({ change: true, then: () => render() }),
      /* after the first time nobody needs the steps again, so this goes straight to saving */
      dr: async b => { b.disabled = true; try { await driveNow(); if (here() === '/more') await keepPlace(render); } finally { b.disabled = false; } },
      bk: async () => { if (S.set.lastBackup && real().length) await quick(); else await go('/backup'); },
      demo: async () => { if (!await ask('Remove the sample records?', 'Only the made-up ones go, along with the sample crate. Your own records stay.', 'Remove them')) return; await deleteRecords(samples().map(r => r.id)); if (S.crates.get('demo-crate')) { const c = S.crates.get('demo-crate'); if (!c.items.length) await deleteThing('crates', c.id); else { delete c.demo; await saveThing('crates', c); } } render(); toast('Removed'); },
      inst: () => { if (prompt) { prompt.prompt(); prompt = null; return; } openSheet(`${sheetHead('Add to your Home Screen')}<ol class="lg" style="margin:0;padding-left:22px;line-height:1.7">${iOS ? '<li>Tap the Share button in Safari.</li><li>Scroll and tap <b>Add to Home Screen</b>.</li><li>Open Crate from its icon.</li>' : '<li>Open your browser menu.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>'}</ol>${iOS && real().length ? '<p class="card" style="background:var(--sf2)">The Home Screen app starts with an empty shelf. Save a backup file here first, then restore it there.</p>' : ''}${btn('Got it', 'k')}`, { k: closeSheet }); }
    }
  };
}
export function about() {
  return { html: `<main class="page">${head('About Crate', true)}<div class="row">${logo(64, 15)}<div class="col"><span class="b lg">Crate ${VERSION}</span><span class="mut sm">Your collection stays on your phone and in your own backup.</span></div></div><p class="mut xs">Window ${innerWidth} × ${innerHeight}, screen ${screen.width} × ${screen.height}${videoTime()}</p><div class="card sm"><p>Music plays from YouTube and SoundCloud in their own players. Nothing is saved on your phone.</p><p>This application uses Discogs' API but is not affiliated with, sponsored or endorsed by Discogs. “Discogs” is a trademark of Zink Media, LLC.</p><p>BPM and key data from <a href="https://getsongbpm.com" target="_blank" rel="noopener" style="color:inherit">GetSongBPM</a>, when you connect it.</p><p>Release data also comes from MusicBrainz, a community-maintained open encyclopedia of music.</p><p>Barcode reading by ZXing (Apache 2.0). Label reading by PaddleOCR and RapidOCR (Apache 2.0) with ONNX Runtime (MIT), on your phone. Typefaces Inter and Familjen Grotesk (SIL Open Font License).</p></div></main>` };
}
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');
export function autofill() {
  return {
    html: `<main class="page">${head('Autofill', true)}<p class="lg">Crate looks up a record by its catalogue number, barcode or title and fills in the details and tracks.</p>
    <div class="card"><span class="b lg">Discogs</span><span class="${S.set.discogs ? 'ok' : 'mut'} sm">${S.set.discogs ? 'Connected' : 'Best for vinyl. Needs a free token from your own Discogs account.'}</span>${tokenSteps}${tokenField(S.set.discogs || '')}${btn('Save token', 'save')}${S.set.discogs ? btn('Remove token', 'rm', 'none') : ''}</div><p class="mut sm">Without a token, Crate uses MusicBrainz, which needs no account but knows fewer records. The token stays on this phone and is never put in a backup.</p>
    <div class="card"><span class="b lg">YouTube</span><span class="${S.set.yt ? 'ok' : 'mut'} sm">${S.set.yt ? 'Connected' : 'Finds a video for each track, so you only tap play. Needs a free key from your own Google account, no card needed. 100 searches a day.'}</span><ol style="margin:0;padding-left:20px;line-height:1.6"><li><a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener" style="color:var(--ink)">Open YouTube Data API</a>, sign in, make a project if asked, and tap <b>Enable</b>.</li><li><a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener" style="color:var(--ink)">Open Credentials</a>, tap <b>Create credentials</b>, then <b>API key</b>.</li><li>Copy the key and paste it here.</li></ol>${field('Your key', 'yk', S.set.yt || '', 'autocapitalize="off" spellcheck="false" type="password"')}${btn('Save key', 'ysave')}${S.set.yt ? btn('Remove key', 'yrm', 'none') : ''}</div>
    <h2>BPM and key</h2>
    <p class="mut">The quickest way needs no set-up: open a record, tap Rescan, and let your phone listen while it plays.</p>
    <div class="card"><span class="b lg">GetSongBPM</span><span class="${S.set.gsb ? 'ok' : 'mut'} sm">${S.set.gsb ? 'Connected' : 'An online list of BPM and key. Free with your own key. Expect gaps for underground records.'}</span><ol style="margin:0;padding-left:20px;line-height:1.6"><li><a href="https://getsongbpm.com/api" target="_blank" rel="noopener" style="color:var(--ink)">Open GetSongBPM</a> and ask for a key with your email.</li><li>Website: <span style="overflow-wrap:anywhere">${esc(SITE)}</span></li><li>Backlink: <span style="overflow-wrap:anywhere">${esc(SITE)}credits.html</span></li><li>Paste the key from their email here.</li></ol>${field('Your key', 'gk', S.set.gsb || '', 'autocapitalize="off" spellcheck="false" type="password"')}${btn('Save key', 'gsave')}${S.set.gsb ? btn('Remove key', 'grm', 'none') : ''}</div>
    <div class="card"><span class="b lg">rekordbox</span><span class="${S.set.rb ? 'ok' : 'mut'} sm">${S.set.rb ? `${plural(S.set.rb, 'track')} loaded` : 'Only useful for records you also have as files on a computer.'}</span><ol style="margin:0;padding-left:20px;line-height:1.6"><li>In rekordbox on your computer, choose <b>File</b>, then <b>Export Collection in xml format</b>.</li><li>Send that file to your phone, with AirDrop or iCloud Drive for example.</li><li>Choose it here. Crate fills in only what is empty.</li></ol>${btn(S.set.rb ? 'Choose a newer file' : 'Choose the file', 'rb')}${S.set.rb ? btn('Remove it from this phone', 'rbrm', 'none') : ''}</div></main>`,
    acts: { save: async () => { if (!await saveToken()) return; toast('Discogs is on'); back('/more'); }, rm: async () => { await setting({ discogs: null }); render(); },
      ysave: async () => { const k = $('#yk').value.trim(); if (!/^[\w-]{30,60}$/.test(k)) return toast('That does not look like a YouTube key.'); if (!PREVIEW) try { await findVideos('vinyl', k); } catch (e) { if (e.code !== 'quota') return toast(e.code === 'net' ? e.message : 'YouTube did not accept that key. Check that the YouTube Data API is enabled.'); } await setting({ yt: k }); toast('YouTube search is on'); back('/more'); }, yrm: async () => { await setting({ yt: null }); render(); },
      rb: async b => { const [f] = await pick(false); if (!f) return; b.disabled = true; $('span', b).textContent = 'Reading…'; try { const n = await busy(() => readRekordbox(f)); await setting({ rb: n }); const got = await fillShelf(); toast(`${plural(n, 'track')} read. ${got ? `${plural(got, 'track')} on your shelf filled in.` : 'None match your shelf yet.'}`); } finally { await keepPlace(render); } }, rbrm: async () => { await forgetRekordbox(); await setting({ rb: 0 }); keepPlace(render); },
      gsave: async () => { const k = $('#gk').value.trim(); if (!/^[\w-]{16,80}$/.test(k)) return toast('That does not look like a GetSongBPM key.'); if (!PREVIEW) try { await askWeb('Metallica', 'One', k); } catch (e) { return toast(e.message); } await setting({ gsb: k }); toast('GetSongBPM is on'); keepPlace(render); }, grm: async () => { await setting({ gsb: null }); keepPlace(render); } }
  };
}

/* ---- backup ---- */
let part = null; // {parts, i, built}
/* Short numbered steps. Open for someone who has never done it, folded away after that. */
const steps = (title, open, xs) => `<details class="steps" ${open ? 'open' : ''}><summary>${title}</summary><ol>${xs.map(x => `<li><span>${x}</span></li>`).join('')}</ol></details>`;
const FILE_STEPS = iOS ? ['Tap <b>Back up now</b>.', 'Choose <b>Save to Files</b>.', 'Pick <b>iCloud Drive</b>, then tap <b>Save</b>.'] : canPick ? ['Tap <b>Save a copy</b>.', 'Open the menu at the top left, choose <b>Drive</b>, then <b>Save</b>.'] : ['Tap <b>Back up now</b>. The file goes to your <b>Downloads</b>.', 'Move a copy off this phone, for example to Google Drive or your computer.'];
const DRIVE_STEPS = ['Tap <b>Back up with Google</b>.', 'Choose your Google account and allow access. Crate can only see files it made itself.', 'That is all. Crate now saves new changes by itself while it is open.'];
export async function backup() {
  const fold = await folder();
  const n = real().length, un = unsaved().length, on = !!S.set.drive, run = drive.running(), pk = real().filter(r => r.photo && r.loc !== 'here').length;
  const prog = () => { const p = drive.running(); return p ? `${bar(p.of ? p.done / p.of * 100 : 3, 'var(--o)')}<span class="sm num">${p.of ? `${fmt(p.done)} of ${fmt(p.of)} photos ${p.what === 'backup' ? 'saved' : 'back'}. Keep Crate open.` : 'Checking your Drive…'}</span>` : ''; };
  const onDrive = () => { const x = $('#dr'); if (!x) return; if (drive.running()) x.innerHTML = prog(); else render(); };
  const lost = pk ? `<span class="mut sm">${plural(pk, 'packed or waiting photo is', 'packed or waiting photos are')} not on this phone, so only the small covers go in. Keep the older backup that has them.</span>` : '', none = n ? '' : 'disabled';
  const top = (icon, t, sub) => `<div class="row">${ic(icon, 28)}<div class="col grow"><span class="b lg">${t}</span><span class="mut sm">${sub}</span></div></div>`, pg = '<div id="prog" class="col" style="gap:8px"></div>', first = !S.set.lastBackup && !drive.available();
  const ready = () => `<span class="ok b">${part.parts.length > 1 ? `Part ${part.i + 1} of ${part.parts.length} is ready` : 'Your backup is ready'}, ${bytes(part.built.blob.size)}</span>${btn(part.parts.length > 1 ? `Save part ${part.i + 1}` : 'Save it', 'give')}<span class="mut sm">${iOS ? 'Choose Save to Files, then iCloud Drive.' : canPick ? 'Choose Drive in the menu, then Save.' : 'It goes to your Downloads.'}</span>`;
  const card = x => `<div class="card" style="gap:14px">${x}</div>`;
  /* iPhone and older Android: a file, one tap each time. Newer Android: a folder it fills by itself, and a copy elsewhere now and then. */
  const fileCard = () => canFolder ? card(top('file', 'Save on this phone by itself', fold ? `In your folder ${esc(fold.name)}` : 'Choose a folder once, Crate does the rest') + lost + (part ? '' : pg) + (fold ? btn('Back up now', 'file', '', '', none) + '<span class="mut sm">Crate also saves here by itself once a day when something changed, and keeps the newest three.</span>' + btn('Change folder', 'fold', 'none s') : btn('Choose a folder', 'fold', '', '', none) + '<span class="mut sm">Make a new one, for example Crate inside Documents.</span>'))
    + card(top('cloud', 'Keep a copy off this phone', 'In case you lose it') + (part?.built ? ready() : steps('How to do it', false, FILE_STEPS) + (part ? pg : '') + btn('Save a copy', 'copy', 'ghost', '', none)))
    : card(top('file', iOS ? 'Save to iCloud Drive' : 'Save a backup file', iOS ? 'So it is safe even if you lose this phone' : 'Everything in one file') + (part?.built ? ready() : steps('How to do it', first, FILE_STEPS) + lost + pg + btn('Back up now', 'file', drive.available() ? 'ghost' : '', '', none)));
  drive.warm();
  return {
    html: `<main class="page">${head('Backup', true)}<div class="card l" style="gap:4px"><span class="big">${n ? un ? `${plural(un, 'record')} not backed up` : 'Everything is backed up' : 'No records yet'}</span><span>Last backup: ${ago(S.set.lastBackup)}</span></div>
    ${drive.available() ? `<div class="card" style="gap:14px"><div class="row">${ic('cloud', 28)}<div class="col grow"><span class="b lg">Google Drive</span><span class="${on ? 'ok' : 'mut'} sm">${on ? drive.signedIn() ? 'Connected' : 'Connected, sign in to continue' : 'Free with any Google account. No Drive app needed.'}</span></div></div>${on ? '' : steps('How to do it', !S.set.lastBackup, DRIVE_STEPS)}<div id="dr" class="col" style="gap:8px">${prog()}</div>${on ? '<span class="mut sm">Saves by itself while Crate is open. Google may ask for one tap to carry on, about once an hour.</span>' : ''}${btn(on ? un ? `Back up ${plural(un, 'new record')}` : 'Back up now' : 'Back up with Google', 'drive', '', '', run ? 'disabled' : '')}${on ? btn('Disconnect', 'off', 'none s') : ''}</div>` : ''}
    ${fileCard()}${li('box', 'Restore from a backup', 'Bring everything back to this phone', 'data-go="/restore"')}${backupList()}</main>`,
    after: () => addEventListener('crate-drive', onDrive), leave: () => { removeEventListener('crate-drive', onDrive); if (here() !== '/backup') part = null; },
    acts: {
      drive: () => driveNow(), off: async () => { if (await ask('Disconnect Google Drive?', 'The backup already in your Drive stays there.', 'Disconnect')) { await drive.disconnect(); render(); } },
      file: async b => { if (PREVIEW) return toast('This look-around copy cannot save files. The real app can.'); b.disabled = true; try { await makeFile(); } finally { b.disabled = false; } },
      copy: async b => { b.disabled = true; try { await makeFile(true); } finally { b.disabled = false; } },
      fold: async () => { if (await pickFolder()) await makeFile(); },
      give: () => give()
    }
  };
}
const when = ts => { const d = new Date(ts), day = x => new Date(x).setHours(0, 0, 0, 0), n = Math.round((day(Date.now()) - day(ts)) / 864e5); return `${n === 0 ? 'Today' : n === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };
function backupList() {
  const all = S.set.backups || []; if (!all.length) return '';
  const row = (b, i) => `<div class="col" style="padding:12px 0;border-bottom:1px solid var(--line);gap:2px"><span class="row" style="gap:10px"><span class="b grow">${when(b.at)}</span><span class="num">${plural(b.n, 'record')}</span></span><span class="mut xs" style="overflow-wrap:anywhere">${i ? '' : '<span class="ok b">Newest</span>, '}${esc(fileName(b).replace(/-part-1-of-\d+/, ''))}${b.of > 1 ? `, in ${b.of} parts` : ''}</span></div>`;
  return `<div><h2>Your backups</h2><p class="mut sm" style="margin:4px 0 2px">${real().some(r => r.photo && r.loc === 'away') ? 'Each one holds your whole collection. Keep an older one too: it has the sharp photos of the records you packed away.' : 'Each one holds your whole collection, so you only ever need the newest.'}</p>${all.slice(0, 3).map(row).join('')}${all.length > 3 ? `<details class="steps"><summary>${plural(all.length - 3, 'older backup')}</summary>${all.slice(3).map((b, i) => row(b, i + 3)).join('')}</details>` : ''}</div>`;
}
async function give() {
  const { built, i, parts } = part; if (!await handOver(built.name, built.blob)) return toast('Not saved yet. Tap Save it when you are ready.');
  const last = i === parts.length - 1; await markSaved(built.saved, built.metaAt, last, { at: part.set, n: part.total, of: parts.length }); if (last) { part = null; await keepPlace(render); toast('Backup saved'); } else { await build(i + 1); await giveNow(); }
}
/* A phone opens its save screen only soon after a tap. If packing took longer than that, the Save it button is there instead. */
const giveNow = async () => { if (part?.built && here() === '/backup' && navigator.userActivation?.isActive) await give(); };
const makeFile = async copy => { if (PREVIEW) return toast('This look-around copy cannot save files. The real app can.'); 
  if (!copy && await folder()) { try { if (await busy(() => saveToFolder(true, tick('Packing')))) toast('Backup saved'); } catch (e) { fail(e.name === 'NotFoundError' ? new Error('That folder is gone. Choose another one.') : e); } if (here() === '/backup') await keepPlace(render); return; }
  await build(0); await giveNow(); };
/* from a tap anywhere in the app straight to saving */
const quick = async () => { await go('/backup'); await makeFile(); };
const keepPlace = async f => { const y = view().scrollTop; await f(); view().scrollTop = y; };
async function build(i) {
  const parts = i ? part.parts : planParts(); const mine = part = { parts, i, built: null, set: i ? part.set : Date.now(), total: i ? part.total : real().length }; if (i) await keepPlace(render);
  const built = await busy(() => buildPart(parts[i], i, parts.length, tick('Packing'), mine.set, mine.total)); if (part === mine) { part.built = built; await keepPlace(render); }
}
async function driveNow() {
  await drive.signIn();
  if (!S.set.drive) { const p = await drive.peek(); if (p) return offer(p); }
  await busy(() => drive.backup()); toast('Everything is backed up'); drive.fetchPending().catch(fail);
}
let looked = null; // {sets, unread, on}: backup files chosen, before anything is restored
let found = null; const offer = p => { found = p; return here() === '/restore' ? render() : go('/restore'); };
export function restore() {
  const f = found, k = looked; drive.warm(); if (k) return chosen(k);
  const onDrive = () => { const p = drive.running(), x = $('#prog'); if (p?.of && x) x.innerHTML = `${bar(p.done / p.of * 100, 'var(--o)')}<span class="mut sm num">${fmt(p.done)} of ${fmt(p.of)} photos back</span>`; };
  return {
    html: `<main class="page foot2">${head('Restore', true)}<h1 style="margin-top:6px">Bring your collection back</h1><p class="mut lg">${f ? real().length ? 'This Drive already has a Crate backup. It will be joined with the records on this phone, and nothing here is lost.' : 'This phone has no records saved, but your backup does.' : 'Choose where your backup is. Records already on this phone stay, and the newest edit of each one is kept.'}</p>
    ${f ? `<div class="card h" style="align-items:center">${ic('cloud', 28)}<div class="col grow"><span class="b lg">${plural(f.count, 'record')}</span><span class="mut sm">Google Drive, ${ago(f.made)}</span></div></div>` : ''}${f ? '' : `${drive.available() ? `<div class="card">${steps('From Google Drive', true, ['Tap <b>Restore from Google Drive</b> below.', 'Choose the same Google account you backed up with.', 'Tap <b>Restore my collection</b> and keep Crate open until the photos are in.'])}</div>` : ''}<div class="card">${steps(drive.available() ? 'From a backup file' : 'How to do it', !drive.available(), ['Tap <b>Choose my backup</b> below.', `Open ${iOS ? '<b>iCloud Drive</b>' : 'the folder you chose, <b>Drive</b>'}, or wherever you saved it.`, 'Tap <b>Select</b> and choose your <b>crate-backup</b> files. Not sure which? Choose them all, and Crate finds the newest.'])}</div>${installed() ? '' : '<p class="mut">Moving to a new phone? Add Crate to your Home Screen first, then restore from there.</p>'}`}<div id="prog" class="col" style="gap:8px"></div></main>
    <div class="foot">${f ? btn('Restore my collection', 'yes') : drive.available() ? btn('Restore from Google Drive', 'drive', '', 'cloud') : ''}${btn(drive.available() ? 'Use a backup file' : 'Choose my backup', 'file', drive.available() ? 'ghost' : '', 'file')}${!S.set.started ? btn('Start a new shelf', 'new', 'none') : ''}</div>`,
    after: () => addEventListener('crate-drive', onDrive), leave: () => { removeEventListener('crate-drive', onDrive); if (here() !== '/restore') found = looked = null; },
    acts: {
      new: async () => { await start(); go('/', true); },
      drive: async () => { await drive.signIn(); const had = S.set.drive; if (had) await setting({ drive: null }); const p = await drive.peek(); if (!p) return toast('There is no Crate backup in this Google Drive yet.'); offer(p); },
      yes: async b => { b.disabled = true; await drive.adopt(f); toast(`${plural(f.count, 'record')} back. Photos are coming in.`); const bad = await busy(() => drive.fetchPending()); await go('/', true); toast(bad ? `${plural(bad, 'photo')} could not be found in the backup.` : 'Your collection is back'); },
      file: async b => {
        const files = await pick(true); if (!files.length) return; b.disabled = true;
        try { looked = { ...await busy(() => lookInside(files)), on: 0 }; await render(); } finally { b.disabled = false; }
      }
    }
  };
}

/* The chosen files, newest picked already. Nothing changes until the button is tapped. */
function chosen(k) {
  const s = k.sets[k.on], more = k.sets.length > 1;
  return {
    html: `<main class="page foot2">${head('Restore', true)}<h1 style="margin-top:6px">${more ? k.on ? 'An older backup' : 'Found your newest backup' : 'Found your backup'}</h1>
    <div class="card l" style="gap:4px"><span class="big">${when(s.at)}</span><span>${plural(s.n, 'record')}</span></div>
    ${s.missing > 0 ? `<p class="card o">This backup came in ${s.of} parts and ${s.missing} ${s.missing === 1 ? 'is' : 'are'} not here yet. Choose all ${s.of} together to get everything back.</p>` : ''}
    ${k.unread.length ? `<p class="warn">Could not read ${k.unread.map(esc).join(', ')}. It may be damaged or not a Crate backup.</p>` : ''}
    <p class="mut">Records already on this phone stay, and the newest edit of each one is kept.</p>
    ${more ? `<details class="steps" ${k.on ? 'open' : ''}><summary>Use a different one</summary>${k.sets.map((x, i) => li(i === k.on ? 'check' : 'file', when(x.at), `${plural(x.n, 'record')}${i ? '' : ', newest'}`, `data-a="set" data-v="${i}" aria-pressed="${i === k.on}"`, '')).join('')}</details>` : ''}<div id="prog" class="col" style="gap:8px"></div></main>
    <div class="foot">${btn('Bring it back', 'go')}${btn('Choose other files', 'again', 'ghost')}</div>`,
    leave: () => { if (here() !== '/restore') looked = null; }, back: () => { looked = null; render(); },
    acts: {
      set: b => { k.on = +b.dataset.v; render(); }, again: () => { looked = null; render(); },
      go: async b => {
        b.disabled = true;
        try { const r = await busy(() => restoreSet(s, k.sets.filter(x => x !== s), tick('Bringing back'))); looked = null; await go('/', true); toast(r.missing > 0 ? `${plural(r.count, 'record')} back. ${plural(r.missing, 'part')} of this backup still missing: restore it too.` : r.bad ? `${plural(r.count, 'record')} back, but ${plural(r.bad, 'photo')} were damaged.` : `${plural(r.count, 'record')} back on your shelf`); } finally { b.disabled = false; $('#prog') && ($('#prog').innerHTML = ''); }
      }
    }
  };
}

/* ---- health ---- */
/* How long the last video took to start, to see on a real phone where the time goes. */
const videoTime = () => { try { const [a, b] = JSON.parse(localStorage.getItem('crate-yt')), s = x => (x / 1000).toFixed(1); return `<br>Last video started after ${s(b)} s${a ? `, ${s(a)} s of it for the player` : ''}`; } catch { return ''; } };
export async function healthScreen() {
  const h = await health(), first = shelves().find(s => !s.packed && shelfRecords(s.id).length), frees = first ? shelfRecords(first.id).reduce((n, r) => n + (r.loc === 'here' && r.photo ? r.photo.size : 0), 0) : 0;
  const card = (c, t, p, b) => `<div class="card ${c}"><span class="big">${t}</span><span style="font-size:16px">${p}</span>${b}</div>`;
  const top = {
    temporary: () => card('o', 'Nothing is being saved', 'This browser is in private mode or blocks storage. Open Crate in a normal window, or from your Home Screen.', ''),
    pending: () => card('o', `${plural(h.pend, 'photo is', 'photos are')} still in your backup`, 'The records are here. Bring the photos back to finish the restore.', goBtn('Continue the restore', '/restore', 'dark')),
    backup: () => card('o', `${plural(h.un, 'new record is', 'new records are')} not backed up`, `If this phone loses its data now, ${h.un === 1 ? 'that one' : 'those ' + fmt(h.un)} would be gone.`, goBtn('Back up now', '/backup', 'dark')),
    meta: () => card('o', 'Your crates or moods changed', 'They changed after your last backup.', goBtn('Back up now', '/backup', 'dark')),
    pack: () => card('l', 'This phone is low on space', first ? `Pack away the ${esc(first.name)} shelf to free about ${bytes(frees)}. Its records stay on your shelf.` : 'Every shelf is packed already. Free space by removing other apps or videos.', first ? goBtn(`Pack away ${esc(first.name)}`, '/pack/' + first.id, 'dark') : ''),
    split: () => card('l', h.recs >= SPLIT_AT ? `Your shelf passed ${fmt(SPLIT_AT)} records` : 'This phone is low on space', 'Split it into smaller shelves so it is quicker to browse. Then pack away one you rarely play to free space.', goBtn('See how it would split', '/split', 'dark') + btn('Not now', 'no', 'none', '', 'style="color:var(--bg)"')),
    good: () => card('', h.recs ? 'Your collection is safe' : 'Nothing to look after yet', h.recs ? 'Everything is backed up and there is space for more.' : 'Add records and Crate keeps an eye on them here.', '')
  }[h.advice]();
  const row = (ok, t, p) => `<div class="row sep" style="gap:14px;min-height:66px"><span class="${ok ? 'ok' : 'warn'}">${ic(ok ? 'check' : 'info', 24)}</span><div class="col grow"><span class="b" style="font-size:16px">${t}</span><span class="mut sm">${p}</span></div></div>`;
  return {
    html: `<main class="page" style="gap:20px">${head('Collection health', true)}${top}<div class="stats"><div><b class="num">${fmt(h.recs)}</b><span class="mut sm">${h.recs === 1 ? "record" : "records"}</span></div><div><b class="num">${bytes(h.used)}</b><span class="mut sm">used</span></div><div><b>${ago(h.last)}</b><span class="mut sm">last backup</span></div></div>
    <div>${row(h.kept, 'Protected on this phone', h.kept ? 'The phone agreed to keep your records' : installed() ? 'The phone has not promised to keep them, so back up often' : 'Add Crate to your Home Screen to make them safer')}${row(!h.sp.low, 'Space on this phone', h.sp.quota ? `${h.sp.low ? 'Running low, about' : 'About'} ${bytes(h.sp.free)} free for Crate` : 'This phone does not say')}${S.set.drive ? row(drive.signedIn(), 'Google Drive sign-in', drive.signedIn() ? 'Working' : 'Sign in again from Backup to continue') : ''}</div>${h.kept ? '' : btn('Ask the phone to keep them', 'keep', 'ghost')}</main>${tabs('More')}`,
    acts: { no: async () => { await setting({ splitNo: Date.now() }); render(); }, keep: async () => { const ok = await navigator.storage?.persist?.().catch(() => false); toast(ok ? 'The phone agreed to keep your records' : 'The phone said no for now. A backup keeps you safe either way.'); render(); } }
  };
}

/* ---- shelves ---- */
export function shelvesScreen() {
  const ss = shelves(); if (!ss.length) return split(); const loose = list('records').filter(r => !S.shelves.has(r.shelf)).length;
  return {
    keep: true, html: `<main class="page">${head('Shelves', true)}<p class="mut">Search and crates always cover every shelf.</p><div>${ss.map(s => `<button type="button" class="li" data-a="s" data-v="${esc(s.id)}"><span style="width:20px;height:20px;border-radius:50%;background:${esc(shelfColor(s))}"></span><span class="col grow"><span class="b cut" style="font-size:16px">${esc(s.name)}</span><span class="mut sm">${plural(shelfRecords(s.id).length, 'record')}${s.packed ? ', packed away' : ''}</span></span><span class="mut">${ic(s.packed ? 'box' : 'next', 18)}</span></button>`).join('')}</div>${loose ? `<p class="mut">${plural(loose, 'record is', 'records are')} on no shelf. They show under All records.</p>` : ''}${btn('Split another way', 'again', 'ghost')}${btn('Put everything back on one shelf', 'one', 'none')}</main>${tabs('More')}`,
    acts: {
      again: () => go('/split'), one: async () => { if (await ask('Back to one shelf?', 'The shelves go, and every record stays. Packed photos stay in your backup until you open or bring them back.', 'Put them back')) { await clearShelves(); render(); } },
      s: b => {
        const s = S.shelves.get(b.dataset.v), away = shelfRecords(s.id).filter(r => r.photo && r.loc === 'away'), here = shelfRecords(s.id).filter(r => r.photo && r.loc === 'here').length;
        openSheet(`${sheetHead(esc(s.name))}<div>${li('shelf', 'Open this shelf', '', 'data-a="open"', '')}${li('plus', 'Choose its records', 'Move records in or out', 'data-a="pick"', '')}${here ? li('box', s.packed ? 'Pack the new ones too' : 'Pack it away', 'Frees space, info and small covers stay', 'data-a="pack"', '') : ''}${away.length ? li('photo', 'Bring sharp photos back', plural(away.length, 'photo'), 'data-a="un"', '') : ''}${li('edit', 'Rename', '', 'data-a="name"', '')}</div>`, {
          open: async () => { await setting({ shelf: s.id }); await closeSheet(); go('/'); }, pick: async () => { await closeSheet(); go('/shelf/' + s.id); }, pack: async () => { await closeSheet(); go('/pack/' + s.id); },
          name: async () => { await closeSheet(); openSheet(`${sheetHead('Rename shelf')}${field('Name', 'sn', s.name, 'maxlength="40"')}${btn('Save', 'ok')}`, { ok: async () => { const v = $('#sn').value.trim(); if (!v) return; await saveThing('shelves', { ...s, name: v }); await closeSheet(); render(); } }); },
          un: () => openSheet(`${sheetHead('Bring sharp photos back')}<p class="mut">This uses about ${bytes(away.reduce((n, r) => n + r.photo.size, 0))} on your phone.</p><div id="prog" class="col" style="gap:8px"></div>${S.set.drive ? btn('From Google Drive', 'd', '', 'cloud') : ''}${btn('From my backup file', 'f', S.set.drive ? 'ghost' : '', 'file')}`, {
            d: async x => { x.disabled = true; try { await drive.signIn(); const bad = await busy(() => drive.fetchPending(away)); if (!bad) await saveThing('shelves', { ...s, packed: false }); await closeSheet(); render(); toast(bad ? `${plural(bad, 'photo')} could not be found.` : 'Sharp photos are back'); } finally { x.disabled = false; } },
            f: async x => { const fs = await pick(true); if (!fs.length) return; x.disabled = true; try { const r = await busy(() => unpackFiles(fs, away, tick('Bringing back'))); if (!r.left) await saveThing('shelves', { ...s, packed: false }); await closeSheet(); render(); toast(r.left ? `${fmt(r.back)} back. ${plural(r.left, 'photo')} not in that file.` : 'Sharp photos are back'); } finally { x.disabled = false; } }
          })
        });
      }
    }
  };
}
let by = 'mood', own = [];
export function split() {
  const plan = by === 'own' ? own.map((n, i) => ({ name: n, color: ['#4a78d8', '#c92f45', '#7fb04a', '#efc64a', '#b56bd0', '#36a79b'][i % 6], ids: [] })) : planSplit(by), max = Math.max(1, ...plan.map(p => p.ids.length)), had = S.shelves.size, n = S.records.size;
  return {
    html: `<main class="page foot2">${head('Split into shelves', true)}<div class="wrap">${[['mood', 'Mood'], ['genre', 'Genre'], ['label', 'Label'], ['decade', 'Decade'], ['own', 'My own']].map(([v, l]) => `<button type="button" class="chip ${v === by ? 'on' : ''}" aria-pressed="${v === by}" data-a="by" data-v="${v}">${l}</button>`).join('')}</div>
    ${by === 'own' ? `<p class="mut">Name your shelves, then choose what goes on each.</p><form class="row" style="gap:10px"><input class="in grow" id="ow" style="height:50px" aria-label="Shelf name" placeholder="Like Festival or Home" maxlength="40"><button class="btn ghost" style="width:auto;min-height:50px;border-radius:12px">Add</button></form>` : ''}
    ${plan.length ? `<h2 style="margin-top:4px">You would get ${plural(plan.length, 'shelf', 'shelves')}</h2>` : ''}<div class="col" style="gap:13px">${plan.map((p, i) => `<div class="col" style="gap:6px"><div class="row" style="gap:10px"><span style="width:16px;height:16px;border-radius:50%;background:${esc(p.color)}"></span><span class="b grow cut" style="font-size:16px">${esc(p.name)}</span>${by === 'own' ? `<button type="button" class="ib plain" style="margin:-10px" aria-label="Remove ${esc(p.name)}" data-a="rm" data-v="${i}">${ic('x', 18)}</button>` : `<span class="num" style="font-size:16px">${fmt(p.ids.length)}</span>`}</div>${by === 'own' ? '' : bar(p.ids.length / max * 100, p.color)}</div>`).join('')}</div>
    <p class="mut sm">${by === 'mood' ? 'A record with two moods goes to the shelf of its first sticker. ' : ''}Search and crates still cover ${n === 1 ? 'your record' : 'all ' + fmt(n)}. You can undo this at any time.</p></main>
    <div class="foot">${btn('Split my collection', 'ok', '', '', plan.length && n ? '' : 'disabled')}${btn(had ? 'Keep the shelves I have' : 'Leave it as one shelf', 'no', 'ghost')}</div>`,
    after: el => { const f = $('form', el); if (f) f.onsubmit = e => { e.preventDefault(); const v = $('#ow').value.trim(); if (v && !own.some(x => norm(x) === norm(v))) { own.push(v); render().then(() => $('#ow')?.focus()); } }; },
    acts: {
      by: b => { by = b.dataset.v; render(); }, rm: b => { own.splice(+b.dataset.v, 1); render(); }, no: () => back('/more'),
      ok: async b => { b.disabled = true; $('span', b).textContent = 'Splitting…'; if (by === 'own') { await clearShelves(); for (const [i, p] of plan.entries()) await saveThing('shelves', { id: crypto.randomUUID(), name: p.name, key: p.name, color: p.color, order: i }); await setting({ split: 'own' }); own = []; } else await applySplit(by); await go('/shelves', true); toast(by === 'own' ? 'Tap a shelf to choose its records' : 'Your collection is split'); }
    }
  };
}
let PF = fresh();
export function pickFor({ id }) {
  const s = S.shelves.get(id); if (!s) return null; const recs = filtered(PF); let stop; const n = () => plural(shelfRecords(id).length, 'record') + ' here';
  return {
    keep: true, html: `<main class="page foot1" style="gap:14px">${head(esc(s.name), true)}${moodChips(PF)}<div class="grid"></div></main><div class="foot base"><div class="row"><span class="b grow" id="n" aria-live="polite">${n()}</span>${btn('Done', 'done', '', '', 'style="width:130px"')}</div></div>`,
    after: el => stop = grid($('.grid', el), recs, { picked: r => S.records.get(r)?.shelf === id, tap: async (r, redraw) => { const x = S.records.get(r); await putRecords([{ ...x, shelf: x.shelf === id ? null : id }]); redraw(r); $('#n').textContent = n(); } }), leave: () => stop?.(),
    acts: { done: () => back('/shelves'), mood: b => { toggleMood(PF, b.dataset.v); render(); } }
  };
}

/* ---- packing away: nothing leaves the phone until the backup copy is proven ---- */
export function pack({ id }) {
  const s = S.shelves.get(id); if (!s) return null; const recs = shelfRecords(id).filter(r => r.photo && r.loc === 'here' && !r.demo), size = recs.reduce((n, r) => n + r.photo.size, 0), total = shelfRecords(id).length;
  let safe = null; const y = t => `<div class="row" style="align-items:flex-start"><span class="ok">${ic('check')}</span><span style="font-size:16px">${t}</span></div>`;
  const all = () => safe && recs.every(r => safe.has(r.id));
  const state = msg => { const x = $('#st'); if (!x) return; const left = safe ? recs.filter(r => !safe.has(r.id)).length : 0; x.innerHTML = `<span class="${all() ? 'ok' : 'warn'}">${ic(all() ? 'cloud' : 'info', 24)}</span><span class="b grow">${msg || (all() ? `Backup checked: all ${plural(recs.length, 'photo')} are safe` : safe ? `${plural(left, 'photo is', 'photos are')} not in that backup. Back up first, then check again.` : 'First, Crate checks that your backup really has these photos.')}</span>`; $('#ft').innerHTML = all() ? btn('Pack it away', 'go') + btn('Cancel', 'no', 'ghost') : `${S.set.drive ? btn('Check my Google Drive', 'd', '', 'cloud') : ''}${btn('Check my backup file', 'f', S.set.drive ? 'ghost' : '', 'file')}${safe && !S.set.drive ? goBtn('Back up first', '/backup', 'ghost') : ''}`; };
  const byDrive = async () => { await drive.signIn(); state('Checking your Drive…'); try { safe = await drive.verify(recs); } finally { state(); } };
  return {
    html: `<main class="page foot2" style="gap:18px">${head('Pack away ' + esc(s.name), true)}<div class="box">${shelfRecords(id).slice(0, 4).map((r, i) => cover(r, `left:${38 + i * 46}px`)).join('')}<div class="lid"><span style="width:20px;height:20px;border-radius:50%;background:${esc(shelfColor(s))}"></span><span class="cut">${esc(s.name)}, ${plural(total, 'record')}</span></div></div>
    <div class="stats"><div><b>${bytes(size)}</b><span class="mut sm">freed, about</span></div><div><b>${bytes(usedBytes() - size)}</b><span class="mut sm">used after</span></div></div>${y('Titles, tracks, stickers and small covers stay on the phone')}${y('Search and crates still include them')}${y(S.set.drive ? 'Sharp photos load from your backup when you open one' : 'You can bring the sharp photos back from your backup file')}
    ${recs.length ? '<div class="card h" id="st" style="align-items:center"></div>' : '<p class="card">There are no sharp photos of your own on this shelf to pack.</p>'}<div id="prog" class="col" style="gap:8px"></div></main><div class="foot" id="ft"></div>`,
    after: el => { fill(el); if (recs.length) { state(); if (S.set.drive && drive.signedIn()) byDrive().catch(fail); } },
    acts: {
      no: () => back('/shelves'), d: byDrive, f: async () => { const fs = await pick(true); if (!fs.length) return; try { safe = await busy(() => verifyFiles(fs, recs, tick('Checking'))); } finally { state(); $('#prog').innerHTML = ''; } },
      go: async b => { b.disabled = true; const now = recs.map(r => S.records.get(r.id)).filter((r, i) => r?.loc === 'here' && r.photo?.sha === recs[i].photo.sha); await putRecords(now.map(r => ({ ...r, loc: 'away' })), false); await dropPhotos(now.map(r => r.id)); await saveThing('shelves', { ...s, packed: true }); await go('/shelves', true); toast(`${s.name} is packed away. ${bytes(size)} freed.`); }
    }
  };
}

/* ---- in the background ---- */
export async function boot() {
  let t, asked = 0; const day = 864e5, due = () => real().length > 0 && (unsaved().length || S.set.meta > (S.set.metaBk || 0));
  const auto = async () => {
    if (document.hidden || PREVIEW || !due()) return;
    if (/^\/(add|rescan)/.test(here())) return soon(30000); // not over the search box
    if (toastUp()) return soon(3000); // not over another message, such as the one about a new version
    if (S.set.drive && drive.available()) {
      if (drive.running()) return; if (drive.signedIn()) return drive.backup().catch(e => { if (!e.signin) fail(e); });
      if (Date.now() - asked < 36e5) return; asked = Date.now(); drive.warm(); return toast('New changes to back up', 'Back up', () => driveNow().catch(fail));
    }
    const f = await folder(), un = unsaved().length, fresh = Date.now() - (S.set.lastBackup || 0) < day;
    if (f?.ok && !fresh) try { if (await saveToFolder()) { if (here() === '/backup' && !part) await keepPlace(render); return; } } catch (e) { console.error(e); } // could not write there: ask instead
    /* a reminder once a day, or sooner after a big session of adding records */
    if (fresh && un < 10 || Date.now() - (S.set.nag || 0) < (un < 10 ? day : 36e5)) return;
    await setting({ nag: Date.now() }); toast(un ? `${plural(un, 'new record')} to back up` : 'New changes to back up', 'Back up', async () => { try { await (S.set.lastBackup ? quick() : go('/backup')); } catch (e) { fail(e); } });
  };
  const soon = ms => { clearTimeout(t); t = setTimeout(auto, ms); };
  addEventListener('crate-change', () => soon(10000)); document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(2000); });
  await drive.wake(); soon(2500);
}
