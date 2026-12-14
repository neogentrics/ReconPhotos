'use strict';
// The header reader meets every file first. Whatever the bytes, it answers; a header that claims too much is refused there.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { sniff, refusal } = require('../src/main/sniff');
const { make, claims, scramble, SAMPLES } = require('./hostile-engine.cjs');

const samples = () => [SAMPLES, path.join(__dirname, 'heic')].flatMap((dir) => fs.readdirSync(dir).map((n) => fs.readFileSync(path.join(dir, n))));

const answer = (bytes) => {
  const info = sniff(bytes);
  const why = refusal(info);
  assert.ok(why === null || typeof why === 'string');
};

test('every sample cut at every length, and scrambled thousands of times, gets an answer and never an error', () => {
  for (const whole of samples()) {
    for (let n = 0; n <= Math.min(whole.length, 600); n += 1) answer(whole.subarray(0, n));
    for (let seed = 1; seed <= 1500; seed += 1) answer(scramble(whole, seed, 0, 1 + (seed % 12)));
  }
  for (const [, bytes] of make()) answer(bytes);
});

test('a header that claims far too much is refused before anything decodes it', () => {
  // An SVG's size is only known once the window has read it: that one is in the app test
  for (const [name, bytes] of claims().filter(([n]) => !n.endsWith('.svg'))) assert.match(refusal(sniff(bytes)) ?? 'shown', /safety limit/, name);
});
