pub mod mosaic;
mod utils;

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn get_color_palette(
    pixels: &[u8],
    width: u32,
    height: u32,
    max_colors: u8,
) -> Result<JsValue, JsError> {
    utils::set_panic_hook();

    let palette = mosaic::color_palette(pixels, width, height, max_colors)
        .map_err(|error| JsError::new(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&palette)
        .map_err(|error| JsError::new(&format!("could not serialize color palette: {error}")))
}

#[wasm_bindgen]
pub fn mosaify(
    pixels: &[u8],
    width: u32,
    height: u32,
    tile_width: u32,
    tile_height: u32,
) -> Result<JsValue, JsError> {
    utils::set_panic_hook();

    let cells = mosaic::mosaic(pixels, width, height, tile_width, tile_height)
        .map_err(|error| JsError::new(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&cells)
        .map_err(|error| JsError::new(&format!("could not serialize mosaic cells: {error}")))
}
