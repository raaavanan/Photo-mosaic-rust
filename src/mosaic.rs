use color_thief::{get_palette, ColorFormat};
use serde::{Deserialize, Serialize};
use std::error::Error;
use std::fmt;

const QUALITY: u8 = 10;
const DOMINANT_COLOR_CANDIDATES: u8 = 10;
const CHANNELS_PER_PIXEL: usize = 4;

pub type Rgb = [u8; 3];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct ColorCell {
    pub color: Rgb,
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MosaicError {
    EmptyImage,
    DimensionOverflow,
    BufferLength { expected: usize, actual: usize },
    InvalidTileSize,
    InvalidPaletteSize,
    ColorExtraction,
}

impl fmt::Display for MosaicError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::EmptyImage => write!(
                formatter,
                "image width and height must be greater than zero"
            ),
            Self::DimensionOverflow => write!(formatter, "image dimensions are too large"),
            Self::BufferLength { expected, actual } => write!(
                formatter,
                "invalid RGBA buffer length: expected {expected} bytes, received {actual}"
            ),
            Self::InvalidTileSize => {
                write!(formatter, "tile width and height must be greater than zero")
            }
            Self::InvalidPaletteSize => write!(formatter, "palette size must be at least two"),
            Self::ColorExtraction => write!(formatter, "could not extract colors from the image"),
        }
    }
}

impl Error for MosaicError {}

pub fn color_palette(
    pixels: &[u8],
    width: u32,
    height: u32,
    max_colors: u8,
) -> Result<Vec<Rgb>, MosaicError> {
    validate_rgba(pixels, width, height)?;
    if max_colors < 2 {
        return Err(MosaicError::InvalidPaletteSize);
    }

    if !has_visible_pixels(pixels) {
        return Ok(Vec::new());
    }
    if let Some(color) = uniform_visible_color(pixels) {
        return Ok(vec![color]);
    }

    let colors = get_palette(pixels, ColorFormat::Rgba, QUALITY, max_colors)
        .map_err(|_| MosaicError::ColorExtraction)?;

    Ok(colors
        .iter()
        .map(|color| [color.r, color.g, color.b])
        .collect())
}

pub fn mosaic(
    pixels: &[u8],
    width: u32,
    height: u32,
    tile_width: u32,
    tile_height: u32,
) -> Result<Vec<ColorCell>, MosaicError> {
    validate_rgba(pixels, width, height)?;
    if tile_width == 0 || tile_height == 0 {
        return Err(MosaicError::InvalidTileSize);
    }

    let mut cells = Vec::new();

    for y in (0..height).step_by(tile_height as usize) {
        for x in (0..width).step_by(tile_width as usize) {
            let current_width = tile_width.min(width - x);
            let current_height = tile_height.min(height - y);
            let tile = tile_pixels(pixels, width, x, y, current_width, current_height);

            cells.push(ColorCell {
                color: dominant_color(&tile),
                x,
                y,
                width: current_width,
                height: current_height,
            });
        }
    }

    Ok(cells)
}

fn validate_rgba(pixels: &[u8], width: u32, height: u32) -> Result<(), MosaicError> {
    if width == 0 || height == 0 {
        return Err(MosaicError::EmptyImage);
    }

    let expected = (width as usize)
        .checked_mul(height as usize)
        .and_then(|count| count.checked_mul(CHANNELS_PER_PIXEL))
        .ok_or(MosaicError::DimensionOverflow)?;

    if pixels.len() != expected {
        return Err(MosaicError::BufferLength {
            expected,
            actual: pixels.len(),
        });
    }

    Ok(())
}

fn tile_pixels(
    pixels: &[u8],
    image_width: u32,
    x: u32,
    y: u32,
    tile_width: u32,
    tile_height: u32,
) -> Vec<u8> {
    let mut tile = Vec::with_capacity(tile_width as usize * tile_height as usize * 4);

    for row in y..y + tile_height {
        let start = (row as usize * image_width as usize + x as usize) * CHANNELS_PER_PIXEL;
        let end = start + tile_width as usize * CHANNELS_PER_PIXEL;
        tile.extend_from_slice(&pixels[start..end]);
    }

    tile
}

fn has_visible_pixels(pixels: &[u8]) -> bool {
    pixels.as_chunks::<4>().0.iter().any(|pixel| pixel[3] != 0)
}

