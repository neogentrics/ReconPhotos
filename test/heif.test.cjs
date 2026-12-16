'use strict';
// The reader of HEIC structure. No decoding happens here: the pictures are made by scripts/make-test-heic.py.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parse, HeifError } = require('../src/renderer/heif');

const load = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'heic', name)));

test('a grid of tiles, a single picture, turning and colour profiles are read', () => {
  const grid = parse(load('grid.heic'), 1e8);
  assert.deepStrictEqual([grid.width, grid.height, grid.columns, grid.rows, grid.tileWidth, grid.tiles.length], [480, 400, 2, 2, 256, 4]);
  assert.match(grid.tiles[0].codec, /^hvc1\.1\.6\.L\d+/);
  assert.deepStrictEqual([grid.transforms, grid.icc, grid.nclx.matrix], [[], null, 6]);
  for (const tile of grid.tiles) assert.strictEqual(new DataView(tile.data.buffer, tile.data.byteOffset).getUint32(0) + 4 <= tile.data.length, true);
  assert.strictEqual(parse(load('single.heic'), 1e8).tiles.length, 1);
  assert.deepStrictEqual(parse(load('turned.heic'), 1e8).transforms, [{ type: 'irot', turns: 1 }]);
  assert.ok(parse(load('display-p3.heic'), 1e8).icc.length > 128);
});

test('a picture over the pixel limit is refused', () => {
  assert.throws(() => parse(load('grid.heic'), 1000), /safety limit/);
});

test('cut and scrambled files only ever fail with a message', () => {
  for (const name of ['grid.heic', 'single.heic', 'display-p3.heic', 'turned.heic', 'swapped-profile.heic']) {
    const whole = load(name);
    const attempt = (bytes) => {
      try { parse(bytes, 1e8); } catch (err) { if (!(err instanceof HeifError)) throw err; }
    };
    for (let n = 0; n < whole.length; n += 1) attempt(whole.subarray(0, n));
    let seed = 7;
    for (let round = 0; round < 3000; round += 1) {
      const bad = whole.slice();
      for (let i = 0; i < 4; i += 1) {
        seed = (seed * 48271) % 2147483647;
        bad[seed % bad.length] = [0, 1, 2, 0x7f, 0x80, 0xff][seed % 6];
      }
      attempt(bad);
    }
  }
});

test('sizes that claim far too much are refused, whichever box says so', () => {
  for (const name of ['grid.heic', 'single.heic', 'turned.heic']) {
    const whole = load(name);
    const real = parse(whole, 120e6);
    let refused = 0;
    for (let at = 0; at + 16 <= whole.length; at += 1) {
      if (String.fromCharCode(...whole.subarray(at, at + 4)) !== 'ispe') continue;
      const bad = whole.slice();
      new DataView(bad.buffer).setUint32(at + 8, 100000);
      new DataView(bad.buffer).setUint32(at + 12, 100000);
      // Refused, or a size box the reader does not go by (a grid's size is in its grid record): then nothing changes
      try {
        const got = parse(bad, 120e6);
        assert.deepStrictEqual([got.width, got.height, got.tileWidth, got.tileHeight], [real.width, real.height, real.tileWidth, real.tileHeight], `${name}: ispe at ${at}`);
      } catch (err) {
        if (!(err instanceof HeifError)) throw err;
        refused += 1;
      }
    }
    assert.ok(refused > 0, `${name}: no huge size was refused`);
  }
});
