//! Build-time artifact generator: shell completions + man page.
//!
//! Usage: `cargo run --bin gen`
//!
//! Writes to `target/gen/`:
//!   completions/tasmiyah.{bash,zsh,fish,ps1} (+ elvish)
//!   man/tasmiyah.1
//!
//! These are packaged into the release archives and referenced by the
//! Homebrew formula.

#[path = "gen/braille.rs"]
mod braille;

use std::fs;
use std::path::Path;

use clap::CommandFactory;
use clap_complete::{generate_to, shells};
use clap_mangen::Man;

use tasmiyah_cli::cli::Args;

/// Font used for the braille Arabic art.
const ART_FONT: &[u8] = include_bytes!("../../assets/fonts/NotoKufiArabic-Black.ttf");

/// Spike: render the Basmala at roughly 100 braille columns to stdout.
fn art() {
    let text = tasmiyah_cli::phrases::PHRASES[0].arabic;
    // Width scales linearly with em size; calibrate from a probe render.
    let probe = braille::render_phrase(ART_FONT, text, 40.0);
    let em_dots = 40.0 * 200.0 / probe.width as f32;
    let bmp = braille::render_phrase(ART_FONT, text, em_dots);
    for row in braille::to_braille(&bmp) {
        println!("{row}");
    }
}

fn main() -> std::io::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("art") {
        art();
        return Ok(());
    }
    let out_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("target/gen");
    let completions = out_dir.join("completions");
    let man = out_dir.join("man");
    fs::create_dir_all(&completions)?;
    fs::create_dir_all(&man)?;

    let mut cmd = Args::command();
    let bin = "tasmiyah";

    for shell in [
        shells::Shell::Bash,
        shells::Shell::Zsh,
        shells::Shell::Fish,
        shells::Shell::PowerShell,
        shells::Shell::Elvish,
    ] {
        let path = generate_to(shell, &mut cmd, bin, &completions)?;
        eprintln!("completion: {}", path.display());
    }

    let man_page = Man::new(cmd);
    let mut buf = Vec::new();
    man_page.render(&mut buf)?;
    let man_path = man.join(format!("{bin}.1"));
    fs::write(&man_path, buf)?;
    eprintln!("man page:   {}", man_path.display());

    Ok(())
}
