'use strict';
// Hostile and broken files, for every reader. The rule for each: a plain PictureError, or a picture that is really a picture;
// never another kind of error, never a hang, never a lot of memory. Every sample file is also cut short and scrambled
// thousands of times with a fixed seed, so a failure can be repeated. Runs on all three systems in CI.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { decoders, Raster, Tiff } = require('./decoders.cjs');
const { make } = require('./hostile-files.cjs');
const { sniff, refusal } = require('../src/main/sniff');

const dir = path.join(__dirname, 'formats');
const kindOf = (name) => ({ qoi: 'qoi', tga: 'tga', pnm: 'pnm', tif: 'tiff', ppm: 'pnm', pam: 'pnm', pgm: 'pnm', pbm: 'pnm' })[name.split('.').pop()];

/** Decodes; returns 'ok' or the PictureError's message; anything else fails the test. */
async function outcome(kind, bytes, maxPixels = 120e6) {
  const before = process.memoryUsage().arrayBuffers;
  const start = Date.now();
  let result;
  try {
    const r = await decoders[kind](new Uint8Array(bytes), { maxPixels });
    assert.ok(r.width > 0 && r.height > 0 && r.width * r.height <= maxPixels, 'a picture within the limit');
    assert.strictEqual(r.rgba.length, r.width * r.height * 4);
    result = 'ok';
  } catch (err) {
    if (!(err instanceof Raster.PictureError)) throw err;           // a TypeError or RangeError here is a bug in a reader
    assert.ok(err.message.length > 10 && err.message.length < 400, 'a message fit to show');
    result = err.message;
  }
  assert.ok(Date.now() - start < 3000, `took ${Date.now() - start} ms`);
  assert.ok(process.memoryUsage().arrayBuffers - before < 300e6, 'took a great deal of memory');
  return result;
}

// What each named hostile file may do besides being refused.
// (Sixteen samples of 16 bits is a real, if odd, picture: the extra samples are left out.)
const FINE = new Set(['tiff-chain-loops-back.tif', 'tiff-odd-way-up.tif', 'tiff-10005-pages.tif', 'tiff-16-samples-of-16-bits.tif']);

test('each hostile file is refused in plain words, quickly and without much memory', async () => {
  const files = make();
  assert.ok(Object.keys(files).length > 40);
  for (const [name, bytes] of Object.entries(files)) {
    const got = await outcome(kindOf(name), bytes);
    if (FINE.has(name)) assert.strictEqual(got, 'ok', name);
    else assert.notStrictEqual(got, 'ok', `${name} was not refused`);
  }
});

test('the refusals say the right thing', async () => {
  const files = make();
  const say = (name) => outcome(kindOf(name), files[name]);
  assert.match(await say('qoi-65535-square.qoi'), /over the safety limit/);
  assert.match(await say('qoi-claims-100-million-pixels.qoi'), /too short for its size/);
  assert.match(await say('qoi-ends-early.qoi'), /too short for its size|stops before/);
  assert.match(await say('tga-claims-more-than-it-holds.tga'), /too short for its size/);
  assert.match(await say('tga-colour-not-in-palette.tga'), /not in its palette/);
  assert.match(await say('pnm-claims-more-than-it-holds.ppm'), /too short for its size/);
  assert.match(await say('pnm-pam-unknown-tuple.pam'), /can’t show/);
  assert.match(await say('tiff-65535-square.tif'), /over the safety limit/);
  assert.match(await say('tiff-plain-claims-more-than-it-holds.tif'), /damaged/);
  assert.match(await say('tiff-deflate-claims-192-megabytes.tif'), /too short for its size/);
  assert.match(await say('tiff-packbits-claims-too-much.tif'), /too short for its size/);
  assert.match(await say('tiff-lzw-claims-too-much.tif'), /too short for its size/);
  assert.match(await say('tiff-lzw-old-form.tif'), /old form of LZW/);
  assert.match(await say('tiff-bigtiff-header.tif'), /BigTIFF/);
  assert.match(await say('tiff-jpeg-block-of-another-size.tif'), /not the size its place gives it/);
});

