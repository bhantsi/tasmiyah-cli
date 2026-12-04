//! Shell startup integration for `tasmiyah install` / `tasmiyah uninstall`.
//!
//! Installing writes a small, clearly-marked block to the user's shell rc
//! file so the greeting appears in every new terminal, with no extra
//! typing. The block is idempotent: running `install` twice never adds a
//! second copy, and `uninstall` removes exactly the managed block while
//! leaving the rest of the file untouched.
//!
//! The first interactive `tasmiyah` run also calls [`auto_install`] so a
//! fresh `cargo install` / `brew install` starts greeting on the next
//! terminal without any follow-up command. Opt out with
//! `TASMIYAH_NO_AUTO_INSTALL=1` (or just run `tasmiyah uninstall`).

use std::env;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use crate::cli::ShellKind;

/// Opening marker of the managed block. Kept stable: `uninstall` finds
/// the block by these exact lines.
pub const BLOCK_START: &str = "# >>> tasmiyah >>>";
/// Closing marker of the managed block.
pub const BLOCK_END: &str = "# <<< tasmiyah <<<";

const POSIX_SNIPPET: &str = r#"# >>> tasmiyah >>>
# Greet every new shell with Bismillah. Added by `tasmiyah install`;
# remove with `tasmiyah uninstall`.
if [ -t 1 ]; then
  if [ -x "$HOME/.cargo/bin/tasmiyah" ]; then
    "$HOME/.cargo/bin/tasmiyah"
  elif command -v tasmiyah >/dev/null 2>&1; then
    tasmiyah
  fi
fi
# <<< tasmiyah <<<
"#;

const FISH_SNIPPET: &str = r#"# >>> tasmiyah >>>
# Greet every new shell with Bismillah. Added by `tasmiyah install`;
# remove with `tasmiyah uninstall`.
if status is-interactive
    if test -x "$HOME/.cargo/bin/tasmiyah"
        "$HOME/.cargo/bin/tasmiyah"
    else if type -q tasmiyah
        tasmiyah
    end
end
# <<< tasmiyah <<<
"#;

const POWERSHELL_SNIPPET: &str = r#"# >>> tasmiyah >>>
# Greet every new shell with Bismillah. Added by `tasmiyah install`;
# remove with `tasmiyah uninstall`.
if (Get-Command tasmiyah -ErrorAction SilentlyContinue) {
    tasmiyah
}
# <<< tasmiyah <<<
"#;

const NUSHELL_SNIPPET: &str = r#"# >>> tasmiyah >>>
# Greet every new shell with Bismillah. Added by `tasmiyah install`;
# remove with `tasmiyah uninstall`.
if (which tasmiyah | is-not-empty) { tasmiyah }
# <<< tasmiyah <<<
"#;

/// The exact block written for a given shell, including both markers and
/// a trailing newline.
pub fn snippet(shell: ShellKind) -> &'static str {
    match shell {
        ShellKind::Bash | ShellKind::Zsh => POSIX_SNIPPET,
        ShellKind::Fish => FISH_SNIPPET,
        ShellKind::Powershell => POWERSHELL_SNIPPET,
        ShellKind::Nushell => NUSHELL_SNIPPET,
    }
}

/// True when `contents` already contains our managed block.
pub fn is_installed(contents: &str) -> bool {
    contents.contains(BLOCK_START) && contents.contains(BLOCK_END)
}

/// Append the managed block, separated from existing content by one blank
/// line. Returns `contents` unchanged when the block is already present.
pub fn with_block(contents: &str, shell: ShellKind) -> String {
    if is_installed(contents) {
        return contents.to_string();
    }
    let mut out = String::with_capacity(contents.len() + snippet(shell).len() + 2);
    out.push_str(contents);
    if !contents.is_empty() {
        if !contents.ends_with('\n') {
            out.push('\n');
        }
        if !contents.ends_with("\n\n") {
            out.push('\n');
        }
    }
    out.push_str(snippet(shell));
    out
}

/// Remove the managed block, if present, including the blank separator
/// line that [`with_block`] added. Returns `None` when there is no block.
pub fn without_block(contents: &str) -> Option<String> {
    let start = contents.find(BLOCK_START)?;
    // Only treat a marker at the beginning of a line as ours.
    if start > 0 && !contents[..start].ends_with('\n') {
        return None;
    }
    let end_marker = contents[start..].find(BLOCK_END)? + start;
    let mut end = end_marker + BLOCK_END.len();
    // Consume the rest of the closing marker's line, then its newline.
    while matches!(
        contents.as_bytes().get(end).copied(),
        Some(b' ' | b'\t' | b'\r')
    ) {
        end += 1;
    }
    if contents.as_bytes().get(end) == Some(&b'\n') {
        end += 1;
    }
    // Drop the single blank line the installer inserted before the block.
    let mut begin = start;
    if begin >= 2 && &contents[begin - 2..begin] == "\n\n" {
        begin -= 1;
    }
    Some(format!("{}{}", &contents[..begin], &contents[end..]))
}

