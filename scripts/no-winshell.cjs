'use strict';
// Takes the WinShell plug-in out of the Windows installer. electron-builder's installer script calls it to put an app
// id on the shortcuts and to unpin them again; its author gives only the word "Freeware" for a licence (see
// THIRD_PARTY_NOTICES.md), and the owner wants no part with an unclear licence. Nothing in this app needs those calls:
// the shortcuts are made and removed by NSIS itself. NSIS puts a plug-in into the installer only when the script calls
// it, so with the calls gone the plug-in is not in the installer, the uninstaller or the portable file.
//
//   node scripts/no-winshell.cjs           edits electron-builder's installer script in node_modules (npm run dist:win does this first)
//   node scripts/no-winshell.cjs --check   changes nothing; tries it on a copy and fails if any call to WinShell would be left
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TEMPLATES = path.join(__dirname, '..', 'node_modules', 'app-builder-lib', 'templates', 'nsis');
const CALL = /^[ \t]*WinShell::.*\r?\n/gm;

/** The text without its lines that call WinShell. */
const strip = (text) => text.replace(CALL, '');

const filesIn = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((entry) => (entry.isDirectory() ? filesIn(path.join(dir, entry.name)) : [path.join(dir, entry.name)]))
  .filter((file) => /\.(nsh|nsi)$/i.test(file));

/** Strips every installer script under `dir`; returns how many calls went, and fails if the name is still there. */
function apply(dir) {
  let removed = 0;
  for (const file of filesIn(dir)) {
    const text = fs.readFileSync(file, 'utf8');
    const stripped = strip(text);
    removed += (text.match(CALL) || []).length;
    if (stripped !== text) fs.writeFileSync(file, stripped);
    if (/WinShell/i.test(stripped)) throw new Error(`${path.relative(dir, file)} still mentions WinShell after the calls were removed`);
  }
  return removed;
}

function main(check) {
  if (!fs.existsSync(TEMPLATES)) throw new Error(`electron-builder's installer script is not at ${TEMPLATES}; run npm ci`);
  if (!check) {
    const removed = apply(TEMPLATES);
    console.log(removed ? `WinShell: ${removed} calls taken out of the installer script` : 'WinShell: already out of the installer script');
    return;
  }
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'rphotos-nsis-'));
  try {
    fs.cpSync(TEMPLATES, copy, { recursive: true });
    console.log(`WinShell: ${apply(copy)} calls would be taken out, and none is left`);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { main(process.argv.includes('--check')); } catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { strip, apply, TEMPLATES };
