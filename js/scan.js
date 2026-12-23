/* Reads EAN and UPC barcodes from the camera. Android has it built in; iPhone uses the bundled ZXing reader. */
let native, zx;
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
async function tool() {
  if (native === undefined) { native = null; try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) native = new BarcodeDetector({ formats: FORMATS }); } catch { } }
  if (native) return native;
  if (!zx) {
    if (!window.ZXing) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/zxing.js'; s.onload = ok; s.onerror = () => no(new Error('The barcode reader could not load.')); document.head.append(s); });
    const Z = window.ZXing, h = new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]], [Z.DecodeHintType.TRY_HARDER, true]]);
    const rd = new Z.MultiFormatReader(); rd.setHints(h);
    zx = c => { try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, g = new Uint8ClampedArray(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; return rd.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(g, c.width, c.height)))).getText(); } catch { return null; } };
  }
  return null;
}
/* src: canvas. Returns digits or null. */
export async function read(c) { const t = await tool(); if (t) { try { return (await t.detect(c))[0]?.rawValue || null; } catch { return null; } } return zx(c); }
