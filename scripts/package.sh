#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
swift build -c release
binary="$(swift build -c release --show-bin-path)/Ernest"
app=dist/Ernest.app
staging=dist/dmg
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$binary" "$app/Contents/MacOS/Ernest"
cp web-dist/index.html CHANGELOG.md Web/assets/FFL.txt node_modules/runeicons-react/LICENSE scripts/AppIcon.icns "$app/Contents/Resources/"
cp node_modules/katex/LICENSE "$app/Contents/Resources/KaTeX-LICENSE"
cp scripts/Info.plist "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion ${ERNEST_BUILD_NUMBER:-1}" "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --keepParent "$app" dist/Ernest-update.zip
checksum="$(shasum -a 256 dist/Ernest-update.zip)"
size="$(stat -f %z dist/Ernest-update.zip)"
printf '{"build":%s,"sha256":"%s","size":%s}\n' "${ERNEST_BUILD_NUMBER:-1}" "${checksum%% *}" "$size" > dist/Ernest-update.json
mkdir -p "$staging"
ditto "$app" "$staging/Ernest.app"
ln -sfn /Applications "$staging/Applications"
hdiutil create -ov -volname Ernest -srcfolder "$staging" -format UDZO dist/Ernest.dmg
