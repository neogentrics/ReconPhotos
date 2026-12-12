'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { strip, apply, TEMPLATES } = require('../scripts/no-winshell.cjs');
const pkg = require('../package.json');

test('only the lines that call WinShell go', () => {
  const before = 'a\n  WinShell::SetLnkAUMI "$x" "${APP_ID}"\nb\r\n\tWinShell::UninstShortcut "$y"\r\nc\n';
  assert.equal(strip(before), 'a\nb\r\nc\n');
  assert.equal(strip('nothing here\n'), 'nothing here\n');
});

test('electron-builder’s installer script has no call to WinShell once it is taken out', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'rphotos-nsis-test-'));
  try {
    fs.cpSync(TEMPLATES, copy, { recursive: true });
    apply(copy);                  // throws if any of its files still names WinShell
    assert.equal(apply(copy), 0, 'a second time there is nothing left to take out');
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('the shortcuts are still made by NSIS itself, not only by the plug-in', () => {
  const text = fs.readFileSync(path.join(TEMPLATES, 'include', 'installer.nsh'), 'utf8');
  assert.match(text, /CreateShortCut "\$newStartMenuLink"/);
  assert.match(text, /CreateShortCut "\$newDesktopLink"/);
});

test('the Windows build takes it out first, and the notices no longer list it', () => {
  assert.match(pkg.scripts['predist:win'], /^node scripts\/no-winshell\.cjs$/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'THIRD_PARTY_NOTICES.md'), 'utf8'), /\| \[WinShell\]/);
});
