#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node kitchen/rooms/assets.mjs
"${ESBUILD:-../../Studio/node_modules/.bin/esbuild}" kitchen/src/main.js --loader:.glsl=text --bundle --minify --format=esm --target=es2022 --alias:three=./factory/src/vendor/three.core.js --outfile=public/kitchen/mirage.js
