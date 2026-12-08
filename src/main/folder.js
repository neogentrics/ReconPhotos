'use strict';
// The other pictures beside the open one. Names only pick what is stepped through; the contents still decide what opens.
const fs = require('node:fs/promises');
const path = require('node:path');

const EXTENSIONS = ['jpg', 'jpeg', 'jpe', 'jfif', 'png', 'apng', 'gif', 'webp', 'avif', 'jxl', 'bmp', 'dib', 'ico', 'cur', 'svg',
  'heic', 'heif', 'tif', 'tiff', 'qoi'];
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

async function pictures(file) {
  const dir = path.dirname(file);
  const own = path.basename(file);
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { /* the file may still open */ }
  const names = entries
    .filter((e) => !e.isDirectory() && !e.name.startsWith('.') && EXTENSIONS.includes(path.extname(e.name).slice(1).toLowerCase()))
    .map((e) => e.name);
  if (!names.includes(own)) names.push(own);
  names.sort(order.compare);
  return { files: names.map((n) => path.join(dir, n)), index: names.indexOf(own) };
}

module.exports = { pictures, EXTENSIONS };
