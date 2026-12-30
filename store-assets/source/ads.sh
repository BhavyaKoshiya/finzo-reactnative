#!/bin/bash
# Draws the Google Ads images into ../google-ads/main and ../google-ads/india: ./ads.sh  (needs Google Chrome, Node and ImageMagick)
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
node ads.mjs
for set in main india; do
  mkdir -p "$here/../google-ads/$set"
  for f in final/ads-$set/*.png; do
    magick "$f" -filter Lanczos -resize 50% -background white -alpha remove -alpha off "PNG24:$here/../google-ads/$set/$(basename "$f")"
  done
done
