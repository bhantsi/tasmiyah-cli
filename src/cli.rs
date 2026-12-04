//! Command-line argument parsing.
//!
//! Uses `clap`'s derive API so `--help` and `--version` come for free,
//! pulled straight from `Cargo.toml` metadata.

use clap::{Parser, Subcommand, ValueEnum};
use std::path::PathBuf;

/// A beautiful, fast terminal greeting that prints Bismillah and Islamic phrases.
#[derive(Parser, Debug)]
#[command(author, version, about, long_about = None)]
pub struct Args {
    /// Disable ANSI colors (also honored: NO_COLOR env var, TERM=dumb,
    /// non-TTY stdout).
    #[arg(short = 'n', long)]
    pub no_color: bool,

    /// In --style minimal, also show the transliteration and English meaning. (The centered and classic styles always show both.)
    #[arg(short = 't', long)]
    pub translation: bool,

    /// Print a random Islamic phrase (Alhamdulillah, SubhanAllah, ...).
    #[arg(short = 'r', long)]
    pub random: bool,

    /// Show a specific phrase by index (see `--list`) or name, e.g.
    /// `--phrase 3` or `--phrase alhamdulillah`. Falls back to
    /// `TASMIYAH_PHRASE`, then the config file, then the Basmala.
    #[arg(
        short = 'p',
        long,
        value_name = "INDEX|NAME",
        conflicts_with = "random"
    )]
    pub phrase: Option<String>,

    /// List every phrase with its index and name, then exit.
    #[arg(short = 'l', long)]
    pub list: bool,

    /// Don't pad the centered banner vertically; start right below existing output.
    #[arg(long)]
    pub no_vcenter: bool,

    /// Visual style. Default draws the phrase large in Arabic (braille-dot
    /// art), centered vertically and horizontally, falling back to the plain
    /// Arabic line when the terminal is too small; `classic` is the v0.1 unicode box; `minimal` strips
    /// all decoration for shell prompts and scripting. Falls back to
    /// `TASMIYAH_STYLE`, then the config file, then `centered`.
    #[arg(short = 's', long, value_enum)]
    pub style: Option<StyleKind>,

    /// Font world to assume when laying out Arabic glyphs. `auto`
    /// reads `TASMIYAH_FONT` then sniffs prompt-framework env vars
    /// (Starship, Powerlevel10k, Oh-My-Posh) to guess.
    #[arg(short = 'f', long, value_enum)]
    pub font: Option<FontArg>,

    /// Color palette. `gold` is the original look; `ocean`, `rose` and
    /// `mono` are built-in alternatives. Individual colors can be
    /// overridden in the config file's `[colors]` table. Falls back to
    /// `TASMIYAH_THEME`, then the config file, then `gold`.
    #[arg(long, value_enum)]
    pub theme: Option<crate::theme::ThemePreset>,

    /// How to draw the Arabic line. `auto` pre-shapes it only when
    /// stdout is a terminal known to lack BiDi (Alacritty, kitty,
    /// WezTerm, ...); `native` always prints logical-order text;
    /// `shaped` always pre-shapes (looks reversed in BiDi terminals).
    /// Falls back to `TASMIYAH_ARABIC`, then the config file, then `auto`.
    #[arg(long, value_enum, global = true)]
    pub arabic: Option<ArabicMode>,

    #[command(subcommand)]
    pub command: Option<Command>,
}

/// Optional subcommands. With none, the greeting banner is printed.
#[derive(Subcommand, Debug)]
pub enum Command {
    /// Diagnose Arabic rendering and shell-startup problems.
    Doctor {
        /// Font family to check (your terminal's font), e.g.
        /// "JetBrainsMono Nerd Font".
        #[arg(long, value_name = "FAMILY")]
        font_family: Option<String>,
    },

    /// Greet you in every new terminal: add a small managed block to your
    /// shell's startup file. The first interactive run does this
    /// automatically; this command is for running it explicitly (or for
    /// choosing another shell/rc file).
    Install {
        /// Shell whose startup file to edit. Defaults to `$SHELL`.
        #[arg(long, value_enum)]
        shell: Option<ShellKind>,

        /// Write to this rc file instead of the shell's default location.
        #[arg(long, value_name = "PATH")]
        rc: Option<PathBuf>,

        /// Print the startup snippet instead of writing any file.
        #[arg(long)]
        print: bool,

        /// Show what would be written without changing the file.
        #[arg(long)]
        dry_run: bool,
    },

    /// Stop greeting you in new terminals by removing the managed block
    /// from your shell's startup file.
    Uninstall {
        /// Shell whose startup file to edit. Defaults to `$SHELL`.
        #[arg(long, value_enum)]
        shell: Option<ShellKind>,

        /// Remove the block from this rc file instead of the default one.
        #[arg(long, value_name = "PATH")]
        rc: Option<PathBuf>,
    },
}

/// Supported shells for `install` / `uninstall`.
#[derive(ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShellKind {
    /// Bourne-again shell (`~/.bashrc`, or `~/.bash_profile` on macOS).
    Bash,
    /// Z shell (`~/.zshrc`, honoring `$ZDOTDIR`).
    Zsh,
    /// Friendly interactive shell (`~/.config/fish/config.fish`).
    Fish,
    /// PowerShell (`$PROFILE`).
    #[value(alias = "pwsh")]
    Powershell,
    /// Nushell (`~/.config/nushell/config.nu`).
    Nushell,
}

/// One of three banner layouts the renderer supports.
#[derive(ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum StyleKind {
    /// The original v0.1 unicode-box layout.
    Classic,
    /// The phrase drawn large in Arabic (braille-dot art), centered
    /// vertically and horizontally; falls back to the plain Arabic line
    /// when the terminal is too small. *(Default.)*
    Centered,
    /// Plain text only — no border, no art, no padding.
    Minimal,
}

/// User-facing `--font` selector. The actual layout decision lives in
/// [`crate::font::resolve`].
#[derive(ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum FontArg {
    /// Plain terminal font — no special width allowance.
    Standard,
    /// Nerd Font — apply small extra horizontal slack to Arabic widths.
    Nerd,
    /// Auto-detect via `TASMIYAH_FONT` and shell heuristics. *(Default.)*
    Auto,
}

/// User-facing `--arabic` selector. See [`crate::shaping::resolve_arabic`].
#[derive(ValueEnum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ArabicMode {
    /// Shape only on a TTY whose terminal is known to lack BiDi. *(Default.)*
    Auto,
    /// Never shape: print logical-order text for BiDi-capable terminals.
    Native,
    /// Always shape into presentation forms in visual order.
    Shaped,
}
