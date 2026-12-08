'use strict';
// The shared theme here is exactly what theme.lock says (no copied file edited, removed or added to), and every theme in
// its list has rules in theme.css. Works offline: nothing is fetched. A full contrast check over every theme and look
// (with a margin of 4.7:1 or more) is v0.1.0 work, from recon-theme's test/colors.test.mjs and test/looks/.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const SHARED = path.join(ROOT, 'src', 'renderer', 'shared', 'theme');

test('the shared theme is the copy theme.lock describes', async () => {
  const { verify } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'theme-sync.mjs')));
  assert.deepStrictEqual(verify(ROOT), []);
});

test('the theme list is taken in at a tag, and it is v0.4.0 or later', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'theme.lock'), 'utf8'));
  assert.match(lock.tag, /^v\d+\.\d+\.\d+$/);
  const [major, minor] = lock.tag.slice(1).split('.').map(Number);
  assert.ok(major > 0 || minor >= 4, `theme.lock is at ${lock.tag}`);
  assert.ok(lock.pieces.theme.files['themes.json'], 'themes.json is copied');
});

test('every theme in the list has its rules in theme.css, and the list is well formed', () => {
  const list = JSON.parse(fs.readFileSync(path.join(SHARED, 'themes.json'), 'utf8'));
  const css = fs.readFileSync(path.join(SHARED, 'theme.css'), 'utf8');
  const groups = new Set(list.groups.map((g) => g.id));
  const ids = new Set();
  for (const t of list.themes) {
    assert.ok(!ids.has(t.id), `${t.id} is listed twice`);
    ids.add(t.id);
    assert.ok(groups.has(t.group), `${t.id} is in a group that is not listed`);
    assert.ok(['light', 'dark'].includes(t.tone), `${t.id} has a tone`);
    assert.ok(css.includes(`:root[data-theme="${t.id}"]`), `theme.css has no rules for ${t.id}`);
  }
  assert.ok(list.themes.some((t) => t.tone === 'dark') && list.themes.some((t) => t.tone === 'light'), 'Auto needs one of each');
});

test('no theme id is written in this app’s own code (the picker is drawn from the list)', () => {
  const list = JSON.parse(fs.readFileSync(path.join(SHARED, 'themes.json'), 'utf8'));
  const own = ['src/renderer/app.js', 'src/renderer/style.css', 'src/renderer/index.html', 'src/main/main.js']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  // Looking for a theme id only inside quotes or an attribute selector: an ordinary word like “light” in a comment is fine.
  for (const t of list.themes) {
    assert.ok(!own.includes(`[data-theme="${t.id}"]`) && !own.includes(`'theme-${t.id}'`), `${t.id} is written in the app’s code`);
  }
});
