# Photo Mosaic web app

This directory contains the Vite/vanilla-JavaScript frontend. See the [repository README](../README.md)
for Rust and `wasm-pack` setup.

Run commands from the repository root:

```sh
npm run dev --prefix web       # build WASM and start Vite
npm run build --prefix web     # production site in web/dist/
npm run preview --prefix web   # preview the production build
```

`pkg/` is generated from the Rust crate and is not source code. `index.js` owns the browser/WASM
integration; `index.html` contains the page and styles.
