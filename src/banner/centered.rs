//! `--style centered` (the default): the phrase drawn as braille Arabic
//! art, centered horizontally and vertically (vertical padding only on a
//! TTY or with `TASMIYAH_ROWS`), with optional transliteration / English
//! lines beneath it.
//!
//! Layout (top-to-bottom):
//!
//! ```text
//!   <top padding to vertically center>
//!   <braille art rows, each centered horizontally>
//!   <blank line>
//!   <transliteration, centered>   (only if --translation)
//!   <English, centered>
//! ```
//!
//! The largest art size that fits the terminal width and height is used.
//! When none fits (narrow or short terminals), or on consoles that cannot
//! draw braille (`TERM=dumb` / `linux`), the art is skipped and the plain
//! Arabic line is printed first instead.

use std::io::Write;

use crossterm::style::Color;
use unicode_width::UnicodeWidthStr;

use super::arabic_art::{ArtSize, PHRASE_ART};
use super::common::{paint, resolved_term_size, vertical_rows};
use crate::cli::Args;
use crate::font::FontKind;
use crate::phrases::Phrase;
use crate::theme::Theme;

// Extra horizontal slack (per side) applied to Arabic text width when a
// Nerd Font is detected — Nerd Fonts tend to draw Arabic glyphs slightly
// wider than `unicode-width` reports. Applies to the plain Arabic line only.
const NERD_FONT_SLACK: usize = 1;

/// Whether the terminal can be expected to draw braille patterns.
fn braille_ok() -> bool {
    match std::env::var("TERM") {
        Ok(t) => t != "dumb" && !t.starts_with("linux"),
        Err(_) => true,
    }
}

/// Largest art for `phrase_index` that fits `cols` and, when known, `rows`
/// (art + gap line + `lines_below` text lines + prompt line).
fn pick_art(
    phrase_index: usize,
    cols: usize,
    rows: Option<usize>,
    lines_below: usize,
) -> Option<&'static ArtSize> {
    if !braille_ok() {
        return None;
    }
    // Needs: art rows + gap line + text lines + a prompt line.
    PHRASE_ART.get(phrase_index)?.iter().find(|art| {
        let needed = art.rows.len() + 1 + lines_below + 1;
        art.width <= cols && rows.is_none_or(|h| needed <= h)
    })
}

pub(super) fn render<W: Write>(
    args: &Args,
    theme: &Theme,
    font: FontKind,
    phrase_index: usize,
    phrase: &Phrase,
    out: &mut W,
) -> std::io::Result<()> {
    let (cols, _) = resolved_term_size();
    let rows = vertical_rows();

    // Text lines under the art: English always, transliteration above it with `-t`.
    let mut below: Vec<(&str, Color)> = Vec::with_capacity(2);
    if args.translation {
        below.push((phrase.translit, theme.translit));
    }
    below.push((phrase.english, theme.english));

    let art = pick_art(phrase_index, cols, rows, below.len());

    // Without art, the plain Arabic line comes first.
    let mut text_lines: Vec<(&str, Color)> = Vec::with_capacity(3);
    if art.is_none() {
        text_lines.push((phrase.arabic, theme.arabic));
    }
    text_lines.extend(below);

    let arabic_slack = match font {
        FontKind::NerdFont => NERD_FONT_SLACK,
        FontKind::Standard => 0,
    };

    let art_height = art.map_or(0, |a| a.rows.len());
    let gap = usize::from(art.is_some());
    let banner_height = art_height + gap + text_lines.len();
    // Vertical centering — only on a TTY or with `TASMIYAH_ROWS`, only when
    // the terminal is taller than what we're about to draw, and never with
    // `--no-vcenter`. Piped output (`vertical_rows()` is `None`) starts at
    // the top.
    let top_pad = if args.no_vcenter {
        0
    } else {
        rows.map_or(0, |rows| rows.saturating_sub(banner_height) / 2)
    };

    for _ in 0..top_pad {
        writeln!(out)?;
    }

    if let Some(art) = art {
        let left = horizontal_pad(cols, art.width);
        for row in art.rows {
            write_centered_row(out, row, theme.border, left, theme)?;
        }
        writeln!(out)?;
    }

    for (text, color) in &text_lines {
        let slack = if *color == theme.arabic {
            arabic_slack
        } else {
            0
        };
        let w = UnicodeWidthStr::width(*text) + 2 * slack;
        let left = horizontal_pad(cols, w).saturating_sub(slack);
        write_centered_row(out, text, *color, left, theme)?;
    }

    Ok(())
}

/// Number of spaces of left-padding to horizontally center `content_w`
/// inside a `cols`-wide terminal.
fn horizontal_pad(cols: usize, content_w: usize) -> usize {
    cols.saturating_sub(content_w) / 2
}

fn write_centered_row<W: Write>(
    out: &mut W,
    text: &str,
    color: Color,
    left_pad: usize,
    theme: &Theme,
) -> std::io::Result<()> {
    write!(out, "{}", " ".repeat(left_pad))?;
    paint(out, text, color, theme)?;
    writeln!(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn horizontal_pad_centers_within_terminal() {
        assert_eq!(horizontal_pad(80, 20), 30);
        // Content wider than the terminal => 0, never panic.
        assert_eq!(horizontal_pad(10, 65), 0);
        // Exact fit => 0.
        assert_eq!(horizontal_pad(65, 65), 0);
    }
}
