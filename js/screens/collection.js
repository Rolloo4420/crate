import { $, here, esc, btn, head, field, bar, fmt, plural, seg, toast } from '../ui.js';
import { S, setting, start } from '../store.js';
import { checkToken } from '../lookup.js';
import { job, count, bring, bringBack, stop, waiting, paused, pause, minutes } from '../collection.js';
import { PREVIEW } from '../config.js';
import { go } from '../app.js';

export const tokenSteps = '<ol style="margin:0;padding-left:20px;line-height:1.6"><li><a href="https://www.discogs.com/settings/developers" target="_blank" rel="noopener" style="color:var(--ink)">Open Discogs developer settings</a> and sign in.</li><li>Tap <b>Generate new token</b> and copy it.</li><li>Paste it here.</li></ol>';
export const tokenField = v => field('Your token', 'tk', v, 'autocapitalize="off" spellcheck="false" type="password"');
/* Saves the token in the field once Discogs has accepted it. */
export async function saveToken() {
  const t = $('#tk').value.trim(); if (!/^[A-Za-z0-9]{20,80}$/.test(t)) { toast('That does not look like a Discogs token.'); return false; }
  if (!PREVIEW) try { await checkToken(t); } catch (e) { toast(e.code === 'net' && navigator.onLine === false ? e.message : 'Discogs did not accept that token. Copy it again and check your connection.'); return false; }
  await setting({ discogs: t }); return true;
}

let known = null, all = false;
export function main() {
  let dead = false, err = ''; all = !!S.set.dg?.all;
  const result = () => [job.added ? `${plural(job.added, 'record')} added.` : 'Nothing new to add.', job.had ? `${fmt(job.had)} already on your shelf.` : '', job.other ? `${fmt(job.other)} on CD, tape or file left out.` : '', job.gone.length ? `${fmt(job.gone.length)} you deleted from Crate left out.` : ''].filter(Boolean).join(' ');
  const top = () => {
    if (!S.set.discogs) return `<p class="lg">Already keep your collection on Discogs? Crate can bring in the whole list at once.</p><div class="card">${tokenSteps}${tokenField('')}${btn('Connect', 'tok')}</div><p class="mut sm">It is free. The token stays on this phone and is never put in a backup.</p>`;
    if (job.on) return `<div class="card" role="status"><span class="b lg">${job.stop ? 'Stopping…' : job.wait ? 'Waiting for Discogs' : 'Bringing your records in'}</span>${bar(job.total ? job.done / job.total * 100 : 0, 'var(--o)')}<span class="mut sm num">${job.wait ? 'It is busy or out of reach. Crate tries again by itself.' : job.total ? `${fmt(job.done)} of ${fmt(job.total)}` : 'Asking Discogs…'}</span>${btn('Stop', 'stop', 'ghost')}</div><p class="mut sm">You can use Crate meanwhile. Stopping keeps what is already in.</p>`;
    const again = seg([['', 'Vinyl only'], ['1', 'Everything']], all ? '1' : '', 'all');
    if (job.error) return `<div class="card"><span class="b lg">It stopped early</span><span class="mut">${esc(job.error)} ${job.added ? `${plural(job.added, 'record')} came in and ${job.added === 1 ? 'is' : 'are'} safe.` : ''}</span>${btn('Carry on', 'go')}</div>`;
    if (job.finished) return `<div class="card"><span class="b lg">Your shelf is up to date</span><span class="mut">${result()}</span>${btn('See my shelf', 'shelf')}${job.gone.length ? btn(`Bring back the ${fmt(job.gone.length)} I deleted`, 'undel', 'ghost') : ''}${job.other ? btn(`Add the other ${fmt(job.other)} too`, 'every', 'ghost') : ''}</div>`;
    if (err) return `<div class="card"><span class="mut lg">${esc(err)}</span>${btn('Try again', 'count', 'ghost')}</div>`;
    if (!known) return '<div class="spin" style="margin:20px auto"></div>';
    if (!known.total) return `<div class="card"><span class="b lg">Nothing on Discogs yet</span><span class="mut">The collection of ${esc(known.user)} is empty, so there is nothing to bring in. Add your records in Crate instead.</span>${btn('Look again', 'count', 'ghost')}</div>`;
    return `<div class="card"><div class="col"><span class="b lg num">${plural(known.total, 'record')}</span><span class="mut sm">in the Discogs collection of ${esc(known.user)}${S.set.dg?.last ? '. Records already on your shelf are not added twice' : ''}</span></div>${again}${btn(S.set.dg?.last ? 'Check for new ones' : 'Bring them in', 'go')}</div>
    <p class="mut sm">Titles, artists, labels and tracks come in. Discogs does not let apps keep its pictures, so add your own photos when you like. Nothing on Discogs changes.</p>`;
  };
  const low = () => { const n = S.set.discogs && !job.on ? waiting().length : 0; return n ? `<div class="card"><div class="col"><span class="b lg">Tracks still to come</span><span class="mut sm num">${plural(n, 'record')}, ${paused() ? 'paused' : `about ${minutes(n)} with Crate open`}</span></div><span class="mut sm">Discogs gives them one record at a time. A record you open goes first.</span>${btn(paused() ? 'Carry on' : 'Pause', 'pause', 'ghost')}</div>` : ''; };
  const draw = () => { const x = $('#dgi'); if (!dead && x && !($('#tk') && !S.set.discogs)) x.innerHTML = top() + low(); };
  const look = async () => { known = null; err = ''; draw(); try { known = await count(); } catch (e) { err = e.message; } draw(); };
  const run = f => { f.catch(e => toast(e.message)); draw(); };
  return {
    html: `<main class="page">${head('Discogs collection', true)}<div id="dgi" class="col" style="gap:16px">${top()}${low()}</div><p class="mut xs">Data provided by <a href="https://www.discogs.com" target="_blank" rel="noopener" style="color:inherit">Discogs</a></p></main>`,
    after: () => { addEventListener('crate-import', draw); if (S.set.discogs && !job.on && !job.finished && !job.error) look(); },
    leave: () => { dead = true; removeEventListener('crate-import', draw); if (!job.on) job.finished = false; },
    acts: {
      tok: async () => { if (await saveToken()) { await start(); $('#dgi').innerHTML = ''; await look(); } },
      count: look, go: () => run(bring(all)), stop, shelf: () => go('/'), undel: () => run(bringBack()), every: () => { all = true; run(bring(true)); },
      all: b => { all = !!b.dataset.v; draw(); }, pause: () => pause(!paused())
    }
  };
}
addEventListener('crate-import', () => { if (job.finished && !job.told && here() !== '/discogs') { job.told = true; toast(job.added ? `${plural(job.added, 'record')} added from Discogs` : 'Nothing new on Discogs'); } if (job.on) job.told = false; });
