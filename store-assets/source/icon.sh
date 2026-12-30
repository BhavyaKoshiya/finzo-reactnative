#!/bin/bash
# Draws the app icon, the splash logo and both Google Play icons, and puts them into the project: ./icon.sh  (needs Google Chrome, Node and ImageMagick)
set -e
cd "$(dirname "$0")"
root=$(cd ../.. && pwd)
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
cp -R appicon.mjs shoot.mjs fonts "$work"
cd "$work"
mkdir out
npm init -y >/dev/null
npm i puppeteer-core@26.3.0 >/dev/null 2>&1
node appicon.mjs
res=$root/android/app/src/main/res
fit() { magick "out/$1.png" -filter Lanczos -resize "$2x$2" -depth 8 "${@:4}" "$3"; }
# Android launcher icons. The splash logo sits on a 288 dp canvas.
magick -size 1024x1024 xc:none -fill white -draw 'roundrectangle 40,40 983,983 200,200' out/square.png
magick -size 1024x1024 xc:none -fill white -draw 'circle 511.5,511.5 511.5,32' out/circle.png
for shape in square circle; do magick out/icon.png "out/$shape.png" -alpha set -compose DstIn -composite "out/icon-$shape.png"; done
magick out/mark.png -background none -gravity center -extent 1232x1232 out/splash.png
while read -r d one; do
  px() { echo $(($1 * one / 4)); }
  fit background "$(px 108)" "$res/mipmap-$d/ic_launcher_background.webp" -alpha off -quality 96
  fit foreground "$(px 108)" "$res/mipmap-$d/ic_launcher_foreground.webp" -quality 96
  fit icon-square "$(px 48)" "$res/mipmap-$d/ic_launcher.webp" -quality 96
  fit icon-circle "$(px 48)" "$res/mipmap-$d/ic_launcher_round.webp" -quality 96
  fit splash "$(px 288)" "$res/drawable-$d/bootsplash_logo.png"
done <<< $'mdpi 4\nhdpi 6\nxhdpi 8\nxxhdpi 12\nxxxhdpi 16'
# iOS app icon, splash logo and the copies in assets/
ios=$root/ios/LoanPilot/Images.xcassets
fit icon 1024 "PNG24:$ios/AppIcon.appiconset/icon-watchos-1024x1024.png" -alpha off
fit icon 1024 "PNG24:$root/assets/app_logo.png" -alpha off
fit mark 432 "$root/assets/transparent_logo.png"
magick out/mark.png -background none -gravity center -extent 616x616 out/logo.png
while read -r px name; do fit logo "$px" "$root/assets/bootsplash/logo$name.png"; done <<< $'140 \n210 @1,5x\n280 @2x\n420 @3x\n560 @4x'
for n in "" @2x @3x; do cp "$root/assets/bootsplash/logo$n.png" "$ios/BootSplashLogo-acc7d1.imageset/logo-acc7d1$n.png"; done
# Google Play
for set in main india; do fit "play-$set" 512 "PNG32:$root/store-assets/play/$set/icon.png"; done
