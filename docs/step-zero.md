# Step zero results

Run with `npx electron scripts/step-zero/probe.cjs`.

## Windows x64, 7 December 2026 (Electron 45.5.0, Chromium 156)

| Test | Result |
|---|---|
| JPEG XL, real decode of a sample | Works, built into the engine |
| AVIF, real decode of a sample | Works |
| Engine says it decodes | JPEG, PNG, GIF, WebP, AVIF, JPEG XL, BMP |
| Engine says it does not | TIFF, HEIC, HEIF, QOI (and ICO through this particular check; ICO is still to be tested as a picture) |
| One HEVC frame, the data inside HEIC | Decoded by this PC's hardware |
| The same, software only | Not available |

What it means: JPEG XL needs no add-on on Windows. HEIC looks workable without shipping a decoder, on computers whose hardware or system can decode HEVC. This is one PC and one bare frame, **not yet a real HEIC file**.

Still to do: a real HEIC photo, macOS, Linux, the WebAssembly decoders, the sandbox crash test and the test picture collection.
