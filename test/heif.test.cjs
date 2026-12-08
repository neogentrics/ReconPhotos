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
  for (const name of ['grid.heic', 'single.heic', 'display-p3.heic']) {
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
