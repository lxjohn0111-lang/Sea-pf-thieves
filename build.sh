#!/usr/bin/env bash
# Packages the game for upload to CrazyGames (HTML5 zip with index.html at the root).
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
cp -r index.html css lib src dist/
rm -f plunder-tides.zip
(cd dist && zip -qr ../plunder-tides.zip .)
echo "Created plunder-tides.zip ($(du -h plunder-tides.zip | cut -f1))"
