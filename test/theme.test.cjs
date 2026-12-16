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

test('the theme list is taken in at a tag, and it is v0.6.0 or later', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'theme.lock'), 'utf8'));
  assert.match(lock.tag, /^v\d+\.\d+\.\d+$/);
  const [major, minor] = lock.tag.slice(1).split('.').map(Number);
  assert.ok(major > 0 || minor >= 6, `theme.lock is at ${lock.tag}`);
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

// recon-theme 0.5.0: buttons.css has to come after the app's own styles and after every look, or the buttons stay plain.
// Our own button names are .tb-btn and .tb-primary, which the theme knows; no other class is used on a button.
test('buttons.css is linked last, and every button has a class the theme styles', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1].replace('shared/theme/', ''));
  assert.deepStrictEqual(sheets, ['theme.css', 'style.css', 'shared-core/update-notice/update-notice.css', 'glass.css', 'metallic.css', 'crystal.css', 'neon.css', 'matte.css', 'retro.css', 'holographic.css', 'carbon.css', 'buttons.css']);
  const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(buttons.length > 0);
  for (const tag of buttons) assert.match(tag, /class="tb-btn( [\w-]+)*"/, `a button the theme does not style: ${tag}`);
  const css = fs.readFileSync(path.join(SHARED, 'buttons.css'), 'utf8');
  for (const name of ['.tb-btn', '.tb-primary']) assert.ok(css.includes(name), `buttons.css knows ${name}`);
});

test('every look in the picker has its stylesheet, and the nine shared looks are offered, by their shared names', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const looks = [...app.match(/const LOOKS = \[(.*?)\];/s)[1].matchAll(/\['(\w+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual(looks, ['solid', 'metallic', 'glass', 'crystal', 'neon', 'matte', 'retro', 'holographic', 'carbon']);
  for (const name of ['Neon Glow', 'Matte', 'Retro CRT', 'Holographic', 'Carbon']) assert.ok(app.includes(`'${name}'`), name);
  for (const look of looks.filter((l) => l !== 'solid')) {
    assert.ok(fs.readFileSync(path.join(SHARED, `${look}.css`), 'utf8').includes(`data-surface="${look}"`), `${look}.css styles its look`);
  }
});

// Owner finding, 12 December (Audio Studio 1.5.0): a look has to reach every surface through the shared tokens. Two ways an app
// stops it: a colour written into its own CSS, and an id selector that sets a surface's background or edge (an id outweighs
// the looks' selectors). Neither is allowed in style.css. Black behind a picture in full screen is the one colour written
// out, on purpose: pictures are looked at on black, whatever the theme.
test('our own style.css has no colour of its own and no id rule that paints a surface', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
  const allowed = (selector) => selector === 'body.full #stage';
  for (const { selector, body } of rules) {
    if (allowed(selector)) continue;
    assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\blab\(/i, `a colour of its own in "${selector}"`);
    if (/#[\w-]/.test(selector.replace(/\[[^\]]*\]/g, ''))) {
      assert.doesNotMatch(body, /(^|[;\s])(background[\w-]*|border[\w-]*|box-shadow|backdrop-filter)\s*:/, `an id rule paints a surface: "${selector}"`);
    }
  }
});
