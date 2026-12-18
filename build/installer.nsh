; Added to electron-builder's installer script (package.json, build.nsis.include).
;
; The first page. The app was called Recon Photos in the 0.1.0 alpha builds. RT Photos has its own install folder and its own
; app id, so it installs next to an old copy instead of replacing it; the old copy has to be uninstalled by hand. Said here,
; where a person sees it before anything is installed, and in the release notes.
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Welcome to RT Photos"
  !define MUI_WELCOMEPAGE_TEXT "RT Photos was called Recon Photos in the first alpha builds.$\r$\n$\r$\nIf Recon Photos is installed on this computer, uninstall it first (Windows Settings, Apps). RT Photos installs in a new folder and does not replace it.$\r$\n$\r$\nClick Next to continue."
  !insertmacro MUI_PAGE_WELCOME
!macroend
