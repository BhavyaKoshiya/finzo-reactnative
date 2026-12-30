set -e
npx esbuild icon.src.mjs --bundle --outfile=icon.js --log-level=error; node icons.mjs "$@"; mkdir -p full
magick -size 1024x1024 radial-gradient:'#2E7BFF'-'#0049E8' bg.png
rm -f full/*
for f in fg/*.png; do n=$(basename $f .png); magick $f -filter Lanczos -resize 1024x1024 t.png; magick bg.png \( t.png -background '#001E7A' -shadow 45x22+0+26 \) t.png -background none -layers flatten -alpha off PNG24:full/$n.png; done
magick full/*.png -resize 420x420 +append sheet.png
