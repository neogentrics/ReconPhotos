'use strict';
// build/icon.svg → build/icon.png (1024 × 1024), which the installer is made from. Run again after the icon changes:
//   npx electron scripts/make-icon.cjs          (on Linux without a screen: xvfb-run -a npx electron --no-sandbox …)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const build = path.join(__dirname, '..', 'build');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  const svg = fs.readFileSync(path.join(build, 'icon.svg')).toString('base64');
  const png = await win.webContents.executeJavaScript(`new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
      canvas.getContext('2d').drawImage(image, 0, 0, 1024, 1024);
      done(canvas.toDataURL('image/png').split(',')[1]);
    };
    image.onerror = () => fail(new Error('the SVG could not be drawn'));
    image.src = 'data:image/svg+xml;base64,${svg}';
  })`);
  fs.writeFileSync(path.join(build, 'icon.png'), Buffer.from(png, 'base64'));
  app.quit();
});