/// Best-effort shell detection from `$SHELL` (and, on Windows, from the
/// absence of a POSIX shell).
pub fn detect_shell() -> Option<ShellKind> {
    if let Some(raw) = env::var_os("SHELL").filter(|s| !s.is_empty()) {
        let path = PathBuf::from(raw);
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .trim_start_matches('-')
            .to_ascii_lowercase();
        return match name.as_str() {
            "bash" => Some(ShellKind::Bash),
            "zsh" => Some(ShellKind::Zsh),
            "fish" => Some(ShellKind::Fish),
            "nu" | "nushell" => Some(ShellKind::Nushell),
            "pwsh" | "powershell" => Some(ShellKind::Powershell),
            _ => None,
        };
    }
    if cfg!(windows) {
        Some(ShellKind::Powershell)
    } else {
        None
    }
}

/// Guess the shell from an explicit `--rc` path (e.g. a fish config path).
fn shell_from_path(path: &Path) -> Option<ShellKind> {
    let p = path.to_string_lossy().to_ascii_lowercase();
    if p.ends_with(".zshrc") || p.ends_with("/.zsh_env") || p.contains("/zsh/") {
        Some(ShellKind::Zsh)
    } else if p.ends_with(".bashrc") || p.ends_with(".bash_profile") || p.contains("/bash/") {
        Some(ShellKind::Bash)
    } else if p.contains("fish") {
        Some(ShellKind::Fish)
    } else if p.ends_with(".ps1") {
        Some(ShellKind::Powershell)
    } else if p.ends_with(".nu") || p.contains("nushell") {
        Some(ShellKind::Nushell)
    } else {
        None
    }
}

/// Default rc file for a shell, following the usual conventions (and
/// `$ZDOTDIR` for zsh).
pub fn rc_path(shell: ShellKind) -> Option<PathBuf> {
    match shell {
        ShellKind::Zsh => {
            let dir = env::var_os("ZDOTDIR")
                .filter(|s| !s.is_empty())
                .map(PathBuf::from)
                .or_else(dirs::home_dir)?;
            Some(dir.join(".zshrc"))
        }
        ShellKind::Bash => {
            let home = dirs::home_dir()?;
            // macOS terminals start login shells, which read the profile
            // file; Linux terminals read .bashrc for interactive shells.
            // Follow an existing .bashrc on macOS when there is one.
            if cfg!(target_os = "macos") {
                let profile = home.join(".bash_profile");
                let bashrc = home.join(".bashrc");
                if profile.exists() || !bashrc.exists() {
                    Some(profile)
                } else {
                    Some(bashrc)
                }
            } else {
                Some(home.join(".bashrc"))
            }
        }
        ShellKind::Fish => Some(dirs::config_dir()?.join("fish").join("config.fish")),
        ShellKind::Powershell => {
            if cfg!(windows) {
                Some(
                    dirs::document_dir()?
                        .join("PowerShell")
                        .join("Microsoft.PowerShell_profile.ps1"),
                )
            } else {
                Some(dirs::config_dir()?.join("powershell").join("profile.ps1"))
            }
        }
        ShellKind::Nushell => Some(dirs::config_dir()?.join("nushell").join("config.nu")),
    }
}

fn read_rc(path: &Path) -> io::Result<(String, bool)> {
    match fs::read(path) {
        Ok(bytes) => String::from_utf8(bytes)
            .map(|s| (s, true))
            .map_err(|_| invalid_data(format!("{} is not valid UTF-8", path.display()))),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok((String::new(), false)),
        Err(e) => Err(e),
    }
}

fn write_rc(path: &Path, contents: &str) -> io::Result<()> {
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, contents)
}

fn invalid_data(msg: String) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, msg)
}

/// True when the file already runs `tasmiyah` from a hand-written line
/// (the pre-`install` documented snippet). Used only by [`auto_install`]
/// so upgrading users don't get a second greeting; an explicit
/// `tasmiyah install` still adds the managed block.
fn has_manual_hook(contents: &str) -> bool {
    contents.lines().any(|line| {
        let t = line.trim();
        !t.starts_with('#') && t.contains("tasmiyah")
    })
}

fn missing_shell() -> io::Error {
    io::Error::new(
        io::ErrorKind::InvalidInput,
        "could not detect your shell; rerun with --shell zsh|bash|fish|powershell|nushell",
    )
}

fn resolve(shell: Option<ShellKind>, rc: Option<&Path>) -> io::Result<(ShellKind, PathBuf)> {
    let shell = shell
        .or_else(|| rc.and_then(shell_from_path))
        .or_else(detect_shell)
        .ok_or_else(missing_shell)?;
    let path = rc
        .map(Path::to_path_buf)
        .or_else(|| rc_path(shell))
        .ok_or_else(missing_shell)?;
    Ok((shell, path))
}

