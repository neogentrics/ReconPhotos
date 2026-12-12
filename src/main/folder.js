'use strict';
// The other pictures beside the open one. Names only pick what is stepped through; the contents still decide what opens.
const fs = require('node:fs/promises');
const path = require('node:path');

// The one list of what opens: the Open box, the stepping and the "Supported file types" window all come from it.
const OPENS = [
  ['JPEG', ['jpg', 'jpeg', 'jpe', 'jfif']], ['PNG, also animated', ['png', 'apng']], ['GIF, also animated', ['gif']],
  ['WebP', ['webp']], ['AVIF', ['avif']], ['JPEG XL', ['jxl']], ['BMP', ['bmp', 'dib']], ['Icon', ['ico']], ['Cursor', ['cur']],
  ['SVG', ['svg']], ['HEIC, with this computer’s HEVC decoder', ['heic', 'heif']],
  ['TIFF, also with several pages', ['tif', 'tiff']], ['QOI', ['qoi']], ['TGA', ['tga', 'icb', 'vda', 'vst']], ['PNM, meaning PBM, PGM, PPM and PAM', ['pbm', 'pgm', 'ppm', 'pnm', 'pam']],
];
const NOT_YET = [['TIFF in the BigTIFF form, or with CMYK, fax or old-JPEG data', ['tif', 'tiff']], ['PFM (floating-point PNM)', ['pfm']]];
const SUPPORTED = OPENS.flatMap(([, extensions]) => extensions);
// Stepping through a folder stops at the kinds not opened yet too, so they are explained rather than silently missed.
const EXTENSIONS = [...SUPPORTED, ...NOT_YET.flatMap(([, extensions]) => extensions)];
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

module.exports = { pictures, OPENS, NOT_YET, SUPPORTED };
