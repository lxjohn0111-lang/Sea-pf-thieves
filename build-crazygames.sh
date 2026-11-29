#!/usr/bin/env bash
# Builds the CrazyGames upload: ONE self-contained index.html (all JS, CSS, the character
# worker and the title font inlined) zipped on its own. Only the CrazyGames SDK script stays
# external, as CrazyGames requires it to be loaded from their CDN.
# Needs Node (esbuild is fetched with npx) and python3; zip is optional.
set -euo pipefail
cd "$(dirname "$0")"
OUT=crazygames-upload
TMP=dist-cg
mkdir -p "$OUT" "$TMP"
ESB="npx --yes esbuild@0.24.2"
$ESB src/main.js --bundle --format=esm --minify --target=es2022 --legal-comments=none --log-level=warning --outfile="$TMP/game.js"
$ESB src/char/worker.js --bundle --format=iife --minify --target=es2022 --legal-comments=none --log-level=warning --outfile="$TMP/worker.js"
python3 - "$OUT" "$TMP" <<'PY'
import base64, re, sys, urllib.request
out, tmp = sys.argv[1], sys.argv[2]
html = open('index.html', encoding='utf-8').read()
css = open('css/style.css', encoding='utf-8').read()
game = open(f'{tmp}/game.js', encoding='utf-8').read()
worker = open(f'{tmp}/worker.js', encoding='utf-8').read()
esc = lambda js: js.replace('</script', '<\\/script').replace('<!--', '<\\!--')

# title font: inline it when it can be fetched, otherwise keep the Google Fonts link (falls back to Georgia)
font_css = ''
try:
    req = urllib.request.Request('https://fonts.googleapis.com/css2?family=Pirata+One&display=swap',
                                 headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'})
    gcss = urllib.request.urlopen(req, timeout=15).read().decode()
    def inline(m):
        data = urllib.request.urlopen(m.group(1), timeout=15).read()
        return "url(data:font/woff2;base64," + base64.b64encode(data).decode() + ") format('woff2')"
    font_css = re.sub(r"url\((https://[^)]+)\) format\('woff2'\)", inline, gcss)
    if 'https://' in font_css: raise RuntimeError('font url left')
    html = re.sub(r'<link rel="preconnect"[^>]*>\s*', '', html)
    html = re.sub(r'<link href="https://fonts\.googleapis\.com[^>]*>\s*', '', html)
    print('font inlined')
except Exception as e:
    font_css = ''
    print('font not inlined (kept Google Fonts link):', e)

html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + font_css + css + '\n</style>')
assert '<script type="module" src="src/main.js"></script>' in html
html = html.replace('<script type="module" src="src/main.js"></script>',
    '<script type="text/plain" id="charworker">' + esc(worker) + '</script>\n<script type="module">' + esc(game) + '</script>')
assert 'src="src/' not in html and 'href="css/' not in html
open(f'{out}/index.html', 'w', encoding='utf-8').write(html)
print(f'{out}/index.html: {len(html.encode()) / 1e6:.2f} MB')
PY
ZIP="$OUT/plunder-tides-crazygames.zip"
if [ -f "$ZIP" ]; then mv -f "$ZIP" "$TMP/old.zip"; fi
if command -v zip >/dev/null; then (cd "$OUT" && zip -q -9 -X "plunder-tides-crazygames.zip" index.html)
else python3 -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED,compresslevel=9); z.write(sys.argv[2],'index.html'); z.close()" "$ZIP" "$OUT/index.html"; fi
echo "upload zip: $ZIP ($(du -h "$ZIP" | cut -f1)) contains:"; python3 -c "import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).namelist())" "$ZIP"