fn uniform_visible_color(pixels: &[u8]) -> Option<Rgb> {
    let first = pixels
        .as_chunks::<4>()
        .0
        .iter()
        .find(|pixel| pixel[3] != 0)?;
    let color = [first[0], first[1], first[2]];

    pixels
        .as_chunks::<4>()
        .0
        .iter()
        .filter(|pixel| pixel[3] != 0)
        .all(|pixel| pixel[..3] == color)
        .then_some(color)
}

fn dominant_color(pixels: &[u8]) -> Rgb {
    if !has_visible_pixels(pixels) {
        return [0, 0, 0];
    }
    if let Some(color) = uniform_visible_color(pixels) {
        return color;
    }

    get_palette(
        pixels,
        ColorFormat::Rgba,
        QUALITY,
        DOMINANT_COLOR_CANDIDATES,
    )
    .ok()
    .and_then(|colors| colors.first().map(|color| [color.r, color.g, color.b]))
    .unwrap_or([0, 0, 0])
}

#[cfg(test)]
mod tests {
    use super::*;

    const RED: [u8; 4] = [255, 0, 0, 255];
    const BLUE: [u8; 4] = [0, 0, 255, 255];

    fn solid_rgba(width: u32, height: u32, color: [u8; 4]) -> Vec<u8> {
        color.repeat((width * height) as usize)
    }

    #[test]
    fn rejects_empty_images() {
        let error = mosaic(&[], 0, 1, 60, 60).unwrap_err();
        assert_eq!(error, MosaicError::EmptyImage);
    }

    #[test]
    fn rejects_dimension_overflow() {
        let error = mosaic(&[], u32::MAX, u32::MAX, 60, 60).unwrap_err();
        assert_eq!(error, MosaicError::DimensionOverflow);
    }

    #[test]
    fn rejects_invalid_buffer_lengths() {
        let error = mosaic(&[0; 3], 1, 1, 60, 60).unwrap_err();
        assert_eq!(
            error,
            MosaicError::BufferLength {
                expected: 4,
                actual: 3
            }
        );
    }

    #[test]
    fn rejects_zero_sized_tiles() {
        let pixels = solid_rgba(1, 1, RED);
        let error = mosaic(&pixels, 1, 1, 0, 60).unwrap_err();
        assert_eq!(error, MosaicError::InvalidTileSize);
    }

    #[test]
    fn creates_cells_for_a_solid_image() {
        let pixels = solid_rgba(4, 2, RED);
        let cells = mosaic(&pixels, 4, 2, 2, 1).unwrap();

        assert_eq!(cells.len(), 4);
        assert!(cells.iter().all(|cell| cell.color == [255, 0, 0]));
        assert_eq!((cells[0].x, cells[0].y), (0, 0));
        assert_eq!((cells[3].x, cells[3].y), (2, 1));
    }

    #[test]
    fn keeps_partial_edge_tiles_and_their_actual_sizes() {
        let mut pixels = solid_rgba(3, 1, RED);
        pixels[8..12].copy_from_slice(&BLUE);

        let cells = mosaic(&pixels, 3, 1, 2, 60).unwrap();

        assert_eq!(cells.len(), 2);
        assert_eq!(cells[0].color, [255, 0, 0]);
        assert_eq!((cells[0].width, cells[0].height), (2, 1));
        assert_eq!(cells[1].color, [0, 0, 255]);
        assert_eq!((cells[1].x, cells[1].width), (2, 1));
    }

    #[test]
    fn returns_only_colors_that_exist_for_a_solid_palette() {
        let pixels = solid_rgba(2, 2, BLUE);
        let palette = color_palette(&pixels, 2, 2, 5).unwrap();

        assert_eq!(palette, vec![[0, 0, 255]]);
    }

    #[test]
    fn rejects_too_small_palette_requests() {
        let pixels = solid_rgba(1, 1, RED);
        let error = color_palette(&pixels, 1, 1, 1).unwrap_err();
        assert_eq!(error, MosaicError::InvalidPaletteSize);
    }

    #[test]
    fn uses_black_for_fully_transparent_tiles() {
        let cells = mosaic(&[0, 0, 0, 0], 1, 1, 1, 1).unwrap();
        assert_eq!(cells[0].color, [0, 0, 0]);
    }

    #[test]
    fn returns_an_empty_palette_for_fully_transparent_images() {
        let palette = color_palette(&[0, 0, 0, 0], 1, 1, 5).unwrap();
        assert!(palette.is_empty());
    }
}
