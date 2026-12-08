# Third-party notices

Recon Photos is proprietary (see [LICENSE](LICENSE)). It includes open-source components, each under its own licence. This list is kept in step with every library that ships, with the licence read from the package itself. **Nothing here is GPL or AGPL.** No HEVC decoder is included.

## In the app (7 December 2026)

| Component | Licence | Used for |
|---|---|---|
| Electron 45 | MIT (read from the package's `LICENSE`) | The window |
| Chromium and what it carries, inside Electron | Chromium's own notices, which come with Electron as `LICENSES.chromium.html` and must ship with the app. Includes FFmpeg under the LGPL | Decoding the pictures |
| recon-theme v0.4.0 (Recon Towers' own) | Recon Towers' own, proprietary | The shared looks, copied under `src/renderer/shared/theme/` and locked by `theme.lock` |

## Used to test, not shipped in the app

| Component | Licence | Used for |
|---|---|---|
| playwright-core 1.65.2 | Apache-2.0 (read from the package) | Driving the app in the app tests |

The pictures under `test/pictures/` were made for these tests and are ours.
