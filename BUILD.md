# Building Zudo installers

Zudo uses [electron-builder](https://www.electron.build/). Config lives in the `build`
section of `package.json`. Icons are in `build/` (`icon.ico`, `icon.icns`, `icon.png`).

## Prerequisites

- **Node.js 18+** and npm
- `npm install` once in the project root

```bash
npm install
```

## macOS `.dmg`

**Build on a Mac** (macOS DMGs can only be produced on macOS).

```bash
npm run dist:mac
```

Output: `dist/Zudo-0.1.0-arm64.dmg` and `dist/Zudo-0.1.0-x64.dmg`.

### Signing & notarization (optional)
The config ships **unsigned** (`identity: null`). An unsigned app still runs — on first
launch, right-click the app → **Open**, or allow it under **System Settings → Privacy &
Security**. To sign/notarize later (recommended for distribution), you need an Apple
Developer account ($99/yr), then set:

```bash
export CSC_LINK=/path/to/cert.p12
export CSC_KEY_PASSWORD=yourpassword
export APPLE_ID=you@example.com
export APPLE_APP_SPECIFIC_PASSWORD=xxxx-xxxx-xxxx-xxxx
export APPLE_TEAM_ID=XXXXXXXXXX
```
and set `"identity"` to your Developer ID in `package.json` before running `npm run dist:mac`.

## Windows `.exe`

**Build on Windows** (simplest):

```bash
npm run dist:win
```

Output: `dist/Zudo-Setup-0.1.0.exe` (NSIS installer; lets the user choose the install folder,
creates desktop + Start-menu shortcuts).

> You *can* cross-build a Windows installer from macOS/Linux with Wine installed, but building
> on the native OS is the reliable path. The build is **unsigned**; Windows SmartScreen may warn
> on first run ("More info → Run anyway"). To remove the warning, sign with a code-signing
> certificate via `CSC_LINK` / `CSC_KEY_PASSWORD` or an EV token.

## Linux (bonus)

```bash
npm run dist:linux        # produces dist/Zudo-0.1.0.AppImage
```

## All targets for the current OS

```bash
npm run dist
```

## Unpacked build (fast test, no installer)

```bash
npm run pack              # dist/<platform>-unpacked/
```

## Auto-update & releases

Zudo uses [`electron-updater`](https://www.electron.build/auto-update) wired to **GitHub
Releases** on `foxterella/zudo`. Installed copies check that repo's Releases on launch (and
every 6 hours) and update themselves.

### Cutting a release (sends the update to everyone)

```bash
npm version patch        # 0.1.1 -> 0.1.2, commits + creates tag v0.1.2
git push && git push --tags
```

Pushing the tag triggers `.github/workflows/release.yml`, which builds the installers on
macOS + Windows runners and publishes them (plus the `latest.yml` / `latest-mac.yml` update
feeds) to a GitHub Release. Every installed Zudo then offers the update automatically.

You can also publish from your own machine instead of CI:

```bash
export GH_TOKEN=<a GitHub token with repo scope>
npm run release          # build + upload to a Release for the current OS
```

### Important platform notes

- **Repo visibility:** for instances to auto-update **without embedding a token**, the repo
  (or at least its Releases) should be **public**. A private repo would require each client to
  carry a token, which isn't practical for distributing "anywhere".
- **Windows:** auto-update works out of the box, even unsigned (SmartScreen may warn on the
  very first manual install).
- **macOS:** Apple's updater (Squirrel.Mac) **only applies updates to a signed + notarized
  app**. Unsigned macOS builds can't auto-update — those users re-download the `.dmg` manually.
  To enable macOS auto-update, add an Apple Developer ID: set `CSC_LINK`, `CSC_KEY_PASSWORD`,
  `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` as GitHub Actions secrets, set a
  real `identity` in `package.json`, and remove `CSC_IDENTITY_AUTO_DISCOVERY=false` from the
  workflow.
- **Baseline:** auto-update only works for copies installed from a build that already contains
  `electron-updater` (v0.1.1+). Install v0.1.1 once; after that, updates are automatic
  (on Windows; and on macOS once signed).

## Notes

- The `@anthropic-ai/sdk` runtime dependency is bundled automatically by electron-builder.
- The external security tools (nmap, nikto, …) are **not** bundled — Zudo detects and runs
  the copies the user installs. This keeps the installer small and avoids redistributing
  third-party, separately-licensed binaries.
- Version lives in `package.json` → `version`. Bump it before each release.
