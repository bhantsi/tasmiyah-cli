<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
    <img src="docs/assets/logo-light.svg" alt="tasmiyah logo: a gold mihrab arch framing a shell prompt and cursor" width="96" height="96">
  </picture>
</p>

# Tasmiyah-CLI

> A beautiful, fast terminal greeting that prints **Bismillah** and other Islamic phrases — written in Rust.

[![Built with Rust](https://img.shields.io/badge/built_with-Rust-orange.svg)](https://www.rust-lang.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-linux%20%7C%20macos%20%7C%20windows-lightgrey.svg)]()
[![CI](https://github.com/bhantsi/tasmiyah-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/bhantsi/tasmiyah-cli/actions/workflows/ci.yml)
[![Release](https://github.com/bhantsi/tasmiyah-cli/actions/workflows/release.yml/badge.svg)](https://github.com/bhantsi/tasmiyah-cli/actions/workflows/release.yml)
[![Crates.io](https://img.shields.io/crates/v/tasmiyah-cli.svg)](https://crates.io/crates/tasmiyah-cli)

<p align="center">
  <img src="docs/assets/demo.png" alt="tasmiyah-cli output: the Basmala drawn large in Arabic as gold braille-dot art, with its transliteration and English meaning underneath" width="720">
</p>

<p align="center">
  <a href="https://bhantsi.github.io/tasmiyah-cli/"><strong>▶ Try it in your browser</strong></a> — every phrase, style and theme, before you install.
</p>

---

## ✨ Overview

`tasmiyah-cli` is a tiny terminal utility — in the spirit of
[`neofetch`](https://github.com/dylanaraps/neofetch),
[`cowsay`](https://github.com/piuccio/cowsay), and
[`fortune`](https://en.wikipedia.org/wiki/Fortune_(Unix)) — that prints
**بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ**
(*"In the name of Allah, the Most Gracious, the Most Merciful"*) every
time you open your terminal.

- 🪶 **Fast** — single static binary, ~1–5 ms startup.
- 🎨 **Three layouts** — centered phrase drawn large in Arabic braille-dot art (default), classic unicode box, or minimal text.
- 🌍 **Twelve phrases** — Basmala, Alhamdulillah, SubhanAllah, Allahu Akbar, and more, every one drawn large in Arabic.
- 🇬🇧 **Transliteration and English by default** — both show under the art.
- 🌈 **Themes** — gold, ocean, rose, or mono palettes, plus per-element custom colors.
- 🔤 **Arabic that just works** — pre-shapes the Arabic for terminals without BiDi (Alacritty, kitty, WezTerm, …); control it with `--arabic auto|native|shaped`.
- ⚙️ **Config file** — set your style, theme, and colors once in `~/.config/tasmiyah/config.toml`.
- 🪄 **Zero-setup greeting** — the first run installs a managed shell hook, so every new terminal greets you; `tasmiyah uninstall` removes it.
- 🧩 **Cross-platform** — Linux, macOS (Apple Silicon + Intel), and Windows.
- 🚦 **Script-safe** — auto-detects pipes and disables colors; honors `NO_COLOR` and `TERM=dumb`.

---

## 📦 Install

Pick one channel.

### Cargo (any platform with Rust)

```bash
cargo install tasmiyah-cli
```

Drops the binary into `~/.cargo/bin/` (already on your `PATH` if you used
`rustup`).

### Homebrew (macOS / Linux)

```bash
brew install bhantsi/tap/tasmiyah-cli
```

### Prebuilt binary (no toolchain required)

Grab the archive for your platform from the
[Releases page](https://github.com/bhantsi/tasmiyah-cli/releases),
verify the `.sha256`, extract, and drop `tasmiyah` on your `PATH`:

```bash
# Linux x86_64 — static musl build, works on any distro
curl -L https://github.com/bhantsi/tasmiyah-cli/releases/latest/download/tasmiyah-x86_64-unknown-linux-musl.tar.gz \
  | tar -xz
sudo install -m 755 tasmiyah /usr/local/bin/tasmiyah
```

Archives are published for:

| Platform | Targets |
|---|---|
| Linux | `x86_64-unknown-linux-gnu`, `x86_64-unknown-linux-musl`, `aarch64-unknown-linux-musl` |
| macOS | `aarch64-apple-darwin`, `x86_64-apple-darwin` *(both native)* |
| Windows | `x86_64-pc-windows-msvc` |

---

## 🚀 Usage

```bash
tasmiyah                              # default: Bismillah banner
tasmiyah --random                     # random phrase from the library
tasmiyah --list                       # list every phrase with its index and name
tasmiyah --phrase alhamdulillah       # pick a phrase by name (or index: -p 1)
tasmiyah --style classic              # the v0.1 unicode-box layout
tasmiyah --style minimal              # plain text — ideal for shell prompts
tasmiyah --theme ocean                # try a different palette
tasmiyah --no-color                   # disable ANSI colors
tasmiyah doctor                       # diagnose Arabic rendering / shell startup
tasmiyah --help                       # show every flag
```

Make it yours with `~/.config/tasmiyah/config.toml`:

```toml
style = "centered"
theme = "ocean"
phrase = "alhamdulillah"

[colors]
border = "#d4af37"
```

Greet every new terminal automatically. The **first interactive run**
adds a small managed block to your shell's startup file, so the next
terminal shows Bismillah with no further typing. You can also run it
explicitly (and pick a shell or rc file):

```bash
tasmiyah install          # detect zsh / bash / fish / PowerShell / Nushell
tasmiyah install --print  # show the snippet without writing anything
tasmiyah uninstall        # remove the managed block
```

The first-run setup is skipped in scripts/CI and when
`TASMIYAH_NO_AUTO_INSTALL` is set. Prefer editing the file yourself?
Add this line to `~/.bashrc`, `~/.zshrc`, etc.:

```bash
if [ -x "$HOME/.cargo/bin/tasmiyah" ]; then "$HOME/.cargo/bin/tasmiyah"
elif command -v tasmiyah >/dev/null 2>&1; then tasmiyah; fi
```

📖 **Full documentation:** see the [**User Guide**](docs/USER_GUIDE.md) for
the flag-by-flag reference, recipes, shell integration for every major
shell (bash, zsh, fish, PowerShell, Nushell), environment variables, the
full phrase library, and troubleshooting.

---

## ⬆️ Upgrade

`tasmiyah` prints a short footer once a new version lands on crates.io.
Upgrade through the same channel you installed from:

```bash
cargo install tasmiyah-cli                            # Cargo
brew update && brew upgrade bhantsi/tap/tasmiyah-cli  # Homebrew
```

For the prebuilt binary, re-download the latest archive — the install
command above also works as an upgrade (it overwrites in place).

Silence the update footer with `export NO_UPDATE_NOTIFIER=1`.

---

## 🛠️ Build from source

```bash
git clone https://github.com/bhantsi/tasmiyah-cli.git
cd tasmiyah-cli
cargo build --release
./target/release/tasmiyah
```

Run the test suite and lints:

```bash
cargo test                                  # unit + integration tests
cargo fmt --all -- --check                  # formatting
cargo clippy --all-targets -- -D warnings   # lints
```

---

## 🤝 Contributing

Issues and PRs are welcome — new phrases, bug reports, packaging help,
or new platform support. Please run `cargo fmt` and `cargo clippy`
before opening a PR; CI enforces both.

### Regenerating the Arabic art

The large Arabic in the `centered` style is braille-dot art generated ahead
of time from Noto Kufi Arabic Black (`assets/fonts/NotoKufiArabic-Black.ttf`,
SIL OFL 1.1 — see `assets/fonts/OFL.txt`). To add a phrase, add it to
`PHRASES` in `src/phrases.rs`, then regenerate and commit the result:

```bash
cargo run --features gen --bin gen -- art
```

This rewrites `src/banner/arabic_art.rs` and writes a preview to
`target/gen/art-preview.html`. The CI job `art-drift` fails if the
committed art is stale.

Maintainers: the release process is documented in
[docs/RELEASING.md](docs/RELEASING.md).

---

## 📜 License

[MIT](LICENSE) © [bhantsi](https://github.com/bhantsi)

May this small tool be a reminder to start every task with His name.
**Bismillāh.** 🌙
