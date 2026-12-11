'use strict';
// What the readers of the plain picture formats (QOI, TGA, PNM, TIFF) share. Each reader is plain JavaScript that runs in the
// sandboxed viewing window, takes the file's bytes and gives back red, green, blue and alpha numbers. Every number in a file
// is untrusted: sizes are claimed before any memory is taken, every read is bounds-checked, every loop moves forward, and
// anything wrong throws a PictureError whose message is fit to show.
(function (root) {
  const SIDE = 65535;

  class PictureError extends Error {}
  const need = (ok, what) => { if (!ok) throw new PictureError(what); };

  /** The picture says it is this big: is that a size, and one we allow? Done before any memory is taken. */
  function claim(width, height, maxPixels, label) {
    need(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0, `This ${label} file is damaged: its size is not a real size.`);
    need(width <= SIDE && height <= SIDE && width * height <= maxPixels, `This picture is ${width} × ${height} pixels, which is over the safety limit.`);
  }

  /** Memory for the finished picture. */
  function pixels(width, height) {
    try { return new Uint8ClampedArray(width * height * 4); } catch { throw new PictureError('There isn’t enough memory to show this picture.'); }
  }

  const api = { PictureError, need, claim, pixels, SIDE };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Raster = api;
}(this));
