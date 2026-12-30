#!/bin/sh
# Rearma docs/roma-3d.js. Los datos (docs/roma-3d.json) salen de get.py + merge.py + ruta.py + ruta2.py + prep.py.
cd "$(dirname "$0")" && npm install --silent && npx esbuild main.js --bundle --minify --format=esm --target=es2022 --outfile=../../docs/roma-3d.js
