# Recon Photos design note

Written 7 December 2026. The v0.2 viewer is being built. Questions for the owner are in [decisions.md](decisions.md); versions are in [ROADMAP.md](../ROADMAP.md).

## What it is

A picture viewer that opens every common and new photo type on Windows, macOS and Linux, so nobody has to install a string of codecs and converters of unknown origin. It stands alone: it needs no other Recon app.

Promises: works offline, no telemetry, no account, never changes your original file, never runs anything found inside a file.

## Built with (recommended)

Electron and plain JavaScript, like the suite apps, with looks from recon-theme and shared code from recon-core (the standard update card in recon-core `docs/update-notice.md`).

Why it fits a photo viewer in particular: Electron carries Chromium, whose picture decoders are among the most heavily attacked and tested there are, and which runs them inside a sandbox. We get JPEG, PNG, GIF, WebP, AVIF, BMP, ICO and SVG without writing or shipping any decoder of our own.

The cost: a large download, more memory than a small native viewer, and a duty to ship a new version whenever Electron fixes a security hole.

## How a picture gets opened

1. The main process reads the bytes. It does not interpret them.
2. The format is told from the first bytes, not the file name.
3. Formats Chromium knows are shown by Chromium in a sandboxed window with no Node access and a content policy that blocks all network requests.
4. Every other format goes to an add-on decoder compiled to **WebAssembly**, running in a separate worker, one picture at a time. A memory bug there stays inside the decoder's own block of memory. The worker is thrown away on a crash, a time-out or too much memory.
5. Limits apply before decoding: pixel count, file size, frame count, and unpacked size for compressed files (SVGZ, PSD, TIFF).
6. We ship no native (C or C++) add-on of our own.

Picture decoding is an attack surface. libwebp had a hole used in real attacks in 2023, and libheif had several memory-safety holes reported in 2026. So: build each decoder with only the parts we need, prefer Rust decoders, pin versions, watch their security notices, and run hostile test files before every release. The sandbox and WebAssembly reduce the harm a bug can do. They do not make bugs impossible, and the app will not be advertised as unhackable.

SVG is shown only as a picture (`<img>`), so its scripts and outside links never run. Metadata is treated as untrusted text and never as HTML.

## Formats, licences and patents

| Format | Decoder (recommended) | Licence | Patent or other limit |
|---|---|---|---|
| JPEG, PNG, GIF, WebP, BMP, ICO | Chromium | Comes with Electron | None known to block shipping |
| AVIF | Chromium | Comes with Electron | AV1 is offered royalty-free by its makers; some outside patent holders dispute that |
| SVG | Chromium, picture mode | Comes with Electron | None known |
| JPEG XL | Chromium if Electron has it, else jxl-rs or jxl-oxide | Permissive | Offered royalty-free |
| HEIC/HEIF | Our reader of the container, the computer's own decoder for the picture | Ours | **HEVC is patented**, see below |
| TIFF, QOI, TGA, PNM, EXR, HDR, DDS | Rust decoders | MIT / Apache | None known; each checked when added |
| PSD/PSB | ag-psd or a Rust reader | MIT | Adobe's format; we show the saved flattened picture, which some files lack |
| KRA, ORA | Our reader of the preview inside the ZIP | Ours | None known |
| Camera RAW, preview | Our reader of the embedded JPEG | Ours | The preview can be smaller than the real photo |
| Camera RAW, full | LibRaw | LGPL-2.1 or CDDL-1.0, our choice | Brand-new cameras and some compressed modes may not open; colours differ from the maker's software |
| Ultra HDR, motion photos | Chromium plus our reader | Ours | HDR needs an HDR screen; the clip in a motion photo may be HEVC, with the same limit as HEIC |

Every licence above is checked again, for the exact version used, when the decoder is added. GPL and AGPL decoders are not used, because they can't go inside a proprietary app. LGPL parts ship as separate replaceable files with their licence and source.

## HEIC, said plainly

HEIC pictures are compressed with HEVC, which is covered by patents licensed through patent pools. An open-source licence on a decoder gives no patent permission. I found no exemption for free apps. This is not legal advice.

