# AGENTS.md

## Overview
- Rust/WASM crate + Vite/vanilla-JavaScript app in `web/`. `src/mosaic.rs` is the pure, natively tested
  RGBA processing core; `src/lib.rs` contains only `wasm-bindgen` exports.
- Browser/WASM contract: JavaScript passes one `ImageData` RGBA buffer plus dimensions. There is no
  per-tile canvas, PNG encoding, base64, or Rust `image` dependency.
- `web/index.js` caches the uploaded `ImageData` and palette; the single `#tile-size` slider (labeled
  **Mosaic size**) controls both tile width and height, coalesces updates with `requestAnimationFrame`,
  and regenerates only the mosaic without re-uploading or re-reading the image. Tiles are drawn as
  circles (inscribed ellipses per cell) on a cleared canvas; gaps between circles are transparent.
  `web/index.html` + `web/style.css` provide the dark UI (dropzone, palette swatches that copy hex,
  status messages); `web/favicon.svg` is the icon.
- The `#save-mosaic` button exports the full-resolution canvas as PNG with `canvas.toBlob()`; it stays
  disabled until the first mosaic renders. Do not export the CSS-scaled canvas.
- Deployment: Cloudflare Pages project `photo-mosaic-rust`, config in `web/wrangler.toml`
  (`pages_build_output_dir = "./dist"`). `npm run deploy --prefix web` builds and runs Wrangler.
- `get_color_palette(data, width, height, max_colors)` returns `[[r, g, b], ...]`.
  `mosaify(data, width, height, tile_width, tile_height)` returns cells with `color`, `x`, `y`,
  `width`, and `height`. Change `src/lib.rs`, `src/mosaic.rs`, and `web/index.js` together.

## Setup / Build
- Requires the pinned Rust 1.100.1 toolchain, Node 22+, and `wasm32-unknown-unknown`.
- `wasm-pack` is repo-local, not global:
  ```sh
  rustup target add wasm32-unknown-unknown
  cargo install --locked --root .tools wasm-pack
  npm ci --prefix web
  ```
- `npm run dev --prefix web` builds WASM then starts Vite. `npm run build --prefix web` builds WASM then
  writes `web/dist/`. Both generate `web/pkg/`; do not edit it.
- After changing Rust while Vite is running, rerun `npm run build:wasm --prefix web`.
- `.tools/` and `web/pkg/` are gitignored. `Cargo.lock` is intentionally tracked for reproducible builds.

## Verification
Run in this order:
```sh
cargo fmt --check
cargo clippy --locked --all-targets --target wasm32-unknown-unknown -- -D warnings
cargo test --locked
.tools/bin/wasm-pack test --chrome --headless
npm run build --prefix web
```
- Native `cargo test` runs the pure Rust tests; `tests/web.rs` is wasm32-only and needs Chrome.
- If wasm-pack downloads a mismatched ChromeDriver, pass the matching binary explicitly:
  `.tools/bin/wasm-pack test --chrome --chromedriver /path/to/chromedriver --headless`.
  Setting `CHROMEDRIVER` in the environment is not enough; wasm-pack overrides it.
- CI is `.github/workflows/ci.yml` and runs the same checks.
- `npm run deploy --prefix web` runs `wrangler@3.114.17` via `npx`. Wrangler 3 is pinned for the
  deploy script because on Node 23.3 the latest Wrangler/undici fails on a missing `zstd` binding.
  Authenticate once with `npx --yes wrangler@3.114.17 login`, and use the same project name in
  `web/package.json` and `web/wrangler.toml`.

## Gotchas
- Fully transparent tiles are black; fully transparent images return an empty palette. Uniform visible
  colors bypass quantization and stay exact; other colors may be approximated by `color-thief`.
- Use the repo-local Cargo installation of `wasm-pack`. The npm package's installer currently has a
  vulnerable `tar` dependency, and overriding its major version breaks installation.
- The old webpack/Travis/AppVeyor/template build flow was removed; do not restore instructions from the
  old `file:../pkg` dependency or `bootstrap.js` pattern.
