# Ernest

A quiet, offline-first writing app for the Mac. Write in a clean Markdown editor; your pages stay yours as plain files in `~/ernest`.

## Install

1. Download `Ernest.dmg` from [GitHub Releases](https://github.com/shubhayan935/ernest/releases) while signed into your GitHub account.
2. Open it and drag Ernest into Applications.
3. Open Ernest from Applications. On macOS 15 or later, if macOS blocks the first launch, dismiss the alert and choose **System Settings → Privacy & Security → Open Anyway**, then confirm. Control-clicking and choosing **Open** no longer overrides this alert. Ernest is ad-hoc signed, not Apple-notarized.

## Build locally

On macOS, use Xcode 26 or newer and Node.js 22. Run `npm ci`, then `./scripts/package.sh`. Open `dist/Ernest.app`; `dist/Ernest.dmg` is the installer. Run `swift test` and `npm test` for the local suites. Set `ERNEST_LIBRARY` to point a development instance at a separate library.

To regenerate the app icon, run `swift scripts/draw-app-icon.swift dist/AppIcon.iconset` and then `iconutil -c icns dist/AppIcon.iconset -o scripts/AppIcon.icns`.

Use **⌘K** for pages and commands, **/** for blocks, and **⌘\\** for the sidebar. Comments, color marks, history, and canvases live beside the Markdown in hidden JSON files. Feedback notes are plain files in `~/ernest/feedback`.

The first build works without an account. Supabase sync, conflict merges between Macs, and push-driven installation are not connected yet. Until then, install updates manually from GitHub Releases. Release notes are tracked in [CHANGELOG.md](CHANGELOG.md).

Ernest includes [Sentient](https://www.fontshare.com/fonts/sentient) by Indian Type Foundry under the [Fontshare license](Web/assets/FFL.txt), and [Rune Icons](https://runeicons.com/) under Apache 2.0.