/// Handle `tasmiyah install`.
pub fn run_install<W: Write>(
    out: &mut W,
    shell: Option<ShellKind>,
    rc: Option<&Path>,
    print: bool,
    dry_run: bool,
) -> io::Result<()> {
    let (shell, path) = resolve(shell, rc)?;

    if print {
        out.write_all(snippet(shell).as_bytes())?;
        return Ok(());
    }

    let (contents, existed) = read_rc(&path)?;
    if is_installed(&contents) {
        writeln!(
            out,
            "tasmiyah: greeting already installed in {}",
            path.display()
        )?;
        return Ok(());
    }

    let updated = with_block(&contents, shell);
    if dry_run {
        writeln!(out, "tasmiyah: would add this to {}:\n", path.display())?;
        out.write_all(snippet(shell).as_bytes())?;
        return Ok(());
    }

    write_rc(&path, &updated)?;
    writeln!(
        out,
        "tasmiyah: greeting {} in {}",
        if existed {
            "installed"
        } else {
            "installed (new file)"
        },
        path.display()
    )?;
    writeln!(out, "  Open a new terminal to see it, or run: exec $SHELL")?;
    Ok(())
}

/// Handle `tasmiyah uninstall`.
pub fn run_uninstall<W: Write>(
    out: &mut W,
    shell: Option<ShellKind>,
    rc: Option<&Path>,
) -> io::Result<()> {
    let (_shell, path) = resolve(shell, rc)?;
    let (contents, existed) = read_rc(&path)?;
    if !existed {
        writeln!(
            out,
            "tasmiyah: nothing to remove ({} does not exist)",
            path.display()
        )?;
        return Ok(());
    }
    match without_block(&contents) {
        Some(updated) => {
            write_rc(&path, &updated)?;
            writeln!(out, "tasmiyah: greeting removed from {}", path.display())?;
        }
        None => {
            writeln!(
                out,
                "tasmiyah: no shell greeting block found in {}",
                path.display()
            )?;
        }
    }
    Ok(())
}

/// Add the shell hook on the first interactive run, so a freshly
/// installed binary greets the next terminal without any setup command.
///
/// Returns the rc path that was modified, or `None` when no change was
/// needed (already installed, unsupported shell, `CI`, or
/// `TASMIYAH_NO_AUTO_INSTALL`).
pub fn auto_install() -> Option<PathBuf> {
    if env::var_os("TASMIYAH_NO_AUTO_INSTALL").is_some() || env::var_os("CI").is_some() {
        return None;
    }
    if env::var_os("TERM").is_some_and(|t| t.to_str() == Some("dumb")) {
        return None;
    }

    let shell = detect_shell()?;
    let path = rc_path(shell)?;
    let (contents, _) = read_rc(&path).ok()?;
    if is_installed(&contents) || has_manual_hook(&contents) {
        return None;
    }
    let updated = with_block(&contents, shell);
    write_rc(&path, &updated).ok()?;
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn block_is_added_once() {
        let once = with_block("export EDITOR=vim\n", ShellKind::Zsh);
        assert!(is_installed(&once));
        let twice = with_block(&once, ShellKind::Zsh);
        assert_eq!(once, twice, "install must be idempotent");
        assert!(once.starts_with("export EDITOR=vim\n"));
    }

    #[test]
    fn block_is_removed_cleanly() {
        let original = "export EDITOR=vim\n";
        let installed = with_block(original, ShellKind::Bash);
        let restored = without_block(&installed).expect("block should be found");
        assert_eq!(restored, original);
    }

    #[test]
    fn install_into_empty_file() {
        let installed = with_block("", ShellKind::Fish);
        assert!(installed.starts_with(BLOCK_START));
        assert_eq!(without_block(&installed).as_deref(), Some(""));
    }

    #[test]
    fn removal_without_block_is_none() {
        assert!(without_block("echo hello\n").is_none());
    }

    #[test]
    fn every_shell_snippet_carries_both_markers() {
        for shell in [
            ShellKind::Bash,
            ShellKind::Zsh,
            ShellKind::Fish,
            ShellKind::Powershell,
            ShellKind::Nushell,
        ] {
            let s = snippet(shell);
            assert!(s.contains(BLOCK_START));
            assert!(s.contains(BLOCK_END));
            assert!(s.ends_with('\n'));
            assert!(s.contains("tasmiyah"));
        }
    }

    #[test]
    fn manual_hook_counts_as_configured() {
        assert!(has_manual_hook(
            "if [ -x \"$HOME/.cargo/bin/tasmiyah\" ]; then \"$HOME/.cargo/bin/tasmiyah\"; fi\n"
        ));
        assert!(has_manual_hook("if type -q tasmiyah\n    tasmiyah\nend\n"));
        assert!(!has_manual_hook("# >>> tasmiyah >>>\n"));
        assert!(!has_manual_hook("export EDITOR=vim\n"));
    }

    #[test]
    fn shell_is_inferred_from_rc_path() {
        assert_eq!(
            shell_from_path(Path::new("/home/a/.config/fish/config.fish")),
            Some(ShellKind::Fish)
        );
        assert_eq!(
            shell_from_path(Path::new("/home/a/.zshrc")),
            Some(ShellKind::Zsh)
        );
        assert_eq!(
            shell_from_path(Path::new(
                "C:/Users/a/Documents/PowerShell/Microsoft.PowerShell_profile.ps1"
            )),
            Some(ShellKind::Powershell)
        );
    }
}
