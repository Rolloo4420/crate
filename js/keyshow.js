/* How keys are shown: as numbers (5A, the Camelot way) or by their music names (Cm). They are always kept as numbers. */
import { S, setting } from './store.js';
import { keyName } from './listen.js';
import { openSheet, closeSheet, sheetHead } from './ui.js';

export const byName = () => S.set.keys === 'names';
/* Short, for lists: 5A, or Cm for C minor and C for C major. */
export const keyTag = k => !k ? '' : byName() && keyName(k) ? keyName(k).replace(' minor', 'm').replace(' major', '') : k;
/* In full: "5A, C minor", or just "C minor". */
export const keyFull = k => !k ? '' : byName() ? keyName(k) || k : [k, keyName(k)].filter(Boolean).join(', ');
export const keysNow = () => byName() ? 'Music names, like Cm' : 'Numbers, like 5A';

const WAYS = [['', '5A', 'Numbers', 'Easiest for mixing: the same or the next number fits. DJ apps call it Camelot.'], ['names', 'Cm', 'Music names', 'Cm is C minor, and C is C major. The same keys, only with other names.']];
export function keySheet(then) {
  const on = byName() ? 'names' : '';
  openSheet(`${sheetHead('How do you want to see keys?')}${WAYS.map(([v, eg, name, say]) => `<button type="button" class="way ${v === on ? 'on' : ''}" data-a="how" data-v="${v}" aria-pressed="${v === on}"><span class="wi b" style="font-size:16px">${eg}</span><span class="col grow" style="gap:2px"><span class="b lg">${name}</span><span class="mut sm">${say}</span></span></button>`).join('')}`, {
    how: async b => { await setting({ keys: b.dataset.v }); await setting({ meta: Date.now() }); await closeSheet(); return then?.(); }
  });
}
