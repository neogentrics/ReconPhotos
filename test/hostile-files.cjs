'use strict';
// Broken and hostile files for the readers of QOI, TGA, PNM and TIFF, made here so that no file of someone else's is kept. Each
// must be refused with a plain message, quickly, without taking much memory: a size claimed by a few bytes, a count that does not
// fit the file, a loop in the page chain, a few bytes that unpack to a gigabyte, and so on. Used by hostile.test.cjs, and by the
// app test, which opens each in the real window.
const zlib = require('node:zlib');

const u16 = (v, little = true) => { const b = Buffer.alloc(2); if (little) b.writeUInt16LE(v); else b.writeUInt16BE(v); return b; };
const u32 = (v, little = true) => { const b = Buffer.alloc(4); if (little) b.writeUInt32LE(v >>> 0); else b.writeUInt32BE(v >>> 0); return b; };

/**
 * A TIFF from a list of pages; each page is { fields: [[tag, type, values]], data: Buffer, next?: offset to use instead }.
 * Field types: 1 byte, 3 short, 4 long. StripOffsets and StripByteCounts are added unless given.
 */
function tiff(pages, { little = true } = {}) {
  const parts = [Buffer.from(little ? 'II*\0' : 'MM\0*'), u32(0, little)];
  let size = 8;
  const push = (buf) => { parts.push(buf); size += buf.length; return size - buf.length; };
  const where = [];
  for (const page of pages) {
    const dataAt = push(page.data || Buffer.alloc(0));
    if (size % 2) push(Buffer.alloc(1));
    const fields = [...page.fields];
    if (!fields.some((f) => f[0] === 273)) fields.push([273, 4, [dataAt]], [279, 4, [(page.data || Buffer.alloc(0)).length]]);
    fields.sort((a, b) => a[0] - b[0]);
    const ifdAt = size;
    const tail = [];
    let tailAt = ifdAt + 2 + fields.length * 12 + 4;
    const entries = fields.map(([tag, type, values]) => {
      const raw = Buffer.concat(values.map((v) => (type === 1 ? Buffer.from([v]) : type === 3 ? u16(v, little) : u32(v, little))));
      const head = Buffer.concat([u16(tag, little), u16(type, little), u32(values.length, little)]);
      if (raw.length <= 4) return Buffer.concat([head, raw, Buffer.alloc(4 - raw.length)]);
      const at = tailAt;
      tail.push(raw); tailAt += raw.length;
      return Buffer.concat([head, u32(at, little)]);
    });
    push(Buffer.concat([u16(fields.length, little), ...entries, u32(page.next || 0, little), ...tail]));
    where.push(ifdAt);
  }
  const out = Buffer.concat(parts);
  (little ? out.writeUInt32LE(where[0], 4) : out.writeUInt32BE(where[0], 4));
  where.forEach((at, i) => {
    if (pages[i].next) return;
    if (i + 1 >= where.length) return;
    const n = little ? out.readUInt16LE(at) : out.readUInt16BE(at);
    (little ? out.writeUInt32LE(where[i + 1], at + 2 + n * 12) : out.writeUInt32BE(where[i + 1], at + 2 + n * 12));
  });
  return out;
}

const rgb = (w, h, compression = 1) => [[256, 4, [w]], [257, 4, [h]], [258, 3, [8, 8, 8]], [259, 3, [compression]], [262, 3, [2]], [277, 3, [3]], [278, 3, [h]]];

