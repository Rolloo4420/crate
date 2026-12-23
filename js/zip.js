/* Plain, uncompressed ZIP files, so a backup can be opened on any computer. */
const T = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const enc = new TextEncoder();
const rec = (n, f) => { const b = new Uint8Array(n), v = new DataView(b.buffer); f(v); return b; };

export class Zip {
  parts = []; dir = []; pos = 0;
  add(name, bytes) {
    const n = enc.encode(name), c = crc(bytes), s = bytes.length, at = this.pos;
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x5a21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, s, true); v.setUint32(o + 18, s, true); v.setUint16(o + 22, n.length, true); };
    const h = rec(30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4); });
    this.dir.push(rec(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }), n);
    this.parts.push(h, n, new Blob([bytes])); this.pos += 30 + n.length + s;
  }
  done() {
    const size = this.dir.reduce((a, b) => a + b.length, 0), n = this.dir.length / 2;
    return new Blob([...this.parts, ...this.dir, rec(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, size, true); v.setUint32(16, this.pos, true); })], { type: 'application/zip' });
  }
}
/* Returns Map name -> async () => Uint8Array, reading only what is asked for and checking each file. */
export async function readZip(file) {
  const bad = () => new Error('This is not a complete Crate backup. It may be a different file, or cut short.');
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()), tv = new DataView(tail.buffer);
  let e = tail.length - 22; while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const n = tv.getUint16(e + 10, true), size = tv.getUint32(e + 12, true), at = tv.getUint32(e + 16, true);
  if (at + size > file.size) throw new Error('This backup file is cut short. Try saving it again.');
  const d = new Uint8Array(await file.slice(at, at + size).arrayBuffer()), v = new DataView(d.buffer), out = new Map(), dec = new TextDecoder();
  for (let i = 0, p = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw bad();
    const method = v.getUint16(p + 10, true), c = v.getUint32(p + 16, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(d.subarray(p + 46, p + 46 + nl));
    out.set(name, async () => {
      const h = new DataView(await file.slice(off, off + 30).arrayBuffer()), start = off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      let b = new Uint8Array(await file.slice(start, start + cs).arrayBuffer());
      if (method === 8) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      if (crc(b) !== c) throw new Error(`${name} is damaged in this backup.`); return b;
    });
    p += 46 + nl + skip;
  }
  return out;
}
