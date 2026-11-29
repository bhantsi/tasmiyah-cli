//! Rendering core for the Arabic braille art: shape text, rasterise it
//! to a dot bitmap, and pack the bitmap into braille characters.

use ab_glyph::{point, Font, FontRef, GlyphId, PxScale, ScaleFont};
use rustybuzz::{Direction, Face, UnicodeBuffer};
use std::str::FromStr;

/// Supersampling factor: canvas pixels per braille dot, per axis.
const SS: usize = 8;
/// Minimum box-averaged coverage for a dot to count as ink.
const THRESHOLD: f32 = 0.40;

/// A row-major monochrome dot grid.
pub struct Bitmap {
    pub width: usize,
    pub height: usize,
    pub ink: Vec<bool>,
}

/// Shape `text` (RTL Arabic) with `font_data` and rasterise it. `em_dots` is
/// the font's em size measured in braille dots. The result is cropped to the
/// ink bounding box.
pub fn render_phrase(font_data: &[u8], text: &str, em_dots: f32) -> Bitmap {
    let face = Face::from_slice(font_data, 0).expect("valid font");
    let mut buf = UnicodeBuffer::new();
    buf.push_str(text);
    buf.set_direction(Direction::RightToLeft);
    buf.set_script(rustybuzz::script::ARABIC);
    buf.set_language(rustybuzz::Language::from_str("ar").expect("language tag"));
    let shaped = rustybuzz::shape(&face, &[], buf);

    let font = FontRef::try_from_slice(font_data).expect("valid font");
    // Shaper units are font units; one dot is SS canvas pixels.
    let px_per_unit = em_dots * SS as f32 / face.units_per_em() as f32;
    let scaled = font.as_scaled(PxScale::from(px_per_unit * font.height_unscaled()));

    // A full em of padding on every side leaves room for stacked marks.
    let pad = em_dots * SS as f32;
    let advance: f32 = shaped
        .glyph_positions()
        .iter()
        .map(|p| p.x_advance as f32 * px_per_unit)
        .sum();
    let cw = (advance + 2.0 * pad).ceil() as usize;
    let ch = ((scaled.ascent() - scaled.descent()) + 2.0 * pad).ceil() as usize;
    let baseline = pad + scaled.ascent();
    let mut canvas = vec![0.0f32; cw * ch];

    let mut pen = pad;
    for (info, pos) in shaped.glyph_infos().iter().zip(shaped.glyph_positions()) {
        let x = pen + pos.x_offset as f32 * px_per_unit;
        // rustybuzz y grows upward; ab_glyph y grows downward.
        let y = baseline - pos.y_offset as f32 * px_per_unit;
        pen += pos.x_advance as f32 * px_per_unit;
        let glyph =
            GlyphId(info.glyph_id as u16).with_scale_and_position(scaled.scale(), point(x, y));
        if let Some(outline) = font.outline_glyph(glyph) {
            let b = outline.px_bounds();
            outline.draw(|gx, gy, c| {
                let px = b.min.x as i32 + gx as i32;
                let py = b.min.y as i32 + gy as i32;
                if px >= 0 && py >= 0 && (px as usize) < cw && (py as usize) < ch {
                    let v = &mut canvas[py as usize * cw + px as usize];
                    *v = (*v + c).min(1.0);
                }
            });
        }
    }

    // Box-average down to dot resolution and threshold.
    let (dw, dh) = (cw.div_ceil(SS), ch.div_ceil(SS));
    let mut ink = vec![false; dw * dh];
    for dy in 0..dh {
        for dx in 0..dw {
            let mut sum = 0.0;
            for sy in 0..SS {
                for sx in 0..SS {
                    let (px, py) = (dx * SS + sx, dy * SS + sy);
                    if px < cw && py < ch {
                        sum += canvas[py * cw + px];
                    }
                }
            }
            ink[dy * dw + dx] = sum / (SS * SS) as f32 >= THRESHOLD;
        }
    }

    crop(Bitmap {
        width: dw,
        height: dh,
        ink,
    })
}

/// Crop to the ink bounding box (an empty bitmap stays empty).
fn crop(b: Bitmap) -> Bitmap {
    let (mut x0, mut y0, mut x1, mut y1) = (usize::MAX, usize::MAX, 0, 0);
    for y in 0..b.height {
        for x in 0..b.width {
            if b.ink[y * b.width + x] {
                x0 = x0.min(x);
                y0 = y0.min(y);
                x1 = x1.max(x + 1);
                y1 = y1.max(y + 1);
            }
        }
    }
    if x0 == usize::MAX {
        return Bitmap {
            width: 0,
            height: 0,
            ink: Vec::new(),
        };
    }
    let (width, height) = (x1 - x0, y1 - y0);
    let mut ink = Vec::with_capacity(width * height);
    for y in y0..y1 {
        ink.extend_from_slice(&b.ink[y * b.width + x0..y * b.width + x1]);
    }
    Bitmap { width, height, ink }
}

/// Pack a bitmap into braille rows (2x4 dots per character). Empty cells
/// become spaces; all rows have the same character count.
pub fn to_braille(bmp: &Bitmap) -> Vec<String> {
    // (dx, dy, bit)
    const BITS: [(usize, usize, u32); 8] = [
        (0, 0, 1),
        (0, 1, 2),
        (0, 2, 4),
        (1, 0, 8),
        (1, 1, 16),
        (1, 2, 32),
        (0, 3, 64),
        (1, 3, 128),
    ];
    let mut rows = Vec::new();
    for cy in 0..bmp.height.div_ceil(4) {
        let mut line = String::new();
        for cx in 0..bmp.width.div_ceil(2) {
            let mut v = 0;
            for (dx, dy, bit) in BITS {
                let (x, y) = (cx * 2 + dx, cy * 4 + dy);
                if x < bmp.width && y < bmp.height && bmp.ink[y * bmp.width + x] {
                    v |= bit;
                }
            }
            line.push(if v == 0 {
                ' '
            } else {
                char::from_u32(0x2800 + v).expect("braille")
            });
        }
        rows.push(line);
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    const FONT: &[u8] = include_bytes!("../../../assets/fonts/NotoKufiArabic-Black.ttf");

    #[test]
    fn to_braille_maps_all_eight_dots() {
        let b = Bitmap {
            width: 2,
            height: 4,
            ink: vec![true; 8],
        };
        assert_eq!(to_braille(&b), vec!["⣿".to_string()]);
    }

    #[test]
    fn to_braille_writes_space_for_empty_cells() {
        let mut ink = vec![false; 4 * 4];
        ink[0] = true; // (0,0) only
        let b = Bitmap {
            width: 4,
            height: 4,
            ink,
        };
        assert_eq!(to_braille(&b), vec!["⠁ ".to_string()]);
    }

    #[test]
    fn basmala_renders_wider_than_tall() {
        let bmp = render_phrase(FONT, tasmiyah_cli::phrases::PHRASES[0].arabic, 24.0);
        assert!(bmp.width > bmp.height * 3, "{}x{}", bmp.width, bmp.height);
        assert!(bmp.ink.iter().any(|&p| p));
    }
}