function make() {
  const files = {};
  const qoi = (w, h, body = Buffer.alloc(0), channels = 4) => Buffer.concat([Buffer.from('qoif'), u32(w, false), u32(h, false), Buffer.from([channels, 0]), body]);
  files['qoi-65535-square.qoi'] = qoi(65535, 65535, Buffer.alloc(64));
  files['qoi-claims-100-million-pixels.qoi'] = qoi(10000, 10000, Buffer.alloc(30));
  files['qoi-zero-width.qoi'] = qoi(0, 10, Buffer.alloc(30));
  files['qoi-ends-early.qoi'] = qoi(100, 100, Buffer.from([0xc0, 0xc0, 0xc0]));
  files['qoi-bad-channels.qoi'] = qoi(4, 4, Buffer.alloc(30), 9);
  files['qoi-header-only.qoi'] = qoi(2, 2, Buffer.alloc(0));

  const tga = (w, h, { type = 2, depth = 24, flags = 0, map = 0, body = Buffer.alloc(0), mapBytes = Buffer.alloc(0), mapType = 0, mapDepth = 0 } = {}) => Buffer.concat([
    Buffer.from([0, mapType, type]), u16(0), u16(map), Buffer.from([mapDepth]), u16(0), u16(0), u16(w), u16(h), Buffer.from([depth, flags]), mapBytes, body]);
  files['tga-65535-square.tga'] = tga(65535, 65535, { body: Buffer.alloc(100) });
  files['tga-claims-more-than-it-holds.tga'] = tga(4000, 4000, { body: Buffer.alloc(300) });
  files['tga-packed-claims-too-much.tga'] = tga(30000, 4000, { type: 10, body: Buffer.from([0x80, 1, 2, 3]) });
  files['tga-packed-runs-past-the-end.tga'] = tga(100, 100, { type: 10, body: Buffer.concat(Array.from({ length: 5 }, () => Buffer.from([0xff, 1, 2, 3]))) });
  files['tga-colour-not-in-palette.tga'] = tga(2, 1, { type: 1, depth: 8, map: 2, mapType: 1, mapDepth: 24, mapBytes: Buffer.alloc(6), body: Buffer.from([0, 7]) });

  files['pnm-65535-square.ppm'] = Buffer.from('P6\n65535 65535\n255\n' + 'x'.repeat(40));
  files['pnm-claims-more-than-it-holds.ppm'] = Buffer.from('P6\n9000 9000\n255\n' + 'x'.repeat(300));
  files['pnm-maxval-zero.ppm'] = Buffer.from('P6\n2 2\n0\n' + 'x'.repeat(12));
  files['pnm-maxval-too-big.ppm'] = Buffer.from('P6\n2 2\n65536\n' + 'x'.repeat(24));
  files['pnm-text-ends-early.ppm'] = Buffer.from('P3\n100 100\n255\n1 2 3 4 5 6 7 8 9\n');
  files['pnm-number-too-long.ppm'] = Buffer.from(`P3\n${'9'.repeat(5000)} 1\n255\n`);
  files['pnm-comments-without-end.ppm'] = Buffer.from(`P6\n# ${'a'.repeat(100000)}`);
  files['pnm-pam-no-endhdr.pam'] = Buffer.from('P7\nWIDTH 2\nHEIGHT 2\nDEPTH 3\nMAXVAL 255\nTUPLTYPE RGB\n' + 'x'.repeat(12));
  files['pnm-pam-unknown-tuple.pam'] = Buffer.from('P7\nWIDTH 1\nHEIGHT 1\nDEPTH 3\nMAXVAL 255\nTUPLTYPE CMYK\nENDHDR\nxxx');

  const small = rgb(2, 2);
  const tiny = Buffer.alloc(12, 7);
  files['tiff-65535-square.tif'] = tiff([{ fields: rgb(65535, 65535), data: tiny }]);
  files['tiff-zero-width.tif'] = tiff([{ fields: rgb(0, 4), data: tiny }]);
  files['tiff-plain-claims-more-than-it-holds.tif'] = tiff([{ fields: rgb(1000, 1000), data: tiny }]);
  files['tiff-strip-past-the-end.tif'] = tiff([{ fields: [...small, [273, 4, [100000]], [279, 4, [12]]], data: tiny }]);
  files['tiff-no-strips.tif'] = tiff([{ fields: [...small, [273, 4, [0]], [279, 4, [0]]], data: tiny }]);
  files['tiff-first-list-beyond-the-file.tif'] = (() => { const t = Buffer.from(tiff([{ fields: small, data: tiny }])); t.writeUInt32LE(999999, 4); return t; })();
  files['tiff-chain-loops-back.tif'] = (() => { const t = Buffer.from(tiff([{ fields: small, data: tiny }])); const at = t.readUInt32LE(4); const n = t.readUInt16LE(at); t.writeUInt32LE(at, at + 2 + n * 12); return t; })();
  // ten thousand and five lists in a chain, each the same small one, so the page count is over the limit
  files['tiff-10005-pages.tif'] = (() => {
    const head = Buffer.from(tiff([{ fields: small, data: tiny }]));
    const at = head.readUInt32LE(4);
    const n = head.readUInt16LE(at);
    const len = 2 + n * 12 + 4;
    const copies = [head];
    let base = head.length;
    for (let i = 0; i < 10004; i += 1) { copies.push(head.subarray(at, at + len)); }
    const out = Buffer.concat(copies);
    for (let i = 0; i <= 10004; i += 1) {
      const here = i === 0 ? at : base + (i - 1) * len;
      out.writeUInt32LE(i === 10004 ? 0 : base + i * len, here + 2 + n * 12);
    }
    return out;
  })();
  files['tiff-more-strips-than-it-lists.tif'] = tiff([{ fields: [[256, 4, [8000]], [257, 4, [8000]], [258, 3, [8]], [259, 3, [1]], [262, 3, [1]], [277, 3, [1]], [278, 3, [1]], [273, 4, [8]], [279, 4, [8000]]], data: tiny }]);
  files['tiff-one-pixel-tiles.tif'] = tiff([{ fields: [[256, 4, [8000]], [257, 4, [8000]], [258, 3, [8]], [259, 3, [1]], [262, 3, [1]], [277, 3, [1]], [322, 4, [1]], [323, 4, [1]], [324, 4, [8]], [325, 4, [1]]], data: tiny }]);
  files['tiff-huge-tiles.tif'] = tiff([{ fields: [[256, 4, [65535]], [257, 4, [65535]], [258, 3, [8]], [259, 3, [1]], [262, 3, [1]], [277, 3, [4]], [322, 4, [65535]], [323, 4, [65535]], [324, 4, [8]], [325, 4, [8]]], data: tiny }]);
  files['tiff-offset-count-over-the-file.tif'] = (() => { const t = Buffer.from(tiff([{ fields: small, data: tiny }])); const at = t.readUInt32LE(4); const n = t.readUInt16LE(at); for (let i = 0; i < n; i += 1) { const e = at + 2 + i * 12; if (t.readUInt16LE(e) === 273) t.writeUInt32LE(0xffffffff, e + 4); } return t; })();
  // a few bytes of Deflate that would unpack to a very large picture, and a few of PackBits and LZW the same
  const zeros = zlib.deflateSync(Buffer.alloc(8 * 1024 * 1024));
  files['tiff-deflate-claims-192-megabytes.tif'] = tiff([{ fields: rgb(8000, 8000, 8), data: zeros }]);
  files['tiff-deflate-not-deflate.tif'] = tiff([{ fields: rgb(100, 100, 8), data: Buffer.alloc(40000, 0x55) }]);
  files['tiff-deflate-ends-early.tif'] = tiff([{ fields: rgb(100, 100, 8), data: zlib.deflateSync(Buffer.alloc(100)) }]);
  files['tiff-packbits-claims-too-much.tif'] = tiff([{ fields: rgb(4000, 4000, 32773), data: Buffer.from([0x81, 0x00].concat(Array(60).fill(0x81))) }]);
  files['tiff-lzw-claims-too-much.tif'] = tiff([{ fields: rgb(4000, 4000, 5), data: Buffer.alloc(30, 0x80) }]);
  files['tiff-lzw-garbage.tif'] = tiff([{ fields: rgb(40, 40, 5), data: Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 97 + 13) & 255)) }]);
  files['tiff-lzw-old-form.tif'] = tiff([{ fields: rgb(4, 4, 5), data: Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) }]);
  files['tiff-jpeg-block-of-another-size.tif'] = tiff([{ fields: rgb(8, 8, 7), data: Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 100, 0, 100, 3, 1, 0x22, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]) }]);
  files['tiff-palette-wrong-length.tif'] = tiff([{ fields: [[256, 4, [2]], [257, 4, [2]], [258, 3, [8]], [259, 3, [1]], [262, 3, [3]], [277, 3, [1]], [320, 3, [1, 2, 3]]], data: Buffer.alloc(4) }]);
  files['tiff-16-samples-of-16-bits.tif'] = tiff([{ fields: [[256, 4, [4]], [257, 4, [4]], [258, 3, Array(16).fill(16)], [259, 3, [1]], [262, 3, [2]], [277, 3, [16]], [317, 3, [2]]], data: Buffer.alloc(4 * 4 * 32) }]);
  files['tiff-bits-per-sample-0.tif'] = tiff([{ fields: [[256, 4, [4]], [257, 4, [4]], [258, 3, [0]], [259, 3, [1]], [262, 3, [1]], [277, 3, [1]]], data: Buffer.alloc(16) }]);
  files['tiff-odd-way-up.tif'] = tiff([{ fields: [...small, [274, 3, [99]]], data: tiny }]);
  files['tiff-header-only.tif'] = Buffer.from('II*\0\x08\0\0\0');
  files['tiff-bigtiff-header.tif'] = Buffer.concat([Buffer.from('II+\0\x08\0\0\0'), Buffer.alloc(8)]);
  return files;
}

module.exports = { make, tiff };
