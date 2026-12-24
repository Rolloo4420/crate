/* Turns any picture into a square photo (about 90 KB) and a small cover (about 12 KB). */
const PHOTO = 1000, THUMB = 256, TARGET = 92000;
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not save the picture')), 'image/jpeg', q));

export async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try { const i = new Image(); i.decoding = 'async'; i.src = url; await i.decode(); return i; }
  catch { throw new Error('This picture could not be opened. Try a JPEG or PNG.'); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
/* src: image, video or canvas. box: {x,y,s} square in source pixels. */
export function draw(src, box, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#17161a'; g.fillRect(0, 0, size, size);
  g.drawImage(src, box.x, box.y, box.s, box.s, 0, 0, size, size); return c;
}
/* The whole picture, large enough to read small print from later. */
export async function sharp(src, most = 2400) {
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height, m = Math.min(1, most / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * m); c.height = Math.round(h * m); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return toBlob(c, .86);
}
export async function sha(blob) {
  const h = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function thumbOf(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(w, h);
  return toBlob(draw(img, { x: (w - s) / 2, y: (h - s) / 2, s }, THUMB), .76);
}
export async function makePhoto(src, box) {
  const c = draw(src, box, Math.round(Math.min(PHOTO, Math.max(400, box.s))));
  let q = .84, photo = await toBlob(c, q);
  while (photo.size > TARGET && q > .56) { q -= .09; photo = await toBlob(c, q); }
  return { photo, thumb: await thumbOf(c), sha: await sha(photo) };
}
