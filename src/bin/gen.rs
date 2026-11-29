//! Build-time generator. Needs `--features gen`.
//!
//! * No args (`cargo run --features gen --bin gen`): shell completions + man
//!   page, written to `target/gen/`:
//!   completions/tasmiyah.{bash,zsh,fish,ps1} (+ elvish)
//!   man/tasmiyah.1
//!   These are packaged into the release archives and referenced by the
//!   Homebrew formula.
//! * `-- art` (`cargo run --features gen --bin gen -- art`): braille Arabic
//!   art. Writes `src/banner/arabic_art.rs` (committed) and the review page
//!   `target/gen/art-preview.html`, and prints each phrase's sizes.

#[path = "gen/art.rs"]
mod art;
#[path = "gen/braille.rs"]
mod braille;

use std::fs;
use std::path::Path;

use clap::CommandFactory;
use clap_complete::{generate_to, shells};
use clap_mangen::Man;

use tasmiyah_cli::cli::Args;

fn main() -> std::io::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("art") {
        let root = Path::new(env!("CARGO_MANIFEST_DIR"));
        let all = art::render_all();
        art::write_art_module(&root.join("src/banner/arabic_art.rs"), &all)?;
        art::write_preview(&root.join("target/gen/art-preview.html"), &all)?;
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
