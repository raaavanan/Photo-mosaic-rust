//! Tests for the WebAssembly bindings in a browser.

#![cfg(target_arch = "wasm32")]

use photo_mosaic::mosaic::ColorCell;
use wasm_bindgen_test::*;

wasm_bindgen_test_configure!(run_in_browser);

#[wasm_bindgen_test]
fn mosaify_serializes_color_cells() {
    let pixels = [255, 0, 0, 255];
    let value = photo_mosaic::mosaify(&pixels, 1, 1, 60, 60).unwrap();
    let cells: Vec<ColorCell> = serde_wasm_bindgen::from_value(value).unwrap();

    assert_eq!(cells.len(), 1);
    assert_eq!(cells[0].color, [255, 0, 0]);
    assert_eq!((cells[0].x, cells[0].y), (0, 0));
    assert_eq!((cells[0].width, cells[0].height), (1, 1));
}

#[wasm_bindgen_test]
fn palette_serializes_as_rgb_arrays() {
    let pixels = [0, 0, 255, 255];
    let value = photo_mosaic::get_color_palette(&pixels, 1, 1, 5).unwrap();
    let palette: Vec<[u8; 3]> = serde_wasm_bindgen::from_value(value).unwrap();

    assert_eq!(palette, vec![[0, 0, 255]]);
}
