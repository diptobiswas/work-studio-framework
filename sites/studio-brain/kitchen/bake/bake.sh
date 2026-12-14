#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
"${ESBUILD:-../../Studio/node_modules/.bin/esbuild}" kitchen/bake/export.mjs --bundle --platform=node --format=esm --alias:three=./factory/src/vendor/three.core.js --outfile="$work/export.mjs"
case "${1:-}" in
  contact) dims=1120x640; output=contact; flags=-DCONTACT ;;
  lounge) dims=768x1792; output=lounge; flags=-DLOUNGE ;;
  annex|"") dims=256x1536; output=annex; flags=-DANNEX ;;
  *) echo "Usage: sh kitchen/bake/bake.sh [annex|lounge|contact]" >&2; exit 1 ;;
esac
node "$work/export.mjs" "$work" "$output"
"${CXX:-c++}" -O3 $flags -std=c++17 -pthread kitchen/bake/light.cpp -o "$work/light"
"$work/light" "$work"
if [ "$output" = contact ]; then
  magick -size "$dims" -depth 8 gray:"$work/transport.rgb" -quality 95 public/kitchen/contact.webp
elif [ "$output" = lounge ]; then
  # Keep independent lighting channels lossless, with no YUV chroma subsampling.
  magick -size "$dims" -depth 8 rgb:"$work/transport.rgb" -define webp:lossless=true public/kitchen/lounge.webp
else
  magick -size "$dims" -depth 8 rgb:"$work/transport.rgb" -blur 0x0.94 -quality 96 "public/kitchen/$output.webp"
fi
echo "Bake intermediates in $work"
