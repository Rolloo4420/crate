/* The microphone button on the player: Crate listens to the track that is playing here, works out BPM and key, and asks before it saves. */
import { $, esc, ic, btn, sheetHead, openSheet, closeSheet, toast } from '../ui.js';
import { S, saveRecord, setting } from '../store.js';
import { withValues } from '../tempo.js';
import { analyse, keyName } from '../listen.js';
import { keyTag } from '../keyshow.js';
import { tv } from '../player.js';
import { underVideo } from './mix.js';
import { wave } from '../wave.js';
import { DRAWINGS, drawing, stage } from '../draw.js';

const LISTEN = 60, LEAST = 20; // seconds: a full minute finds the key more often
/* While the microphone is on, an iPhone plays quieter, as in a call. Saying what the sound is for before and after keeps that as short as possible. */
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { } };

/* Rescan can start listening from another page. An iPhone only allows sound work that begins inside the tap, so that part happens there
   and waits here until the player's page is up. */
let ready = null;
const forget = () => { const n = ready; ready = null; n?.ctx?.close().catch(() => { }); };
export function prepare(id, tid) {
  forget(); let c = null; try { c = new (window.AudioContext || window.webkitAudioContext)(); c.resume().catch(() => { }); } catch { }
  const n = ready = { id, tid, ctx: c }; setTimeout(() => { if (ready === n) forget(); }, 15000);
}
export const prepared = (id, tid) => { if (ready && (ready.id !== id || ready.tid !== tid)) forget(); return !!ready; };

