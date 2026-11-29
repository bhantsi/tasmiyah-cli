//! Banner renderers.
//!
//! The CLI ships three layout styles, selected at runtime via the
//! `--style` flag (default: [`StyleKind::Centered`]).
//!
//! * [`classic`]  — the original box-drawing layout (v0.1.0).
//! * [`centered`] — a large `BISMILLAH` ANSI-Shadow logo centered
//!   vertically and horizontally in the terminal, with the Arabic /
//!   transliteration / English lines beneath it.
//! * [`minimal`]  — three plain centered text lines, no decoration.
//!
//! Each style is implemented as a free `render()` function inside its
//! own module; the dispatcher below picks one based on `args.style`.

use std::io::{self, BufWriter, Write};

use crate::cli::{Args, StyleKind};
use crate::font::FontKind;
use crate::phrases::Phrase;
use crate::theme::Theme;

#[allow(dead_code)] // used by centered.rs from Task 4
pub(crate) mod arabic_art;
#[cfg(test)]
mod arabic_art_tests;
mod art;
mod centered;
mod classic;
mod minimal;

/// Common bits shared between styles.
mod common {
    use crossterm::style::{Color, Stylize};
    use std::io::{IsTerminal, Write};

    use crate::theme::Theme;

    /// Write `text` either raw or styled with `color`, depending on the
    /// theme. Every style must funnel its output through this helper so
    /// `--no-color` (and friends) is honored consistently.
    pub(super) fn paint<W: Write>(
        out: &mut W,
        text: &str,
        color: Color,
        theme: &Theme,
    ) -> std::io::Result<()> {
        if theme.enabled {
            write!(out, "{}", text.with(color))
        } else {
            write!(out, "{}", text)
        }
    }

    /// Fallback width when terminal size detection fails (e.g. piped output).
    pub(super) const FALLBACK_COLS: u16 = 80;
    pub(super) const FALLBACK_ROWS: u16 = 24;

    /// Best-effort terminal size, with sensible defaults for non-TTYs.
    pub(super) fn term_size() -> (usize, usize) {
        let (c, r) = crossterm::terminal::size().unwrap_or((FALLBACK_COLS, FALLBACK_ROWS));
        (c as usize, r as usize)
    }

    /// Terminal size, overridable via the `TASMIYAH_COLS` / `TASMIYAH_ROWS`
    /// env vars (useful for tests, screenshots, and demos).
    pub(super) fn resolved_term_size() -> (usize, usize) {
        let (cols, rows) = term_size();
        let cols = std::env::var("TASMIYAH_COLS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(cols);
        let rows = std::env::var("TASMIYAH_ROWS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(rows);
        (cols, rows)
    }

    /// Rows available for vertical centering: `TASMIYAH_ROWS` if it parses,
    /// else the terminal height when stdout is a terminal, else `None`
    /// (piped/redirected output gets no vertical padding).
    pub(super) fn vertical_rows() -> Option<usize> {
        if let Some(rows) = std::env::var("TASMIYAH_ROWS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
        {
            return Some(rows);
        }
        if std::io::stdout().is_terminal() {
            Some(term_size().1)
        } else {
            None
        }
    }
}

/// Render `phrase` to stdout using the style requested in `args`.
///
/// `phrase_index` is the phrase's position in [`crate::phrases::PHRASES`];
/// the centered style uses it to select the matching logo.
pub fn render(
    args: &Args,
    theme: &Theme,
    font: FontKind,
    phrase_index: usize,
    phrase: &Phrase,
) -> io::Result<()> {
    let stdout = io::stdout().lock();
    let mut out = BufWriter::new(stdout);
    match args.style.unwrap_or(StyleKind::Centered) {
        StyleKind::Classic => classic::render(args, theme, font, phrase, &mut out)?,
        StyleKind::Centered => centered::render(args, theme, font, phrase_index, phrase, &mut out)?,
        StyleKind::Minimal => minimal::render(args, theme, phrase, &mut out)?,
    }
    out.flush()
}
