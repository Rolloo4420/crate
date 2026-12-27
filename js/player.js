/* Reads YouTube and SoundCloud links and plays them in their own official players. */
export function parseLink(text) {
  let u = (/https?:\/\/[^\s"'<>]+/i.exec(text || '') || [])[0];
  if (!u) { const t = String(text || '').trim(); if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|soundcloud\.com|on\.soundcloud\.com)\//i.test(t)) u = 'https://' + t; else return null; }
  let x; try { x = new URL(u); } catch { return null; }
  const h = x.hostname.replace(/^(www|m|music)\./, '');
  if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com') {
    const p = x.pathname.split('/').filter(Boolean);
    const id = h === 'youtu.be' ? p[0] : x.searchParams.get('v') || (['embed', 'shorts', 'live', 'v'].includes(p[0]) ? p[1] : '');
    if (!/^[\w-]{11}$/.test(id || '')) return null;
    return { type: 'yt', id, start: secs(x.searchParams.get('t') || x.searchParams.get('start')) };
  }
  if (h === 'on.soundcloud.com' && x.pathname.length > 1) return { type: 'sc', url: 'https://on.soundcloud.com' + x.pathname, short: true };
  if (h === 'soundcloud.com' && x.pathname.split('/').filter(Boolean).length >= 2) return { type: 'sc', url: 'https://soundcloud.com' + x.pathname };
  return null;
}
function secs(t) { if (!t) return 0; if (/^\d+s?$/.test(t)) return parseInt(t, 10); const m = /(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/.exec(t); return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }

/* SoundCloud's share button gives short links; its own lookup turns them into full ones. */
export async function resolveLink(l) {
  if (!l?.short) return l;
  const r = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(l.url)}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('SoundCloud could not open that short link. Open it in your browser and paste the full address.');
  const d = await r.json(), src = /src="([^"]+)"/.exec(d.html || '')?.[1].replace(/&amp;/g, '&');
  const url = src && new URL(src).searchParams.get('url'); if (!url) throw new Error('SoundCloud could not open that link.');
  return { type: 'sc', url, title: d.title };
}
export const openURL = l => l.type === 'yt' ? `https://www.youtube.com/watch?v=${l.id}${l.start ? `&t=${l.start}s` : ''}` : l.url;

/* SoundCloud gets a fresh player each time. YouTube's takes up to three seconds to build on a phone, so there is only one: it is
   built empty when Crate opens, stays in the page (#tv, laid over the space on the player screen) and is handed one video after
   another. Building it again is the last resort: that starts the wait over, and an iPhone only lets a player make sound by
   itself if it was there before the tap (WebKit bug 282323). */
