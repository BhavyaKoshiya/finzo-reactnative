#!/bin/bash
# Draws both sets of store pictures into ../play/main and ../play/india: ./build.sh  (needs Google Chrome, Node and ImageMagick)
set -e
cd "$(dirname "$0")"
here=$PWD
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
cp -R . "$work"
cd "$work"
npm init -y >/dev/null
npm i three@0.188.0 esbuild@0.28.2 puppeteer-core@26.3.0 >/dev/null 2>&1
for f in phone money; do npx esbuild $f.src.mjs --bundle --outfile=$f.js --log-level=error; done
node renders.mjs
node build.mjs
node feature.mjs
for set in main india; do
  mkdir -p "$here/../play/$set"
  for f in final/$set/*.png; do
    size=1080x1920; [ "$(basename "$f")" = feature-graphic.png ] && size=1024x500
    magick "$f" -filter Lanczos -resize $size -background white -alpha remove -alpha off "PNG24:$here/../play/$set/$(basename "$f")"
  done
done
