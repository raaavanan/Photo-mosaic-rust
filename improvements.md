# Performance Improvements over `origin/master`

`main` is one commit ahead of `origin/master` (`426bd05` on top of `8d0ceda`). That rewrite
replaced the original per-tile base64/PNG pipeline with a single raw-RGBA buffer passed to Rust.
This is what made large images fast and crash-free.

## Branch relationship

```
426bd05 (main, origin/main, master)  Modernize build, add circle mosaic tiles, Mosaic size label, and PNG save
8d0ceda (origin/master)              Update README.md
```

`git diff origin/master..main` is that single rewrite commit (22 files changed). The other remote
branches (`origin/develop`, `origin/color-pallet`, dependabot branches) are unmerged side branches
unrelated to `main`.

## Why the old version was slow and crashed

In `origin/master`, the pipeline did an enormous amount of redundant work **per tile**, all
synchronously on the main thread:

1. **Full image → base64 PNG → decode again.** `web/index.js` drew the image to a canvas, called
   `canvas.toDataURL()` (PNG-encodes the whole image to a base64 string), and sent that string to
   Rust. Rust then `base64::decode`d it and PNG-decoded it with the `image` crate — just to compute
   the palette.
2. **Every tile was PNG-encoded by the browser.** `generateTiles()` looped over every tile and, for
   each one, resized a `<canvas>`, `drawImage`d the crop, and called `canvas.toDataURL()` — a
   synchronous PNG encode producing a base64 string. For a large photo at 60px tiles that's
   thousands of PNG encodes plus thousands of base64 strings held in one JS array. That's where
   memory exploded and the tab crashed.
3. **That whole array was JSON-serialized across the WASM boundary.** `mosaify(tiles)` went through
   `wasm-bindgen`'s `into_serde`, meaning JS objects (including every base64 string) were converted
   to JSON, parsed into Rust structs, then re-serialized back to JS via `JsValue::from_serde`.
4. **Rust PNG-decoded every tile again.** `get_dominant_color` called `load_image` →
   `base64::decode` + `image::load_from_memory_with_format(..., PNG)` for each tile inside WASM. So
   each tile was PNG-encoded once and PNG-decoded once, plus base64 encoded/decoded, and the whole
   image was encoded/decoded twice. PNG decoding in WASM without native SIMD is also slow. Any
   `unwrap()` panic (e.g. on bad data or OOM) aborts the WASM instance outright.
5. **No caching.** Changing tile size wasn't even possible; the image was re-read and fully
   re-processed each time.

## What the rewrite (`src/mosaic.rs` + `src/lib.rs` + `web/index.js`) changed

1. **Raw pixels instead of images.** The browser decodes the photo once via `<img>` → canvas →
   `getImageData()`, yielding a plain RGBA `Uint8ClampedArray`. That byte buffer is passed straight
   into WASM (`&[u8]`) — copied once into linear memory. No base64, no PNG encoding, no PNG
   decoding, no `image` or `base64` crates at all (removed from `Cargo.toml`).
2. **No per-tile work in JavaScript.** Tiling moved entirely into Rust. `mosaic()` iterates tile
   origins, copies each tile's rows straight out of the shared RGBA buffer (`tile_pixels`), and
   quantizes from raw bytes. Nothing touches the DOM or canvas per tile.
3. **Direct, compact serialization.** Input is a byte slice; output is a small array of
   `{color, x, y, width, height}` via `serde_wasm_bindgen` (no JSON round-trip). The old
   base64/JSON overhead is gone entirely.
4. **Fast paths in the color logic.** Fully transparent tiles short-circuit to black, and tiles
   where every visible pixel is one color return that color directly without invoking `color-thief`
   quantization (`has_visible_pixels`, `uniform_visible_color`). That's a large win because typical
   photos have many flat tiles at moderate tile sizes.
5. **Errors instead of crashes.** `unwrap()`s were replaced with a `MosaicError` enum mapped to
   `JsError`; JS wraps processing in `try/catch`. Bad input or huge dimensions fail gracefully
   instead of aborting WASM.
6. **Caching and responsive re-render.** `index.js` caches the `ImageData`; the new **Mosaic size**
   slider re-runs `mosaify` on the cached buffer without re-uploading, re-reading, or re-decoding
   the image, and coalesces rapid slider events with `requestAnimationFrame`. The PNG export uses
   `canvas.toBlob()` only on the final canvas.

In short: the old design routed pixels through **base64 + PNG encode/decode + JSON, once per tile,
twice for the full image**; the new design passes **one raw RGBA buffer once** and does a tight loop
over bytes in Rust. That's the entire speed and stability difference. (The rewrite also changed
rendering from filled squares to inscribed circles and added the size slider and PNG save, which are
UX changes rather than performance ones.)
