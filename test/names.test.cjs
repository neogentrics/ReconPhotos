'use strict';
// The app was renamed from Recon Photos to RT Photos on 18 December 2026 (owner's decision). The old product name must not
// be left in anything that ships or any live text. Where it may appear on purpose:
//  - the installer's first page and the release notes, which tell people with an old alpha to uninstall it
//  - the release notes and decision record of builds and choices made under the old name (history, not edited)
//  - dated lines in ROADMAP.md's change log
// "Recon Towers" (the company) and recon-core / recon-theme (the shared parts) keep their names.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OLD = /Recon[ -]?Photos|recon[-_]?photos|ReconPhotos|recontowers\.photos/i;
const ALLOWED = [/^build\/installer\.nsh$/, /^docs\/releases\/v0\.1\.0-alpha\.\d+\.md$/, /^docs\/releases\/v0\.2\.0-alpha\.1\.md$/, /^docs\/decisions\.md$/, /^test\/names\.test\.cjs$/];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);
const TEXT = /\.(js|cjs|mjs|json|html|css|md|svg|yml|yaml|nsh|sh|py|txt)$|^LICENSE$/;

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (TEXT.test(entry.name)) yield path.relative(ROOT, full).split(path.sep).join('/');
  }
}

test('the old product name is left in no shipped string, doc or workflow', () => {
  const found = [];
  let read = 0;
  for (const file of files(ROOT)) {
    if (ALLOWED.some((re) => re.test(file))) continue;
    read += 1;
    fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
      if (file === 'ROADMAP.md' && /^- 20\d\d-\d\d-\d\d:/.test(line)) return;
      if (OLD.test(line)) found.push(`${file}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  assert.ok(read > 40, 'the scan found too few files to mean anything');
  assert.deepStrictEqual(found, []);
});

test('the new names are the ones the build uses, and the installer says to uninstall an old copy first', () => {
  const pkg = require('../package.json');
  assert.strictEqual(pkg.name, 'rt-photos');
  assert.strictEqual(pkg.productName, 'RT Photos');
  assert.strictEqual(pkg.build.productName, 'RT Photos');
  assert.strictEqual(pkg.build.appId, 'com.recontowers.rtphotos');
  assert.match(pkg.repository.url, /neogentrics\/rt-photos/);
  assert.match(pkg.scripts['dist:linux'], /productName=RT-Photos/);
  assert.strictEqual(pkg.build.nsis.include, 'build/installer.nsh');
  const nsh = fs.readFileSync(path.join(ROOT, 'build', 'installer.nsh'), 'utf8');
  assert.match(nsh, /!macro customWelcomePage/);
  assert.match(nsh, /MUI_WELCOMEPAGE_TEXT "[^"]*uninstall it first/);
  assert.match(nsh, /!insertmacro MUI_PAGE_WELCOME/);
  const notes = fs.readFileSync(path.join(ROOT, 'docs', 'releases', `v${pkg.version}.md`), 'utf8');
  assert.match(notes, /Uninstall the old Recon Photos first/);
});

test('the update check and the About screen name the new repository and product', () => {
  const updates = fs.readFileSync(path.join(ROOT, 'src', 'main', 'updates.js'), 'utf8');
  assert.match(updates, /github\.com\/neogentrics\/rt-photos\/releases/);
  assert.match(updates, /api\.github\.com\/repos\/neogentrics\/rt-photos\/releases/);
});
