'use strict';
// Truevision TGA: colour-mapped, true-colour and grey pictures, plain or run-length packed, 8 to 32 bits. Read from the TGA 2.0
// specification. A TGA has no magic number, so main/sniff.js only calls a file TGA when its header is exactly right.
(function (root) {
  const { need, claim, pixels } = typeof module === 'object' && module.exports ? require('./raster.js') : root.Raster;
  const DAMAGED = 'This TGA file is damaged.';
  const five = (x) => (x << 3) | (x >> 2);

  /** The header's numbers, or null when the first 18 bytes cannot be a TGA header. */
  function header(b) {
    if (b.length < 18) return null;
    const h = {
      idLength: b[0], mapType: b[1], type: b[2], mapStart: b[3] | (b[4] << 8), mapLength: b[5] | (b[6] << 8), mapDepth: b[7],
      width: b[12] | (b[13] << 8), height: b[14] | (b[15] << 8), depth: b[16], flags: b[17],
    };
    h.rle = h.type >= 9;
    h.kind = h.type & 7;                                  // 1 colour-mapped, 2 true colour, 3 grey
    if (![1, 2, 3, 9, 10, 11].includes(h.type) || h.mapType > 1 || !h.width || !h.height || (h.flags & 0xc0)) return null;
    if (h.kind === 1 && (h.mapType !== 1 || h.depth !== 8 || ![15, 16, 24, 32].includes(h.mapDepth) || !h.mapLength)) return null;
    if (h.kind === 2 && ![15, 16, 24, 32].includes(h.depth)) return null;
    if (h.kind === 3 && ![8, 16].includes(h.depth)) return null;
    if (h.mapType === 0 && (h.mapStart || h.mapLength || h.mapDepth)) return null;
    h.mapBytes = h.mapType ? h.mapLength * Math.ceil(h.mapDepth / 8) : 0;
    h.data = 18 + h.idLength + h.mapBytes;
    return h;
  }

  /** One pixel of `depth` bits at b[at]: [r, g, b, a]. `alpha` says whether the file's alpha bits mean anything. */
  function colour(b, at, depth, alpha, grey, out, o) {
    if (grey) { out[o] = out[o + 1] = out[o + 2] = b[at]; out[o + 3] = depth === 16 && alpha ? b[at + 1] : 255; return; }
    if (depth === 32) { out[o] = b[at + 2]; out[o + 1] = b[at + 1]; out[o + 2] = b[at]; out[o + 3] = alpha ? b[at + 3] : 255; return; }
    if (depth === 24) { out[o] = b[at + 2]; out[o + 1] = b[at + 1]; out[o + 2] = b[at]; out[o + 3] = 255; return; }
    const v = b[at] | (b[at + 1] << 8);                   // 15 or 16 bits: 1 alpha bit, then 5 each of red, green, blue
    out[o] = five((v >> 10) & 31); out[o + 1] = five((v >> 5) & 31); out[o + 2] = five(v & 31); out[o + 3] = alpha && !(v & 0x8000) ? 0 : 255;
  }

  function decode(b, { maxPixels = 120e6 } = {}) {
    const h = header(b);
    need(h, DAMAGED);
    const { width, height } = h;
    claim(width, height, maxPixels, 'TGA');
    const bytes = Math.ceil(h.depth / 8);
    need(h.data <= b.length, DAMAGED);
    // A packed picture makes at most 128 pixels from two bytes; a plain one needs every byte.
    if (h.rle) need(width * height <= (b.length - h.data) * 64, 'This TGA file is damaged: it is too short for its size.');
    else need(width * height * bytes <= b.length - h.data, 'This TGA file is damaged: it is too short for its size.');
    const alphaBits = h.flags & 15;
    const alpha = (h.depth === 32 && alphaBits === 8) || (h.depth === 16 && h.kind === 3 && alphaBits === 8) || ((h.depth === 16) && h.kind === 2 && alphaBits === 1);
    const grey = h.kind === 3;

    let map = null;
    if (h.kind === 1) {
      const per = Math.ceil(h.mapDepth / 8);
      map = new Uint8ClampedArray(h.mapLength * 4);
      for (let i = 0; i < h.mapLength; i += 1) {
        colour(b, 18 + h.idLength + i * per, h.mapDepth, h.mapDepth === 32 && alphaBits === 8, false, map, i * 4);
      }
    }
    const out = pixels(width, height);
    const topDown = (h.flags & 0x20) !== 0;
    const rightToLeft = (h.flags & 0x10) !== 0;
    const total = width * height;
    let k = 0;                                            // which pixel of the file, counted in file order
    let at = h.data;
    const put = (from) => {
      const y = topDown ? Math.floor(k / width) : height - 1 - Math.floor(k / width);
      const col = k % width;
      const o = (y * width + (rightToLeft ? width - 1 - col : col)) * 4;
      if (map) {
        const i = b[from] - h.mapStart;
        need(i >= 0 && i < h.mapLength, 'This TGA file is damaged: a colour is not in its palette.');
        out.set(map.subarray(i * 4, i * 4 + 4), o);
      } else colour(b, from, h.depth, alpha, grey, out, o);
      k += 1;
    };
    while (k < total) {
      need(at < b.length, 'This TGA file is damaged: it stops before the picture is complete.');
      if (!h.rle) { need(at + bytes <= b.length, DAMAGED); put(at); at += bytes; continue; }
      const packet = b[at++];
      const count = Math.min((packet & 127) + 1, total - k);
      if (packet & 128) {
        need(at + bytes <= b.length, DAMAGED);
        for (let i = 0; i < count; i += 1) put(at);
        at += bytes;
      } else {
        need(at + count * bytes <= b.length, DAMAGED);
        for (let i = 0; i < count; i += 1) { put(at); at += bytes; }
      }
    }
    return { width, height, rgba: out, orientation: 1 };
  }

  const api = { decode, header };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Tga = api;
}(this));
