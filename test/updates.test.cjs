'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { newest, feedFor, isPortable, FEED } = require('../src/main/updates');

test('the shared update card is the copy core.lock describes', async () => {
  const { verify } = await import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'core-sync.mjs')));
  assert.deepStrictEqual(verify(path.join(__dirname, '..')), []);
});

test('the newest published version above this one is found; drafts and odd tags are not', () => {
  const list = [{ tag_name: 'v0.1.0-alpha.1' }, { tag_name: 'v0.1.0-alpha.10' }, { tag_name: 'v0.1.0-alpha.2' }, { tag_name: 'v9.9.9', draft: true }, { tag_name: 'nightly' }];
  assert.strictEqual(newest(list, '0.1.0-alpha.2'), '0.1.0-alpha.10');
  assert.strictEqual(newest(list, '0.1.0-alpha.10'), '');
  assert.strictEqual(newest([{ tag_name: 'v0.1.0' }], '0.1.0-alpha.2'), '0.1.0');
  assert.strictEqual(newest([{ tag_name: 'v0.2.0-alpha.1' }], '0.1.0'), '', 'a normal version is not offered a test one');
  assert.strictEqual(newest({ message: 'rate limited' }, '0.1.0'), '');
});

test('the check can only be pointed at this computer', () => {
  assert.strictEqual(feedFor({}), FEED);
  assert.strictEqual(feedFor({ RPHOTOS_UPDATE_FEED: 'https://example.com/x' }), FEED);
  assert.strictEqual(feedFor({ RPHOTOS_UPDATE_FEED: 'http://127.0.0.1.example.com:80/x' }), FEED);
  assert.strictEqual(feedFor({ RPHOTOS_UPDATE_FEED: 'http://127.0.0.1:4567/x' }), 'http://127.0.0.1:4567/x');
});

test('a portable copy is known by what its wrapper sets', () => {
  assert.ok(isPortable({ PORTABLE_EXECUTABLE_DIR: 'D:\\tools' }, 'win32'));
  assert.ok(isPortable({ APPIMAGE: '/home/a/Recon.AppImage' }, 'linux'));
  assert.ok(!isPortable({}, 'win32'));
  assert.ok(!isPortable({}, 'linux'));
  assert.ok(!isPortable({ PORTABLE_EXECUTABLE_DIR: '/x' }, 'darwin'));
});
