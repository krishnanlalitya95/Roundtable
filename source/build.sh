#!/bin/sh
set -e
# Rebuild app.js from source:  npm i react@18 react-dom@18 esbuild && sh source/build.sh
# The build number shown at the bottom of the side list: the UTC date and time of this build.
b=$(date -u +%y.%m%d.%H%M)
npx esbuild source/main.tsx --bundle --minify --format=iife --target=es2020 --jsx=automatic \
  --define:process.env.NODE_ENV='"production"' --define:__RT_BUILD__="\"$b\"" --outfile=app.js
# Stamp index.html with the build's hash so browsers load the new app.js instead of a cached one.
v=$(shasum app.js 2>/dev/null || sha1sum app.js); v=$(echo "$v" | cut -c1-10)
sed -i.bak -E "s#src=\"app\.js(\?v=[a-z0-9]+)?\"#src=\"app.js?v=$v\"#" index.html && rm -f index.html.bak
