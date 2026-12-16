'use strict';
// QOI ("quite OK image"), read from its published specification (qoiformat.org): a 14-byte header, then one-byte and
// few-byte pieces that say "same as before", "a little different" or "a new colour". Written here, not taken from anyone.
(function (root) {
  const { PictureError, need, claim, pixels } = typeof module === 'object' && module.exports ? require('./raster.js') : root.Raster;
  const DAMAGED = 'This QOI file is damaged.';

  function decode(b, { maxPixels = 120e6 } = {}) {
    need(b.length >= 14 && b[0] === 0x71 && b[1] === 0x6f && b[2] === 0x69 && b[3] === 0x66, DAMAGED);
    const head = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const width = head.getUint32(4);
    const height = head.getUint32(8);
    need(b[12] === 3 || b[12] === 4, DAMAGED);
    claim(width, height, maxPixels, 'QOI');
    // One byte of data makes at most 62 pixels (a run): a file too small for what it claims is refused before memory is taken.
    need(width * height <= (b.length - 14) * 62, 'This QOI file is damaged: it is too short for its size.');
    const out = pixels(width, height);
    const seen = new Uint8Array(256);
    let r = 0; let g = 0; let bl = 0; let a = 255;
    let at = 14;
    const total = width * height * 4;
    for (let o = 0; o < total;) {
      need(at < b.length, 'This QOI file is damaged: it stops before the picture is complete.');
      const t = b[at++];
      if (t === 0xfe || t === 0xff) {
        need(at + (t === 0xff ? 4 : 3) <= b.length, DAMAGED);
        r = b[at++]; g = b[at++]; bl = b[at++];
        if (t === 0xff) a = b[at++];
      } else {
        const kind = t & 0xc0;
        if (kind === 0) {
          const i = t * 4;
          r = seen[i]; g = seen[i + 1]; bl = seen[i + 2]; a = seen[i + 3];
        } else if (kind === 0x40) {
          r = (r + ((t >> 4) & 3) - 2) & 255; g = (g + ((t >> 2) & 3) - 2) & 255; bl = (bl + (t & 3) - 2) & 255;
        } else if (kind === 0x80) {
          need(at < b.length, DAMAGED);
          const u = b[at++];
          const dg = (t & 0x3f) - 32;
          r = (r + dg - 8 + ((u >> 4) & 15)) & 255; g = (g + dg) & 255; bl = (bl + dg - 8 + (u & 15)) & 255;
        } else {
          // A run of the same pixel; it does not go in the table.
          const stop = Math.min(total, o + ((t & 0x3f) + 1) * 4);
          for (; o < stop; o += 4) { out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = a; }
          continue;
        }
        // (only a "new colour" or "different" piece reaches here; an index piece puts back what it read)
      }
      const h = ((r * 3 + g * 5 + bl * 7 + a * 11) % 64) * 4;
      seen[h] = r; seen[h + 1] = g; seen[h + 2] = bl; seen[h + 3] = a;
      out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = a;
      o += 4;
    }
    return { width, height, rgba: out, orientation: 1 };
  }

  const api = { decode, PictureError };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Qoi = api;
}(this));
