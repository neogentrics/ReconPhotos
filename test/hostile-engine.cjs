'use strict';
// Broken and hostile copies of the sample pictures, for the decoders we did not write (Chromium's) and for the header reader
// in front of them. Made the same way every run: a fixed seed, no real pictures.
const fs = require('node:fs');
const path = require('node:path');

const SAMPLES = path.join(__dirname, 'pictures');

function random(seed) {
  let s = seed;
  return (n) => { s = (s * 48271) % 2147483647; return s % n; };
}

/** The bytes with some of them changed, from `from` on. */
function scramble(bytes, seed, from = 0, how = 8) {
  const out = Buffer.from(bytes);
  const next = random(seed);
  if (out.length > from) for (let i = 0; i < how; i += 1) out[from + next(out.length - from)] = [0, 1, 2, 0x7f, 0x80, 0xff, next(256)][next(7)];
  return out;
}

const patch = (bytes, at, value) => { const out = Buffer.from(bytes); Buffer.from(value).copy(out, at); return out; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

const sample = (name) => fs.readFileSync(path.join(SAMPLES, name));

/** [name, bytes] pairs whose headers claim far more than the file holds. */
function claims() {
  return [
    ['claims-huge.png', patch(sample('b.png'), 16, Buffer.concat([u32(100000), u32(100000)]))],
    ['claims-huge.gif', patch(sample('c.gif'), 6, [0xff, 0xff, 0xff, 0xff])],
    ['claims-huge.bmp', patch(sample('e.bmp'), 18, [0, 0, 1, 0, 0, 0, 1, 0])],
    ['claims-huge.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1000000" height="1000000"><rect width="10" height="10"/></svg>')],
  ];
}

/** Every sample cut short and scrambled, then the headers that lie. */
function make() {
  const files = [];
  for (const [i, name] of fs.readdirSync(SAMPLES).sort().entries()) {
    const whole = sample(name);
    const ext = path.extname(name);
    const stem = name.slice(0, -ext.length);
    files.push([`${stem}-cut-a-third${ext}`, whole.subarray(0, Math.ceil(whole.length / 3))]);
    files.push([`${stem}-cut-end${ext}`, whole.subarray(0, whole.length - 7)]);
    files.push([`${stem}-scrambled-inside${ext}`, scramble(whole, 1000 + i, Math.min(32, whole.length >> 1))]);
    files.push([`${stem}-scrambled-anywhere${ext}`, scramble(whole, 2000 + i)]);
  }
  files.push(...claims());
  // Entities that would grow to gigabytes if they were all written out.
  let entities = '<!ENTITY a0 "ha">';
  for (let i = 1; i <= 9; i += 1) entities += `<!ENTITY a${i} "${`&a${i - 1};`.repeat(10)}">`;
  files.push(['entities.svg', Buffer.from(`<?xml version="1.0"?><!DOCTYPE svg [${entities}]><svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><text y="20">&a9;</text></svg>`)]);
  return files;
}

module.exports = { make, claims, scramble, random, sample, SAMPLES };
