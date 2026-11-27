#!/usr/bin/env bash
# Builds a copy of the game for publishing as a claude.ai artifact:
# the page body only (the host adds the document skeleton) and no third-party SDK script.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-dist-artifact}"
rm -rf "$OUT" && mkdir -p "$OUT"
cp -r css lib src "$OUT/"
mv "$OUT/lib/THREE_LICENSE" "$OUT/lib/THREE_LICENSE.txt"
python3 - "$OUT" <<'PY'
import re, sys
out = sys.argv[1]
s = open('index.html').read()
s = re.sub(r'<script src="https://sdk\.crazygames\.com[^"]*"></script>\n?', '', s)
s = re.sub(r'<!doctype html>\s*', '', s, flags=re.I)
s = re.sub(r'</?html[^>]*>\s*', '', s)
s = re.sub(r'</?head>\s*', '', s)
s = re.sub(r'<body>\s*|</body>\s*', '', s)
s = re.sub(r'<meta charset="utf-8">\s*', '', s)
open(out + '/index.html', 'w').write(s)
PY
echo "artifact build in $OUT ($(find "$OUT" -type f | wc -l) files)"
