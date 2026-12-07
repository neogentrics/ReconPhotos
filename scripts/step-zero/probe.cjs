// Step zero: what can the app's own engine decode on this computer? Run: npx electron scripts/step-zero/probe.cjs
const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sample = (name) => fs.readFileSync(path.join(__dirname, 'samples', name)).toString('base64');

async function inPage(samples) {
  const bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  const out = { claimed: {}, decoded: {}, hevc: {} };
  for (const t of ['jpeg', 'png', 'gif', 'webp', 'avif', 'jxl', 'bmp', 'x-icon', 'tiff', 'heic', 'heif', 'qoi']) {
    out.claimed[t] = await ImageDecoder.isTypeSupported(`image/${t}`);
  }
  for (const [type, data] of Object.entries(samples.images)) {
    try {
      const bitmap = await createImageBitmap(new Blob([bytes(data)], { type: `image/${type}` }));
      out.decoded[type] = `${bitmap.width}x${bitmap.height}`;
    } catch (e) { out.decoded[type] = `no (${e.name})`; }
  }
  // One real HEVC frame, the kind of data inside a HEIC photo
  for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
    out.hevc[hardwareAcceleration] = await new Promise((resolve) => {
      const config = { codec: 'hvc1.1.6.L93.B0', hardwareAcceleration };
      let result = 'no frame';
      const decoder = new VideoDecoder({
        output: (f) => { result = `decoded ${f.displayWidth}x${f.displayHeight}`; f.close(); },
        error: (e) => resolve(`no (${e.message})`),
      });
      try {
        decoder.configure(config);
        decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: bytes(samples.hevc) }));
        decoder.flush().then(() => resolve(result), (e) => resolve(`no (${e.message})`));
      } catch (e) { resolve(`no (${e.message})`); }
    });
  }
  return out;
}

app.whenReady().then(async () => {
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true }));
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  await win.loadFile(path.join(__dirname, 'probe.html'));
  const samples = { images: { avif: sample('tiny.avif'), jxl: sample('tiny.jxl') }, hevc: sample('frame.hevc') };
  const result = await win.webContents.executeJavaScript(`(${inPage})(${JSON.stringify(samples)})`);
  console.log(JSON.stringify({ system: `${process.platform} ${process.arch}`, electron: process.versions.electron, chromium: process.versions.chrome, ...result }, null, 2));
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
