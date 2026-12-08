'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { sniff, refusal } = require('../src/main/sniff');
const { pictures } = require('../src/main/folder');

const dir = path.join(__dirname, 'pictures');
const EXPECT = {
  'a.jpg': ['JPEG', 64, 48], 'b.png': ['PNG', 64, 48], 'c.gif': ['GIF', 32, 32, 2], 'd.webp': ['WebP', 40, 30],
  'e.bmp': ['BMP', 24, 24], 'f.ico': ['Icon (ICO)', 32, 32], 'g-animated.png': ['Animated PNG', 32, 24, 5],
  'h.cur': ['Cursor (CUR)', 32, 32], 'i.avif': ['AVIF', 64, 48], 'j.jxl': ['JPEG XL', 64, 48], 'k.svg': ['SVG'],
};

test('each kind is told from its contents, with its size', () => {
  for (const [file, [label, width, height, frames]] of Object.entries(EXPECT)) {
    const info = sniff(fs.readFileSync(path.join(dir, file)));
    assert.strictEqual(info.label, label, file);
    assert.strictEqual(info.width, width, `${file} width`);
    assert.strictEqual(info.height, height, `${file} height`);
    if (frames) assert.strictEqual(info.frames, frames, `${file} frames`);
    assert.strictEqual(refusal(info), null, file);
  }
});

test('what can’t be opened is refused in words', () => {
  const huge = Buffer.from(fs.readFileSync(path.join(dir, 'b.png')));
  huge.writeUInt32BE(100000, 16);
  assert.match(refusal(sniff(huge)), /safety limit/);
  assert.match(refusal(sniff(Buffer.from('hello, not a picture'))), /doesn’t look like a picture/);
  assert.match(refusal(sniff(Buffer.from('<html><svg></svg></html>'))), /doesn’t look like/);
  // HEIC is handed to the window, which reads its structure; a size over the limit is still refused here.
  const heic = Buffer.from(fs.readFileSync(path.join(__dirname, 'heic', 'grid.heic')));
  assert.deepStrictEqual([sniff(heic).label, sniff(heic).width, refusal(sniff(heic))], ['HEIC', 480, null]);
  heic.writeUInt32BE(600000, heic.indexOf(Buffer.from([0, 0, 1, 224, 0, 0, 1, 144])));
  assert.match(refusal(sniff(heic)), /safety limit/);
  assert.match(refusal(sniff(Buffer.from('II*\0\x08\0\0\0', 'latin1'))), /TIFF/);
  assert.match(refusal(sniff(fs.readFileSync(path.join(dir, 'c.gif'))), { side: 65535, pixels: 1e8, frames: 1 }), /frames/);
});

test('damaged and random input never throws or hangs', () => {
  for (const file of Object.keys(EXPECT)) {
    const whole = fs.readFileSync(path.join(dir, file));
    for (let n = 0; n <= Math.min(whole.length, 600); n += 1) refusal(sniff(whole.subarray(0, n)));
    let seed = 1;
    for (let round = 0; round < 400; round += 1) {
      const bad = Buffer.from(whole);
      for (let i = 0; i < 6; i += 1) {
        seed = (seed * 48271) % 2147483647;
        bad[seed % bad.length] = [0, 1, 0x7f, 0xff][seed % 4];
      }
      refusal(sniff(bad));
    }
  }
});

test('the folder is stepped through in number order, pictures only', async (t) => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rp-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const n of ['p10.jpg', 'p2.JPG', 'notes.txt', '.hidden.png', 'odd.dat']) fs.writeFileSync(path.join(tmp, n), '');
  const found = await pictures(path.join(tmp, 'p10.jpg'));
  assert.deepStrictEqual(found.files.map((f) => path.basename(f)), ['p2.JPG', 'p10.jpg']);
  assert.strictEqual(found.index, 1);
  assert.strictEqual((await pictures(path.join(tmp, 'odd.dat'))).files.length, 3);
});
