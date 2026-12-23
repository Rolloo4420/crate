import { $, esc, ic, btn, head, seg, toast, plural } from '../ui.js';
import { S, saveRecord, setting } from '../store.js';
import { cover, stickers, fill } from '../covers.js';
import { analyse, keyName } from '../listen.js';
import { withValues, atSide, sideRpm } from '../tempo.js';
import { go, back } from '../app.js';

const LISTEN = 30, LEAST = 12;
const deck = () => ({ rpm: '33', pitch: 0, ...S.set.deck });
const signed = p => (p > 0 ? '+' : '') + p + '%';

export function main({ id }) {
  const r = S.records.get(id); if (!r) return null; const done = r.tracks.filter(t => t.bpm && t.key).length, next = r.tracks.find(t => !t.bpm || !t.key);
  const row = t => `<button type="button" class="track" style="width:100%;min-height:62px;text-align:left" data-go="/listen/${esc(id)}/${esc(t.id)}"><span class="p">${esc(t.pos)}</span><span class="col grow"><span class="b cut">${esc(t.title || 'Untitled')}</span><span class="mut sm">${t.key ? esc(keyName(t.key)) : 'Tap to listen'}</span></span><span class="b num" style="width:52px;text-align:right">${t.bpm || '<span class="mut">–</span>'}</span><span class="b num" style="width:42px;text-align:right">${esc(t.key) || '<span class="mut">–</span>'}</span></button>`;
  return {
    html: `<main class="page foot1">${head('BPM and key', true)}<div class="row" style="gap:16px"><div class="cw" style="width:92px">${cover(r)}${stickers(r.moods, 22, 3)}</div><div class="col grow"><span class="fam" style="font-size:20px">${esc(r.title || 'Untitled')}</span><span class="mut">${r.tracks.length ? `${done} of ${plural(r.tracks.length, 'track')} done` : ''}</span></div></div>
    ${r.tracks.length ? `<div><div class="row mut sm" style="justify-content:flex-end;gap:12px"><span style="width:52px;text-align:right">BPM</span><span style="width:42px;text-align:right">Key</span></div>${r.tracks.map(row).join('')}</div><div class="card row" style="flex-direction:row">${ic('mic', 26)}<span class="grow">Play the record next to your phone and Crate listens, one track at a time.</span></div>` : '<div class="empty"><h2>No tracks yet</h2><p class="mut">Add the tracks first, then come back.</p></div>'}</main>
    <div class="foot">${r.tracks.length ? next ? btn(`Listen to ${esc(next.pos)}`, 'next', '', 'mic') : btn('Done', 'done') : btn('Find the tracks', 'find')}</div>`,
    after: fill, back: () => back('/record/' + id),
    acts: { next: () => go(`/listen/${id}/${next.id}`), done: () => back('/record/' + id), find: () => go('/rescan/' + id, true) }
  };
}

