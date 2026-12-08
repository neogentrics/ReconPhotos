# Step zero results

Run with `npm run step-zero`.

## Linux x64, 7 December 2026 (Electron 45.6.1, Chromium 156)

A virtual machine with no GPU, on a virtual display.

**The sandbox was not exercised.** Electron's sandbox helper is not set up on that machine and the probe would not start with the sandbox on, so it was run by hand with `--no-sandbox`. The app tests ran the same way (`RPHOTOS_TEST_NO_SANDBOX=1`). The roadmap item "Prove the sandbox" stays unproven on Linux. No app code, script or build turns the sandbox off.

| Test | Result |
|---|---|
| JPEG XL, real decode of a sample | Works, built into the engine |
| AVIF, real decode of a sample | Works |
| Engine says it decodes | JPEG, PNG, GIF, WebP, AVIF, JPEG XL, BMP |
| Engine says it does not | TIFF, HEIC, HEIF, QOI (and ICO through this check; ICO and CUR do open as pictures, see the app tests) |
| One HEVC frame, the data inside HEIC | Not decoded ("Unsupported configuration") |

With no GPU, this says nothing about a Linux desktop that has hardware HEVC decoding.

With the sandbox off, the app tests showed: a picture built to loop forever is stopped by the memory limit, and in a second run by the time limit, and the next picture then opens; a picture full of web links sends nothing.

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

Still to do: a real HEIC photo, macOS, a Linux desktop with a GPU, the WebAssembly decoders, the tests with the sandbox on, and a fuller test picture collection.
