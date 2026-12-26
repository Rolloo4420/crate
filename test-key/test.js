/* A test, not part of the app: can this phone hear a YouTube video that plays on the same page, and what happens to its sound meanwhile? */
import { analyse, keyName, NOTES } from '../js/listen.js';
import { parseLink } from '../js/player.js';

const $ = s => document.querySelector(s), YT = 'https://www.youtube.com', wait = ms => new Promise(r => setTimeout(r, ms));
let link = { id: 'dQw4w9WgXcQ', start: 45 }, known = 113; // a song with a steady, well known beat, so a right answer can be told from a wrong one
let f, ready = false, state = -1, knock;

/* ---- the video ---- */
const post = o => f?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT), run = (func, ...args) => post({ event: 'command', func, args });
f = document.createElement('iframe'); f.title = 'YouTube player'; f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin';
f.src = `${YT}/embed/${link.id}?playsinline=1&rel=0&enablejsapi=1&start=${link.start}&origin=${encodeURIComponent(location.origin)}`; $('#yt').append(f);
knock = setInterval(() => post({ event: 'listening' }), 100);
addEventListener('message', e => {
  if (e.source !== f.contentWindow || e.origin !== YT) return; let d; try { d = JSON.parse(e.data); } catch { return; }
  if (d.event === 'onReady' && !ready) { ready = true; clearInterval(knock); for (const x of ['onStateChange', 'onError']) run('addEventListener', x); $('#go').disabled = $('#pl').disabled = false; $('#vs').textContent = 'The video is ready.'; }
  if (d.event === 'onError') $('#vs').textContent = 'YouTube does not let this video play here. Try another one.';
  const s = d.event === 'onStateChange' ? d.info : d.info?.playerState; if (s !== undefined) { state = s; if (s === 1) $('#vs').textContent = 'Playing.'; }
});
const playing = async ms => { const end = Date.now() + ms; while (state !== 1 && Date.now() < end) await wait(100); return state === 1; };

