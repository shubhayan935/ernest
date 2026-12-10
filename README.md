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

After installing the first updater-enabled release from GitHub, use **Ernest → Check for Updates…** or wait for Ernest to check automatically at launch and once an hour. Ernest can use an existing GitHub CLI login. Otherwise, connect a fine-grained GitHub personal access token for `shubhayan935/ernest` with **Contents: Read-only**; it’s stored in your Mac’s Keychain. Click **Restart** when the update is ready, or **Later** to keep it in the tab bar. Use **Ernest → Go Back** if you need to restore the previous build.

Writing works without an account. Supabase sync, conflict merges between Macs, and push notifications for releases are not connected yet. Release notes are tracked in [CHANGELOG.md](CHANGELOG.md). Prefix a shipped note’s original text with `Feedback:` to highlight it in updates and mark matching local notes as shipped.

Ernest includes [Sentient](https://www.fontshare.com/fonts/sentient) by Indian Type Foundry under the [Fontshare license](Web/assets/FFL.txt), and [Rune Icons](https://runeicons.com/) under Apache 2.0.
