#!/bin/sh
# Rebuild app.js from source:  npm i react@18 react-dom@18 esbuild && sh source/build.sh
npx esbuild source/main.tsx --bundle --minify --format=iife --target=es2020 --jsx=automatic \
  --alias:framer=./source/framer-stub.ts --define:process.env.NODE_ENV='"production"' --outfile=app.js
