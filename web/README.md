# Photo Mosaic web app

This directory contains the Vite/vanilla-JavaScript frontend. See the [repository README](../README.md)
for Rust and `wasm-pack` setup.

Run commands from the repository root:

```sh
npm run dev --prefix web       # build WASM and start Vite
npm run build --prefix web     # production site in web/dist/
npm run preview --prefix web   # preview the production build
npm run deploy --prefix web    # build and deploy to Cloudflare Pages
```

`pkg/` is generated from the Rust crate and is not source code. `index.js` owns the browser/WASM
integration; `index.html` contains the page markup, `style.css` holds the dark-theme styles, and
`favicon.svg` is the site icon. `wrangler.toml` configures the `photo-mosaic-rust` Cloudflare Pages
project with `dist/` as its build output directory.