export function hearSheet(id, tid, player, changed) {
  const track = () => S.records.get(id)?.tracks.find(x => x.id === tid), t = track(); if (!t) return;
  let ctx, node, stream, chunks = [], count = 0, on = false, dead = false, done, got = null, lock, art;
  const video = t.link?.type === 'yt', silent = () => video && !tv.playing;
  /* first quiet, then unplugged, and only then closed: closing sound work that is still running can hang a browser */
  const shut = () => { const c = ctx, n = node; node = null; if (!c) return; if (n) { n.port.onmessage = null; try { n.disconnect(); } catch { } } c.suspend().catch(() => { }); setTimeout(() => c.close().catch(() => { }), 400); };
  const off = () => {
    const was = !!stream; on = false; stream?.getTracks().forEach(x => x.stop()); stream = null; shut(); ctx = null; lock?.release?.().catch(() => { }); lock = null;
    if (was) { session('playback'); setTimeout(() => { if (!stream) session('auto'); }, 1200); }
  };
  const show = (head, body, foot) => { if (dead) return; $('.hears h2').textContent = head; $('#hd').hidden = !body.includes('id="ha"'); $('#hb').innerHTML = body; $('#hf').innerHTML = foot; };
  const oops = (h, p) => { off(); chunks = []; show(h, `<p class="mut">${p}</p>`, btn('Listen again', 'again', '', 'mic')); };
  const start = async () => {
    off(); chunks = []; count = 0; got = null; session('play-and-record');
    /* the phone only starts sound work straight from a tap, so this comes before the permission question */
    try { ctx = ready?.ctx || new (window.AudioContext || window.webkitAudioContext)(); ready = null; ctx.resume().catch(() => { }); } catch { return oops('This phone cannot listen', 'Its browser has no way to analyse sound. You can still tap or type the BPM.'); }
    const mine = ctx; if (silent()) player.resume();
    show('Listening', `<div class="art" id="ha" aria-hidden="true"></div><p class="center" id="hs" role="status">Tap Allow if your phone asks for the microphone.</p><div class="wave" id="hw" aria-hidden="true"></div><p class="mut center sm tip">${video ? 'Volume up, headphones off. It plays quieter for now.' : 'Start the track, turn the volume up and take off headphones.'}</p>`, btn('Stop', 'stop', 'ghost')); if (dead) return; const level = wave($('#hw'), 6, 3); art = stage($('#ha'), drawing(S.set.drawing));
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (dead || ctx !== mine) { s.getTracks().forEach(x => x.stop()); return; } stream = s;
      await ctx.audioWorklet.addModule('js/mic-worklet.js'); if (ctx?.state !== 'running') await ctx?.resume(); if (dead || ctx !== mine) return;
      const n = node = new AudioWorkletNode(ctx, 'tap'), z = ctx.createGain(); z.gain.value = 0; ctx.createMediaStreamSource(s).connect(n).connect(z).connect(ctx.destination);
      s.getAudioTracks()[0].onended = () => { if (on) oops('Listening stopped', 'Another app or a call took the microphone.'); };
      on = true; navigator.wakeLock?.request('screen').then(l => { if (on) lock = l; else l.release(); }, () => { });
      let said = '', nudged = false; const began = Date.now();
      n.port.onmessage = e => {
        if (!on || ctx !== mine) return; const say = x => { if (x !== said) { said = x; const w = $('#hs'); if (w) w.textContent = x; } };
        /* some phones pause the video when the microphone starts: set it going again once, then leave it to the person */
        if (silent()) { if (!nudged && Date.now() - began < 3000 && tv.state === 2) { nudged = true; player.resume(); } /* a gap would put the beat out of step: use what there is, or begin again */ if (count >= LEAST * ctx.sampleRate) return finish(); chunks = []; count = 0; art.again(); return say('Waiting for the video to play'); }
        chunks.push(e.data); count += e.data.length; let p = 0; for (const v of e.data) p += v * v; p = Math.sqrt(p / e.data.length);
        level(p); art.heard(p, count / (LISTEN * ctx.sampleRate));
        const left = Math.max(0, Math.ceil(LISTEN - count / ctx.sampleRate)); say(left ? `${left} seconds left` : 'Working it out…');
        const st = $('#hf [data-a=stop] span'), w = LISTEN - left >= LEAST ? 'Use what it has heard' : 'Stop'; if (st && st.textContent !== w) st.textContent = w;
        if (count >= LISTEN * ctx.sampleRate) finish();
      };
    } catch (e) {
      if (dead || ctx !== mine) return; const no = e.name === 'NotAllowedError';
      oops(no ? 'The microphone is off for Crate' : 'The microphone did not start', no ? 'Tap Listen again and choose Allow. If nothing happens, allow the microphone for Crate in your phone settings.' : 'Close other apps that use it, then try again.');
    }
  };
  const finish = async () => {
    if (!on) return; const rate = ctx.sampleRate, x = new Float32Array(count); let i = 0; for (const c of chunks) { x.set(c, i); i += c.length; } chunks = []; off();
    const w = $('#hs'); if (w) w.textContent = 'Working it out…'; await new Promise(f => setTimeout(f, 60)); if (dead) return;
    const a = analyse(x, rate, video); if (a.quiet) return oops('It is too quiet to hear', 'Turn the volume up, and take off headphones.');
    if (a.bpmSure < .18) a.bpm = null; if (!a.bpm && !a.key) return oops('Nothing clear enough', 'Try again at a part with drums and a bass line or melody.');
    got = a; result();
  };
  const box = (v, l) => `<div class="card grow"><span class="fam num">${v || '–'}</span><span class="mut">${l}</span></div>`;
  const result = () => {
    const n = track(); if (!n) return closeSheet(); const old = [n.bpm && `${n.bpm} BPM`, esc(keyTag(n.key))].filter(Boolean).join(', '), both = got.bpm && got.key;
    show('Is this right?', `<div class="row" style="gap:12px;align-items:stretch">${box(got.bpm, got.bpm ? 'BPM' : 'BPM not clear')}${box(esc(keyTag(got.key)), got.key ? `Key, ${esc(keyName(got.key))}` : 'Key not clear')}</div>
    ${got.key ? `<p class="mut sm">${got.keySure >= .7 ? 'Crate is fairly sure of the key.' : 'The key is a best guess.'} You can change it in Track info.</p>` : ''}${old ? `<p class="mut sm" style="margin-top:-8px">Saved now: ${old}.</p>` : ''}`,
      `${btn(both ? 'Save both' : 'Save', 'save')}${both ? n.bpm && !n.key ? btn('Only the key', 'key', 'ghost s') : btn('Only the BPM', 'bpm', 'ghost s') : btn('Listen again', 'again', 'ghost s')}`);
  };
  const store = async only => {
    const r = S.records.get(id), v = {}; if (!r || !track()) return closeSheet(); if (got.bpm && only !== 'key') v.bpm = got.bpm; if (got.key && only !== 'bpm') v.key = got.key;
    const c = structuredClone(r), i = c.tracks.findIndex(y => y.id === tid); c.tracks[i] = withValues(c.tracks[i], v, 'mic'); await saveRecord(c); changed(); await closeSheet(); // the player's page is not drawn again, because that would stop the video
    toast(`${t.pos || 'Track'} saved: ${[v.bpm && `${v.bpm} BPM`, keyTag(v.key)].filter(Boolean).join(', ')}`);
  };
  const hidden = () => { if (document.hidden && (on || stream)) oops('Listening stopped', 'Crate can only listen while it is open on the screen.'); };
  openSheet(`<div class="hears">${sheetHead('Listening').replace('</h2>', `</h2><span class="row" id="hd" role="group" aria-label="Drawing">${DRAWINGS.map(([k, n]) => `<button type="button" data-a="art" data-v="${k}" aria-label="${n}" aria-pressed="${k === drawing(S.set.drawing)}">${ic(k, 20)}</button>`).join('')}</span>`)}<p class="mut cut" style="margin-top:-10px">${esc(`${t.pos} ${t.title}`.trim())}</p><div id="hb" class="hears"></div><div id="hf" class="col" style="gap:12px"></div></div>`, {
    stop: () => { if (on && count >= LEAST * ctx.sampleRate) return finish(); closeSheet(); }, again: start, save: () => store(), bpm: () => store('bpm'), key: () => store('key'),
    art: b => { const k = b.dataset.v; art?.show(k); document.querySelectorAll('#hd button').forEach(x => x.setAttribute('aria-pressed', x === b)); setting({ drawing: k }); }
  }, s => { s.setAttribute('aria-label', 'Hear the BPM and key'); done = underVideo(s, player); document.addEventListener('visibilitychange', hidden); }, () => { dead = true; off(); chunks = []; document.removeEventListener('visibilitychange', hidden); done?.(); });
  start();
}