Recommended: ship **no HEVC decoder**. The app reads the file's structure and asks the computer's own decoder (through Chromium's WebCodecs) to decode the picture; the system or chip maker is the one that supplies HEVC.

**What was used instead of libheif (December 2026).** libheif was the planned reader. It is built to decode the picture itself, through decoder plugins it calls and waits for; WebCodecs answers later, so the two don't fit without extra machinery. The ready-made WebAssembly package (`libheif-js`) brings libheif's own HEVC decoder, which we don't ship, and leaving it out would mean building libheif ourselves. So the app has its own small reader (`src/renderer/heif.js`), in plain JavaScript, which finds the tiles, their setup records, the turning, mirroring and cropping, and the colour profile, and decodes nothing. It reads the main picture only (not thumbnails, depth or HDR gain maps), whether one HEVC image or a grid of tiles.

- The reader and the putting together run in the sandboxed viewing window. The decoding itself runs where Chromium puts it (its media/GPU process and the system's driver), not in that window.
- The pixel limit is checked before anything is decoded, and the time limit covers the whole opening. The memory limit watches the viewing window only, not the decoding process.
- Colour: a Display P3 profile (what iPhones save) is labelled as such; any other profile is handed to the engine to apply.

What that costs you:

- It depends on the computer. On Windows and Linux, Chromium decodes HEVC with the graphics chip only; macOS has its own decoder ([a Chromium HEVC guide](https://github.com/StaZhu/enable-chromium-hevc-hardware-decoding), not Chromium's own documentation). Where there is none the app says so.
- It is **not yet tested** in Electron. Step zero tests it. If it fails, the next choice is the system's own picture service (built into macOS; on Windows it needs Microsoft's HEIF and HEVC extensions).
- It lowers the patent risk. Whether it removes it is a question for a lawyer.

The owner chose this on 7 December 2026 and would accept adding a decoder where a computer has none. The app first points to the system's own (on Windows a newer graphics driver; Microsoft's Store extension is not known to help, since Chromium does not need or use it for this). A decoder shipped or offered by us waits for a legal check.

This is the one place where "any picture on any system with nothing else installed" may not be met.

## Privacy and the network

The viewing window has no network access. The only thing that goes online is the update check in the main process, which asks GitHub whether there is a newer version and sends no information about you or your pictures. GitHub still sees your internet address, as with any download. Location data in a photo is shown as numbers, with no online map.

## Updates

Security fixes in Electron and the decoders matter more here than in most apps, so releases follow them closely. The card, the Later button and the rest follow recon-core's standard. Mac builds and Linux `.deb` can't replace themselves and offer the download page.

## Testing

Every format has sample files that must open and broken files that must fail cleanly. Hostile-file testing runs in CI. Colour and rotation are checked against reference images. Builds run in CI on three systems; macOS and Linux are called untested until a person has used them.

## Not verified yet

- JPEG XL on macOS and Linux (it works on Windows, see [step zero](step-zero.md)).
- A real HEIC file, and any HEVC decoding on macOS and Linux (one HEVC frame decodes on Windows).
- Size and speed of the WebAssembly decoders, large RAW files above all.
- How well HDR displays through Electron on each system.
- The motion photo specification (not read yet).
- Exact licences of the decoder versions we would pick.

## Sources

- [libheif](https://github.com/strukturag/libheif)
- [libheif heap overflow report, Wordfence](https://www.wordfence.com/blog/2026/09/wordfence-argus-discovers-critical-vulnerability-in-libheif-the-library-that-opens-iphone-photos-on-your-server/)
- [CVE-2026-32740](https://nvd.nist.gov/vuln/detail/CVE-2026-32740)
- [LibRaw](https://github.com/LibRaw/LibRaw)
- [Electron 45](https://www.electronjs.org/blog/electron-45-0)
- [Chrome and JPEG XL, BetaNews](https://betanews.com/article/google-chrome-now-supports-jpeg-xl-images-and-animations-for-improved-efficiency/)
- [Ultra HDR format](https://developer.android.com/media/platform/hdr-image-format)
