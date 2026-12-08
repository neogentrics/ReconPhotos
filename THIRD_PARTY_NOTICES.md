# Third-party notices

Recon Photos is proprietary (see [LICENSE](LICENSE)). It includes open-source components, each under its own licence. This list is kept in step with every library that ships, with the licence read from the package itself. **Nothing here is GPL or AGPL.** No HEVC decoder is included.

## In the app (7 December 2026)

| Component | Licence | Used for |
|---|---|---|
| Electron 45 | MIT (read from the package's `LICENSE`) | The window |
| Chromium and what it carries, inside Electron | Chromium's own notices, which come with Electron as `LICENSES.chromium.html` and must ship with the app. Includes FFmpeg under the LGPL | Decoding the pictures |
| recon-theme v0.4.0 (Recon Towers' own) | Recon Towers' own, proprietary | The shared looks, copied under `src/renderer/shared/theme/` and locked by `theme.lock` |

## In the Windows installer and portable file

| Component | Licence | Used for |
|---|---|---|
| NSIS | zlib/libpng; its LZMA module is CPL 1.0 with a linking exception. **Check**: as recorded for Recon Calculator; the files this build downloaded showed no NSIS licence | The installer and the portable file's wrapper |
| NSIS plug-ins that electron-builder adds (nsis7z, StdUtils, UAC, WinShell, nsProcess, SpiderBanner) | **Check**: no licence files in the download. As we understand it, nsis7z and StdUtils are LGPL and the others zlib-style; none GPL or AGPL | Unpacking and installing |
| `elevate.exe`, added by electron-builder | **Check**: no licence file in the download | Not used: the installer is per person and never asks for administrator rights |

## Used to test and build, not shipped in the app

| Component | Licence | Used for |
|---|---|---|
| playwright-core 1.65.2 | Apache-2.0 (read from the package) | Driving the app in the app tests |
| electron-builder 26.18.0 | MIT (read from the package) | Making the installer and the portable file |
| 7-Zip, downloaded by electron-builder | LGPL (read from its `COPYING` in the build) | Packing, on the build machine |

The pictures under `test/pictures/` were made for these tests and are ours.