export function listen({ id, tid }) {
  const r = S.records.get(id), t = r?.tracks.find(x => x.id === tid); if (!t) return null;
  let D = { ...deck(), ...(sideRpm(r, t) ? { rpm: sideRpm(r, t) } : {}) }, ctx, stream, lock, dead = false, on = false, chunks = [], count = 0, got = null;
  const at = r.tracks.indexOf(t), after = [...r.tracks.slice(at + 1), ...r.tracks.slice(0, at)].find(x => !x.bpm || !x.key); // the next one still to do
  const name = `${esc(t.pos)} ${esc(t.title)}`;
  const off = () => { on = false; stream?.getTracks().forEach(x => x.stop()); stream = null; ctx?.close().catch(() => { }); ctx = null; lock?.release?.().catch(() => { }); lock = null; };
  const show = (body, foot) => { if (dead) return; $('#bd').innerHTML = body; $('#ft').innerHTML = foot; };
  const speed = () => `Heard at ${D.rpm}, pitch ${signed(D.pitch)}`;
  const setup = () => {
    $('h1').textContent = `Listen to ${t.pos}`;
    show(`<div class="card" style="background:var(--o);color:var(--k)"><h2 style="font-size:23px">Set your turntable speed first</h2><p>Play the record at its original speed, or at the speed you prefer to mix it. A different pitch gives a different BPM and key.</p></div>
    <div class="lab">Record speed</div>${seg([['33', '33'], ['45', '45']], D.rpm, 'rpm')}
    <div class="row"><label for="pt" class="mut grow">Pitch fader</label><span class="b" id="pv">${D.pitch ? signed(D.pitch) : '0%, original speed'}</span></div><input type="range" id="pt" min="-8" max="8" step="0.5" value="${D.pitch}" style="accent-color:var(--o);height:32px;width:100%"><div class="row mut sm" style="margin-top:-12px"><span class="grow">-8%</span><span>+8%</span></div>
    <p class="mut">Start the track, then hold the phone near the speaker for about ${LISTEN} seconds. Pick a part with drums and bass. The sound is analysed on your phone and not recorded.</p>`, btn('My speed is set, listen', 'go', '', 'mic'));
    $('#pt').oninput = e => { D.pitch = +e.target.value; $('#pv').textContent = D.pitch ? signed(D.pitch) : '0%, original speed'; };
  };
  const oops = (h, p, again = 'Try again') => show(`<div class="empty" style="padding:30px 0"><h2>${h}</h2><p class="mut">${p}</p></div>`, btn(again, 'go', '', 'mic') + btn('Change the speed', 'set', 'ghost'));
  const start = async () => {
    off(); got = null; chunks = []; count = 0; await setting({ deck: D });
    /* the phone only starts sound work straight from a tap, so this comes before the permission question */
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch { return oops('This phone cannot listen', 'Its browser has no way to analyse sound. You can still type the BPM.'); }
    const mine = ctx; $('h1').textContent = name.replace(/&amp;/g, '&'); $('h1').innerHTML = name;
    show(`<div class="wave" id="wv" aria-hidden="true">${'<i></i>'.repeat(44)}</div><p class="center lg" id="ls" role="status">Tap Allow if your phone asks for the microphone.</p>`, btn('Stop', 'stop', 'ghost'));
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (dead || ctx !== mine) { s.getTracks().forEach(x => x.stop()); return; } stream = s;
      await ctx.audioWorklet.addModule('js/mic-worklet.js'); if (ctx.state !== 'running') await ctx.resume(); if (dead || ctx !== mine) return;
      const n = new AudioWorkletNode(ctx, 'tap'), z = ctx.createGain(); z.gain.value = 0; ctx.createMediaStreamSource(s).connect(n).connect(z).connect(ctx.destination);
      s.getAudioTracks()[0].onended = () => { if (on) { off(); oops('Listening stopped', 'Another app or a call took the microphone.'); } };
      on = true; navigator.wakeLock?.request('screen').then(l => { if (on) lock = l; else l.release(); }, () => { }); const bars = [...document.querySelectorAll('#wv i')], lv = bars.map(() => 0); let said = -1, loud = .01;
      n.port.onmessage = e => {
        if (!on || ctx !== mine) return; chunks.push(e.data); count += e.data.length; let p = 0; for (const v of e.data) p += v * v; p = Math.sqrt(p / e.data.length);
        lv.shift(); loud = Math.max(loud * .995, p); lv.push((p / loud) ** 1.5); bars.forEach((b, i) => b.style.transform = `scaleY(${Math.max(.05, lv[i])})`);
        const left = Math.ceil(LISTEN - count / ctx.sampleRate); if (left !== said && left >= 0) { said = left; const w = $('#ls'); if (w) w.textContent = left > 0 ? `Listening, ${left} seconds left` : 'Working it out...'; const st = $('[data-a=stop] span'); if (st) st.textContent = LISTEN - left >= LEAST ? 'Use what it has heard' : 'Stop'; }
        if (count >= LISTEN * ctx.sampleRate) finish();
      };
    } catch (e) {
      off(); if (dead) return; const no = e.name === 'NotAllowedError';
      oops(no ? 'The microphone is off for Crate' : 'The microphone did not start', no ? 'Tap the button and choose Allow. If nothing happens, allow the microphone for Crate in your phone settings.' : 'Close other apps that use it, then try again.', 'Turn on the microphone');
    }
  };
  const finish = async () => {
    if (!on) return; const rate = ctx.sampleRate, x = new Float32Array(count); let i = 0; for (const c of chunks) { x.set(c, i); i += c.length; } chunks = []; off();
    const w = $('#ls'); if (w) w.textContent = 'Working it out...'; await new Promise(f => setTimeout(f, 60)); if (dead) return;
    const a = analyse(x, rate); if (a.quiet) return oops('It is too quiet to hear', 'Move the phone closer to the speaker, or turn the music up a little.');
    if (!a.bpm || a.bpmSure < .18) return oops('No clear beat', 'Try a part of the track with drums, and hold the phone closer to the speaker.');
    got = { ...a, first: a.bpm }; result();
  };
  const result = () => {
    const other = got.key2, half = Math.round(got.first * 5) / 10, dbl = Math.round(got.first * 20) / 10, opt = got.bpm === got.first ? [['Half, ' + half, half], ['Double, ' + dbl, dbl]].filter(o => o[1] >= 40 && o[1] <= 300) : [['Back to ' + got.first, got.first]];
    show(`<div class="row" style="gap:12px;align-items:stretch"><div class="card grow" style="gap:4px"><span class="fam num" style="font-size:52px;line-height:1">${got.bpm}</span><span class="mut">BPM</span></div><div class="card grow" style="gap:4px"><span class="fam num" style="font-size:52px;line-height:1">${got.key || '–'}</span><span class="mut">${got.key ? `Key, ${esc(keyName(got.key))}` : 'Key not clear'}</span></div></div>
    <div class="row">${ic('disc', 24)}<span>${speed()}</span></div>
    <div class="row" style="gap:12px">${opt.map(([l, v]) => btn(l, 'bpm', 'ghost', '', `data-v="${v}"`)).join('')}</div><p class="mut sm" style="margin-top:-6px">Use these if it counted the beat wrong.</p>
    ${other ? `${btn(`Use ${other} instead, ${esc(keyName(other))}`, 'key', 'ghost')}` : ''}<p class="mut sm" ${other ? 'style="margin-top:-6px"' : ''}>${got.key ? 'The key is a best guess. Test it by ear before you trust it in a mix.' : 'Try a part with a melody or bass line to get the key.'}</p>`, (after ? btn(`Save, then ${esc(after.pos)}`, 'more', '', 'next') : btn('Save', 'save')) + `<div class="row" style="gap:10px">${after ? btn('Save and stop', 'save', 'ghost') : ''}${btn('Listen again', 'go', 'ghost')}</div>`);
  };
  const store = async () => { const c = structuredClone(S.records.get(id)), i = c.tracks.findIndex(y => y.id === tid); c.tracks[i] = atSide(c, withValues(c.tracks[i], { bpm: got.bpm, ...(got.key ? { key: got.key } : {}) }, 'mic', { rpm: D.rpm, pitch: D.pitch }), D.rpm); await saveRecord(c); const sp = sideRpm(c, t); toast(sp && sp !== D.rpm ? `${t.pos} saved as ${c.tracks[i].bpm}, because its side is set to ${sp}` : `${t.pos} saved`); };
  const hidden = () => { if (document.hidden && on) { off(); oops('Listening stopped', 'Crate can only listen while it is open on the screen.'); } };
  return {
    top: true,
    html: `<main class="page foot2">${head(`Listen to ${esc(t.pos)}`, true)}<div id="bd" class="col" style="gap:18px"></div></main><div class="foot" id="ft"></div>`,
    after: () => { setup(); document.addEventListener('visibilitychange', hidden); }, leave: () => { dead = true; off(); chunks = []; document.removeEventListener('visibilitychange', hidden); }, back: () => back('/analyse/' + id),
    acts: {
      go: start, set: () => { off(); setup(); }, stop: () => { if (on && count >= LEAST * ctx.sampleRate) return finish(); off(); chunks = []; setup(); },
      rpm: b => { D.rpm = b.dataset.v; document.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); },
      bpm: b => { got.bpm = +b.dataset.v; result(); }, key: () => { [got.key, got.key2] = [got.key2, got.key]; result(); },
      save: async () => { await store(); back('/analyse/' + id); },
      more: async () => { await store(); go(`/listen/${id}/${after.id}`, true); }
    }
  };
}