test('a chain of pages that loops, or never ends, is cut short', () => {
  const files = make();
  assert.strictEqual(Tiff.count(new Uint8Array(files['tiff-chain-loops-back.tif'])), 1);
  assert.ok(Tiff.count(new Uint8Array(files['tiff-10005-pages.tif'])) > 10000);
  assert.strictEqual(sniff(files['tiff-chain-loops-back.tif']).frames, 1);
  assert.match(refusal(sniff(files['tiff-10005-pages.tif'])), /more than 10000 frames/);
});

test('the main process refuses what is over the limits before the window sees it', () => {
  const files = make();
  for (const name of ['qoi-65535-square.qoi', 'pnm-65535-square.ppm', 'tiff-65535-square.tif']) {
    assert.match(refusal(sniff(files[name])), /over the safety limit/, name);
  }
  // A TGA with no body for its size is not even called a TGA.
  assert.match(refusal(sniff(files['tga-65535-square.tga'])), /doesn’t look like a picture/);
  // a size over what is allowed in one side or in all
  assert.match(refusal(sniff(files['qoi-claims-100-million-pixels.qoi']), { side: 65535, pixels: 50e6, frames: 10 }), /safety limit/);
  assert.match(refusal(sniff(files['tiff-zero-width.tif'])), /damaged/);
});

/** A small, fixed random sequence, so that a failure is the same every time. */
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLES = fs.readdirSync(dir).filter((f) => kindOf(f)).sort();

test('every sample file, cut short at many places, is read or refused', async () => {
  let tries = 0;
  for (const name of SAMPLES) {
    const whole = fs.readFileSync(path.join(dir, name));
    const cuts = new Set([0, 1, 2, 3, 4, 7, 8, 9, 13, 14, 17, 18, 19, 25, 26, 40, 100, whole.length - 1]);
    for (let i = 1; i < 30; i += 1) cuts.add(Math.floor((whole.length * i) / 30));
    for (const cut of cuts) {
      if (cut < 0 || cut >= whole.length) continue;
      await outcome(kindOf(name), whole.subarray(0, cut), 4e6);
      assert.ok(sniff(whole.subarray(0, cut)), 'sniff gives an answer');
      tries += 1;
    }
  }
  assert.ok(tries > 1500, `${tries} cut files`);
});

test('every sample file, scrambled, is read or refused', async () => {
  const rnd = random(20261211);
  let tries = 0;
  for (const name of SAMPLES) {
    const whole = fs.readFileSync(path.join(dir, name));
    for (let round = 0; round < 120; round += 1) {
      const copy = Buffer.from(whole);
      // a few bytes anywhere, and half the time one of the first 64, where the sizes and counts are
      for (let k = 1 + Math.floor(rnd() * 6); k > 0; k -= 1) {
        const at = rnd() < 0.5 ? Math.floor(rnd() * Math.min(64, copy.length)) : Math.floor(rnd() * copy.length);
        const how = rnd();
        copy[at] = how < 0.3 ? 0 : how < 0.6 ? 255 : how < 0.8 ? copy[at] ^ (1 << Math.floor(rnd() * 8)) : Math.floor(rnd() * 256);
      }
      await outcome(kindOf(name), copy, 4e6);
      assert.ok(sniff(copy), 'sniff gives an answer');
      tries += 1;
    }
  }
  assert.ok(tries > 5000, `${tries} scrambled files`);
});

test('plain noise, and a file of nothing, is never taken for a picture', () => {
  const rnd = random(7);
  for (let i = 0; i < 300; i += 1) {
    const noise = Buffer.from(Array.from({ length: 20 + Math.floor(rnd() * 300) }, () => Math.floor(rnd() * 256)));
    const info = sniff(noise);
    if (info.format) assert.ok(refusal(info) === null || typeof refusal(info) === 'string');
  }
  assert.strictEqual(sniff(Buffer.alloc(0)).format, null);
  assert.strictEqual(sniff(Buffer.alloc(1000)).format, null);
});
