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

export function embed(box, l, onError) {
  const f = document.createElement('iframe');
  f.title = l.type === 'yt' ? 'YouTube player' : 'SoundCloud player'; f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
  if (l.type === 'yt') {
    const o = location.origin.startsWith('http') ? `&origin=${encodeURIComponent(location.origin)}` : '';
    f.src = `https://www.youtube.com/embed/${encodeURIComponent(l.id)}?playsinline=1&autoplay=1&rel=0&enablejsapi=1${o}${l.start ? `&start=${l.start}` : ''}`;
    const hear = e => {
      if (e.source !== f.contentWindow || e.origin !== 'https://www.youtube.com') return;
      try { const d = JSON.parse(e.data); if (d.event === 'onError') onError(([101, 150].includes(+d.info) ? 'The owner of this video does not let it play inside other apps.' : [100, 2].includes(+d.info) ? 'This video is gone or private.' : 'YouTube would not play this here.') + ` (YouTube code ${+d.info})`); } catch { }
    };
    f.onload = () => { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), 'https://www.youtube.com'); f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id: 1, channel: 'widget' }), 'https://www.youtube.com'); };
    addEventListener('message', hear); box.replaceChildren(f); return () => { removeEventListener('message', hear); f.remove(); };
  }
  f.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(l.url)}&auto_play=true&hide_related=true&show_comments=false&visual=true&color=%23ff7f50`;
  box.replaceChildren(f); return () => f.remove();
}
