/* Where music plays: YouTube or SoundCloud inside Crate, or the YouTube app. Crate asks at the first Listen and remembers it. */
import { S, setting } from '../store.js';
import { ic, openSheet, closeSheet, sheetHead } from '../ui.js';

export const WAYS = {
  yt: ['play', 'YouTube, inside Crate', 'You can tap the beat. Ads may show.'],
  app: ['out', 'YouTube app', 'With Premium: no ads, and it plays with the phone locked.'],
  sc: ['cloud', 'SoundCloud, inside Crate', 'Needs a link once for each track.']
};
let once = '';
/* The way in use: the one picked for this track only, or else the remembered one. */
export const way = () => once || (WAYS[S.set.listen] ? S.set.listen : '');
export const forgetOnce = () => { once = ''; };

/* now(way) runs inside the tap itself, because an iPhone only lets sound or another app start as part of one; then(way) follows once the panel is gone. */
export function askWay({ now, then, change } = {}) {
  let keep = true; const on = change ? S.set.listen : '';
  const row = k => { const [icon, name, say] = WAYS[k]; return `<button type="button" class="way ${k === on ? 'on' : ''}" data-a="how" data-v="${k}" ${change ? `aria-pressed="${k === on}"` : ''}><span class="wi">${ic(icon, 22)}</span><span class="col grow" style="gap:2px"><span class="b lg">${name}</span><span class="mut sm">${say}</span></span></button>`; };
  openSheet(`${sheetHead('Where do you want to listen?')}${Object.keys(WAYS).map(row).join('')}${change ? '' : `<div class="col" style="gap:4px"><button type="button" class="keep on" role="checkbox" aria-checked="true" data-a="keep"><span class="box">${ic('check', 18)}</span><span>Use this for every track</span></button><p class="mut sm">You can change it later under More.</p></div>`}`, {
    keep: b => { keep = !keep; b.classList.toggle('on', keep); b.setAttribute('aria-checked', keep); },
    how: async b => {
      const v = b.dataset.v; once = keep ? '' : v; if (keep) S.set.listen = v; now?.(v);
      await closeSheet(); if (keep) await setting({ listen: v }); return then?.(v);
    }
  });
}
