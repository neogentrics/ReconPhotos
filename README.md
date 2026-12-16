# Recon Photos

One safe picture viewer for Windows, macOS and Linux, for every common and new photo type. Works offline, no telemetry; it checks for new versions only if you say it may.

**Status: alpha.** Downloads for Windows, Linux and macOS are on the [releases page](https://github.com/neogentrics/ReconPhotos/releases). Tested automatically on all three; the Linux and macOS builds have not been used by a person yet.

To run it: `npm ci`, then `npm start`. Tests: `npm test`, and `npm run test:app` (needs a display). The Windows files: `npm run dist:win`.

## Screenshots

Taken on Linux, with pictures drawn for this page.

| | |
|---|---|
| ![A picture open in the Night theme](docs/screenshots/viewer-dark.png) | ![A picture open in the Paper theme](docs/screenshots/viewer-light.png) |
| ![The message for a kind it cannot open yet](docs/screenshots/cannot-open.png) | ![The Crystal look in the Blue theme, with orange buttons](docs/screenshots/crystal-blue.png) |

- [Roadmap](ROADMAP.md): every version and feature
- [Design note](docs/design-note.md): how it works, formats, licences, safety
- [Open decisions](docs/decisions.md)

Proprietary software: the source is public to read, not to reuse. See [LICENSE](LICENSE), [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md) and [SUPPORT](SUPPORT.md).