/* ---- 1: the microphone ---- */
const WAYS = [['Plain sound', { echoCancellation: false, noiseSuppression: false, autoGainControl: false }], ['Phone call sound', { echoCancellation: true }]];
let stream, ctx, busy = false, R = null;
const off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; ctx?.close().catch(() => { }); ctx = null; };
const say = (t, part) => { $('#st').textContent = t; if (part !== undefined) $('#br i').style.width = part * 100 + '%'; };
const db = x => x > 0 ? Math.round(20 * Math.log10(x)) : -120;
const loud = c => { let s = 0, n = 0; for (const b of c) for (const v of b) { s += v * v; n++; } return Math.sqrt(s / (n || 1)); };
async function hear(way, at) {
  const AC = window.AudioContext || window.webkitAudioContext; ctx ||= new AC(); ctx.resume().catch(() => { });
  stream = await navigator.mediaDevices.getUserMedia({ audio: way[1] }); if (ctx.state !== 'running') await Promise.race([ctx.resume(), wait(3000)]);
  await ctx.audioWorklet.addModule('../js/mic-worklet.js'); let got = []; const n = new AudioWorkletNode(ctx, 'tap'), z = ctx.createGain(); z.gain.value = 0;
  ctx.createMediaStreamSource(stream).connect(n).connect(z).connect(ctx.destination); n.port.onmessage = e => got.push(e.data);
  run('pauseVideo'); say(`${way[0]}: listening to the quiet room…`, at); await wait(1200); got = []; await wait(2500); const quiet = loud(got);
  run('playVideo'); if (!await playing(2500)) { say('Tap the video to play it.'); if (!await playing(20000)) throw new Error('The video did not play while the microphone was on.'); }
  await wait(800); got = []; for (let i = 0; i < 20; i++) { say(`${way[0]}: listening, ${20 - i} seconds left`, at + (i + 4) / 48); await wait(1000); if (document.hidden) throw new Error('Keep this page open while it listens.'); }
  const still = state === 1, music = loud(got), x = new Float32Array(got.reduce((a, b) => a + b.length, 0)); let i = 0; for (const c of got) { x.set(c, i); i += c.length; }
  const s = stream.getAudioTracks()[0].getSettings(), rate = ctx.sampleRate; off(); const a = x.length ? analyse(x, rate) : { quiet: true };
  return { way: way[0], quiet: db(quiet), music: db(music), still, echo: s.echoCancellation, rate, ...a };
}
const near = b => b && [1, 2, .5].some(k => Math.abs(b * k - known) < 2);
const verdict = r => known && near(r.bpm) ? 'Hears the music' : r.quiet === true || r.music - r.quiet < 6 ? 'Cannot hear the video' : known && !near(r.bpm) ? 'Hears something, but not clearly' : known ? 'Hears the music' : 'Hears sound';
$('#go').onclick = async () => {
  if (busy) return; busy = true; $('#go').disabled = true; $('#out').innerHTML = ''; $('#ask').hidden = true; $('#br').hidden = false; hush();
  R = { rows: [], sound: '', ios: (/OS (\d+[_\d]*)/.exec(navigator.userAgent) || [])[1]?.replace(/_/g, '.') || 'not an iPhone', home: !!navigator.standalone, song: link.id };
  try {
    if (navigator.audioSession) try { navigator.audioSession.type = 'play-and-record'; } catch { }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => { }); run('playVideo'); say('Tap Allow if your phone asks for the microphone.', 0); // both have to start inside the tap
    for (const [i, w] of WAYS.entries()) { try { const q = await hear(w, i / 2); R.rows.push(q); } catch (e) { off(); if (e.name === 'NotAllowedError') throw e; R.rows.push({ way: w[0], fail: e.message || e.name }); } show(); await wait(600); }
    say('Done. One question:', 1); $('#ask').hidden = false; $('#ask').scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (e) { say(e.name === 'NotAllowedError' ? 'The microphone is off for this page. Tap the button and choose Allow.' : 'The test stopped: ' + (e.message || e.name)); }
  off(); if (navigator.audioSession) try { navigator.audioSession.type = 'auto'; } catch { } busy = false; $('#go').disabled = false; $('#go').textContent = 'Test again';
};
for (const b of document.querySelectorAll('[data-l]')) b.onclick = () => { R.sound = b.dataset.l; document.querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === b)); say('Thank you. Please take a screenshot of the results.'); show(); };
const el = (t, x, c) => { const e = document.createElement(t); e.textContent = x; if (c) e.className = c; return e; };
function show() {
  const o = $('#out'); o.replaceChildren();
  for (const r of R.rows) {
    o.append(el('p', r.fail ? `${r.way}: ${r.fail}` : `${r.way}: ${verdict(r)}`, 'b lg')); if (r.fail) continue; const d = el('dl', '');
    for (const [k, v] of [['Key', r.key ? `${r.key}, ${keyName(r.key)}${r.key2 ? ` (or ${r.key2})` : ''}` : 'not found'], ['BPM', `${r.bpm || 'not found'}${known ? `, the song has ${known}` : ''}`], ['Loudness', `${r.music} dB with the video, ${r.quiet === true ? 'silent' : r.quiet + ' dB'} without`], ['Video', r.still ? 'kept playing' : 'was stopped by the phone'], ['Echo filter', r.echo === undefined ? 'unknown' : r.echo ? 'on' : 'off']]) d.append(el('dt', k), el('dd', v));
    o.append(d);
  }
  o.append(el('p', `iOS ${R.ios}, ${R.home ? 'Home Screen' : 'browser'}${R.sound ? `, video sounded ${R.sound}` : ''}`, 'mut sm'));
}

/* ---- 2: by ear ---- */
let ac, voices = [], root = -1;
function hush() { for (const [o, g] of voices) { try { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, .06); o.stop(ac.currentTime + .5); } catch { } } voices = []; }
function sound(semis) {
  if (busy) return; ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); hush(); const t = ac.currentTime;
  for (const s of semis) for (const [oct, type, v] of [[1, 'triangle', .16], [2, 'sine', .07]]) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = 130.8128 * 2 ** (s / 12) * oct; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / Math.sqrt(semis.length), t + .04); g.gain.setTargetAtTime(0, t + 2.6, .4); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 5); voices.push([o, g]);
  }
}
const wheel = (n, minor) => { const j = minor ? (n + 3) % 12 : n; return (j * 7 + 7) % 12 + 1 + (minor ? 'A' : 'B'); };
NOTES.forEach((n, i) => { const b = el('button', n); b.type = 'button'; b.onclick = () => { root = i; $('#nt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('#mm').querySelectorAll('button').forEach(x => x.classList.remove('on')); $('#ky').textContent = ''; $('#mm').hidden = $('#n2').hidden = false; sound([i - 12, i]); }; $('#nt').append(b); });
for (const b of document.querySelectorAll('[data-m]')) b.onclick = () => { const m = b.dataset.m === '1', k = wheel(root, m); document.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b)); sound([root, root + (m ? 3 : 4), root + 7]); $('#ky').textContent = `Key: ${k}, ${keyName(k)}`; };
$('#pl').onclick = () => run(state === 1 ? 'pauseVideo' : 'playVideo');
$('#us').onclick = () => { const l = parseLink($('#ln').value); if (l?.type !== 'yt') { $('#vs').textContent = 'That is not a YouTube link.'; $('#ln').focus(); return; } if (busy) return; link = l; known = 0; run('loadVideoById', l.id, l.start || 0); scrollTo({ top: 0, behavior: 'smooth' }); };