export function embed(box, l, tell) {
  if (l.type === 'yt') return tv.show(box, l, tell);
  tv.hush(); const f = document.createElement('iframe');
  f.title = 'SoundCloud player'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allow = 'autoplay; encrypted-media';
  f.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(l.url)}&auto_play=true&hide_related=true&show_comments=false&visual=true&color=%23ff7f50`;
  box.replaceChildren(f); return () => f.remove();
}
const soundcloud = method => document.querySelector('#pl iframe')?.contentWindow.postMessage(JSON.stringify({ method }), 'https://w.soundcloud.com');
export const pausePlayer = () => { tv.pause(); soundcloud('pause'); };
export const resumePlayer = () => { tv.resume(); soundcloud('play'); };

const YT = 'https://www.youtube.com', SILENT = 9000, LATE = 12000, STUCK = 12000, DEAD = 15000; // DEAD: a player that has not answered by then never will
const WHY = { 101: 'The owner of this video does not let it play inside other apps.', 150: 'The owner of this video does not let it play inside other apps.', 100: 'This video is gone or private.', 2: 'This video is gone or private.' };
const slow = () => navigator.onLine === false ? 'You are offline, so the video cannot load.' : 'YouTube is slow to start here. Crate keeps trying, or open it in YouTube.';
export const tv = {
  f: null, ready: false, born: 0, id: '', bad: false, seen: '', want: null, armed: false, box: null, tell: null, playing: false, state: -1, pos: 0, from: 0, moved: 0, tries: 0, stalls: 0, sign: '', heard: 0, asked: 0, times: null, timers: [],
  post(o) { this.f?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT); },
  run(func, ...args) { this.post({ event: 'command', func, args }); },
  build(l, auto) {
    clearInterval(this.knock); this.f?.remove(); const f = this.f = document.createElement('iframe'), id = l?.id || ''; Object.assign(this, { ready: false, born: Date.now(), id, seen: id, want: null, bad: false, state: -1, playing: false });
    f.title = 'YouTube player'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
    f.src = `${YT}/embed/${encodeURIComponent(id)}?playsinline=1&autoplay=${auto ? 1 : 0}&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${l?.start ? `&start=${l.start}` : ''}`;
    document.querySelector('#tv').replaceChildren(f);
    this.knock = setInterval(() => this.post({ event: 'listening' }), 80); // asks until the player answers, which is sooner than its load event
  },
  dead() { return !this.f || !this.ready && Date.now() - this.born > DEAD; },
  /* Builds the player ahead of time, empty, or lets it look up a video without starting it. */
  warm(l) {
    if (navigator.onLine === false || l && l.type !== 'yt') return; if (this.dead()) return this.build(l, false);
    if (l && this.ready && !this.box && !this.armed && this.id !== l.id) { Object.assign(this, { id: l.id, seen: '', bad: false }); this.run('cueVideoById', l.id, l.start || 0); }
  },
  /* Back in Crate after a while: an iPhone may have dropped the player meanwhile. A live one answers within a moment. */
  check() { if (!this.ready || this.playing || this.box) return; const t = Date.now(); this.post({ event: 'listening' }); setTimeout(() => { if (this.ready && this.heard < t && !this.box && !document.hidden) this.build(null, false); }, 2500); },
  anew(l) { Object.assign(this, { pos: 0, from: l.start || 0, tries: 0, sign: '', moved: Date.now() }); },
  /* Call this right inside the tap: an iPhone only lets sound start as part of one. */
  start(l) {
    if (l?.type !== 'yt') return; this.anew(l); this.armed = true; this.playing = false; const t = this.asked = Date.now(); this.times = { wait: this.ready ? 0 : null };
    if (this.dead()) return this.build(l, true);
    if (!this.ready) { this.want = l; setTimeout(() => { if (this.want === l && !this.ready) this.build(l, true); }, Math.max(0, this.born + DEAD - t)); return; }
    this.id === l.id && !this.bad ? this.run('playVideo') : this.load(l);
    setTimeout(() => { if (this.asked === t && this.box && this.ready && this.heard < t) this.build(l, true); }, 2500); // not a word: the player is gone
  },
  load(l) { this.anew(l); this.id = l.id; this.seen = ''; this.bad = false; this.state = -1; this.run('loadVideoById', l.id, l.start || 0); },
  show(box, l, tell) {
    this.box = box; this.tell = tell; if (!this.armed) this.start(l); this.armed = false; this.place(); this.look();
    const later = (ms, f) => setTimeout(() => { if (this.box === box && !this.playing && !this.bad) f(); }, ms);
    this.timers.forEach(clearTimeout); this.timers = [setTimeout(() => this.place(), 90), setTimeout(() => this.place(), 400),
      later(3500, () => { if (this.ready && this.state !== 3) { this.look(true); this.say('tap'); } }),
later(SILENT, () => { if (!this.ready) this.say('error', slow()); }), later(LATE, () => { if (navigator.onLine === false || this.state === 3) this.say('error', slow()); if (this.ready) this.look(true); })];
    return () => { if (this.box === box) this.box = this.tell = null; };
  },
  say(what, text) { if (this.box) this.tell?.(what, text); },
  /* When a request for the video gets lost, YouTube's player waits for it for ever, on a fine connection too. So when it says that it is
     loading while nothing at all moves, it is told to fetch the video again, from the same second. Twice at most for each stop.
     Never early: a slow answer looks the same as a lost one, and asking again starts the wait over. At 4 seconds this doubled it (2.9.1). */
  watch() {
    if (!this.box || !this.ready || this.bad || this.state !== 3 || this.seen !== this.id || document.hidden || navigator.onLine === false) return void (this.moved = Date.now());
    if (this.tries >= 2 || Date.now() - this.moved < STUCK + this.tries * 8000) return;
    this.tries++; this.moved = Date.now(); this.stalls++; const at = Math.floor(this.pos || this.from || 0); this.run('loadVideoById', this.id, at);
  },
  /* The player stays out of sight until it holds the right video. Until then the page shows the video's picture. */
  look(anyway) { document.querySelector('#tv').className = this.box ? this.ready && (this.seen === this.id || this.bad) || anyway ? 'on' : 'on soon' : ''; if (this.box) this.say(this.playing ? 'play' : this.state === 3 ? 'wait' : this.ready ? 'ready' : 'load'); },
  place() {
    if (!this.box?.isConnected) return; const a = this.box.getBoundingClientRect(), s = document.querySelector('#shell').getBoundingClientRect(), t = document.querySelector('#tv').style;
    t.left = a.left - s.left + 'px'; t.top = a.top - s.top + 'px'; t.width = a.width + 'px'; t.height = a.height + 'px';
  },
  pause() { this.want = null; if (this.ready) this.run('pauseVideo'); },
  resume() {
    if (!this.box) return; const t = Date.now(); this.moved = t; this.tries = 0; this.run('playVideo');
    setTimeout(() => { if (this.box && this.ready && !this.playing && this.heard < t && !document.hidden) this.build({ id: this.id, start: Math.floor(this.pos) }, true); }, 2500); // an iPhone dropped the player while Crate was away
  },
  /* No player screen is showing: the music stops, and the player waits out of sight. */
  hush() { this.armed = false; this.box = this.tell = null; this.timers.forEach(clearTimeout); if (!this.f) return; if (this.ready) this.pause(); else { this.want = null; if (this.f.src.includes('autoplay=1')) { clearInterval(this.knock); this.f.remove(); this.f = null; } } this.playing = false; this.look(); },
  hear(e) {
    if (!this.f || e.source !== this.f.contentWindow || e.origin !== YT) return; let d; try { d = JSON.parse(e.data); } catch { return; } this.heard = Date.now();
    if (d.event === 'onReady' && !this.ready) {
      this.ready = true; clearInterval(this.knock); if (this.times && this.times.wait === null) this.times.wait = Date.now() - this.asked; for (const x of ['onError', 'onStateChange', 'onAutoplayBlocked']) this.run('addEventListener', x);
      const w = this.want; this.want = null; if (w) { if (w.id === this.id && !this.bad) this.run('playVideo'); else this.load(w); } this.look();
    }
    const i = d.info; if (i && typeof i === 'object') { // any sign of life counts, also from an advert
      if (i.currentTime > 0 && this.seen === this.id) this.pos = i.currentTime;
      if (i.duration > 0 && this.seen === this.id) this.long = { id: this.id, s: i.duration };
      const s = ['currentTime', 'mediaReferenceTime', 'videoLoadedFraction', 'duration'].map(k => k in i ? k + i[k] : '').join(); if (s !== ',,,' && s !== this.sign) { this.sign = s; this.moved = Date.now(); }
    }
    const v = d.info?.videoData?.video_id; if (v && v !== this.seen) { this.seen = v; if (v === this.id && !this.playing && !this.bad) this.look(); }
    if (d.event === 'onAutoplayBlocked' && this.box && !this.playing) { this.look(true); this.say('tap'); }
    if (d.event === 'onError' && this.id && this.seen === this.id) { // an error that comes before the new video is named belongs to the one before it
      this.bad = true; this.look(); this.say('error', `${WHY[+d.info] || 'YouTube would not play this here.'} (YouTube code ${+d.info})`); }
    const st = d.event === 'onStateChange' ? d.info : d.info?.playerState; if (st === undefined) return;
    if (st === 1 && !this.box && !this.armed) return this.run('pauseVideo'); // started late, after its screen was left
    const was = this.playing; this.playing = st === 1; if (st === 3 && this.state !== 3 && !this.bad && this.box) this.say('wait'); if (st !== this.state) this.moved = Date.now(); if (st === 1) this.tries = 0; this.state = st;
    if (this.playing && !was) { this.look(); if (this.times) { try { localStorage.setItem('crate-yt', JSON.stringify([this.times.wait || 0, Date.now() - this.asked])); } catch { } this.times = null; } }
  }
};
addEventListener('message', e => tv.hear(e));
setInterval(() => tv.watch(), 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tv.check(); });
addEventListener('resize', () => { tv.place(); setTimeout(() => tv.place(), 120); });
