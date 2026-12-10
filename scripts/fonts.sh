#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -s Web/assets/Sentient-Variable.woff2 || ! -s Web/assets/Sentient-VariableItalic.woff2 ]]; then
  archive="$(mktemp)"
  trap 'rm -f "$archive"' EXIT
  curl --fail --silent --show-error --location 'https://api.fontshare.com/v2/fonts/download/sentient' --output "$archive"
  unzip -jo "$archive" '*/WEB/fonts/Sentient-Variable.woff2' '*/WEB/fonts/Sentient-VariableItalic.woff2' -d Web/assets
fi
