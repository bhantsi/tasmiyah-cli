//! End-to-end tests for the `tasmiyah` binary.
//!
//! These run on every supported platform (Linux/macOS/Windows) under CI.
//! We deliberately avoid `assert_cmd` to keep the dev-dependency tree
//! tiny — `env!("CARGO_BIN_EXE_tasmiyah")` is the official Cargo-supplied
//! path to the compiled binary inside an integration test.

use std::fs;
use std::path::PathBuf;
use std::process::Command;

/// The binary isolated from the developer's environment, so tests are
/// hermetic however they are launched:
///
/// * terminal-identifying variables are scrubbed (BiDi detection),
/// * `TASMIYAH_STYLE` / `_THEME` / `_FONT` are removed,
/// * `TASMIYAH_CONFIG` points at a file that does not exist, so the
///   developer's real `tasmiyah/config.toml` is never read (an empty
///   value would be ignored and fall back to the platform path).
///
/// Callers' later `.env(..)` calls still win.
fn bin() -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_tasmiyah"));
    for k in [
        "VTE_VERSION",
        "KONSOLE_VERSION",
        "TERM_PROGRAM",
        "KITTY_WINDOW_ID",
        "ALACRITTY_WINDOW_ID",
        "ALACRITTY_SOCKET",
        "WT_SESSION",
        "TASMIYAH_STYLE",
        "TASMIYAH_THEME",
        "TASMIYAH_FONT",
        "TASMIYAH_COLS",
        "TASMIYAH_ROWS",
    ] {
        cmd.env_remove(k);
    }
    cmd.env("TERM", "xterm-256color");
    let no_config = std::env::temp_dir()
        .join(format!("tasmiyah-test-no-config-{}", std::process::id()))
        .join("config.toml");
    cmd.env("TASMIYAH_CONFIG", no_config);
    cmd
}

fn run(args: &[&str]) -> (String, String, i32) {
    run_with_env(args, &[])
}

fn run_with_env(args: &[&str], env: &[(&str, &str)]) -> (String, String, i32) {
    let mut cmd = bin();
    cmd.args(args)
        // Force the "no colors" code path so the output is deterministic
        // and identical across platforms regardless of TTY detection.
        .env("NO_COLOR", "1")
        // Suppress the crates.io update-check footer so tests stay
        // hermetic (no network, deterministic output).
        .env("NO_UPDATE_NOTIFIER", "1")
        // Isolate from ambient developer env; callers' overrides apply below.
        .env_remove("TASMIYAH_ROWS")
        .env_remove("TASMIYAH_COLS")
        .env_remove("TASMIYAH_PHRASE")
        .env_remove("TASMIYAH_ARABIC");
    for (k, v) in env {
        cmd.env(k, v);
    }
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    let stderr = String::from_utf8_lossy(&out.stderr).into_owned();
    let code = out.status.code().unwrap_or(-1);
    (stdout, stderr, code)
}

fn has_braille(s: &str) -> bool {
    s.chars().any(|c| ('\u{2801}'..='\u{28FF}').contains(&c))
}

fn display_width(line: &str) -> usize {
    unicode_width::UnicodeWidthStr::width(line)
}

#[test]
fn prints_default_basmala() {
    let (stdout, _stderr, code) = run(&[]);
    assert_eq!(code, 0, "default invocation must exit 0");
    assert!(
        has_braille(&stdout),
        "stdout missing braille Basmala:\n{stdout}"
    );
}

#[test]
fn classic_style_renders_a_box() {
    let (stdout, _stderr, code) = run(&["--style", "classic"]);
    assert_eq!(code, 0);
    // Classic style is the v0.1 unicode-box renderer; its border must
    // include the four box corners.
    assert!(
        stdout.contains("╔") && stdout.contains("╗"),
        "classic style missing top corners:\n{stdout}"
    );
    assert!(
        stdout.contains("╚") && stdout.contains("╝"),
        "classic style missing bottom corners:\n{stdout}"
    );
}

#[test]
fn centered_style_draws_braille_art() {
    let (stdout, _stderr, code) = run(&["--style", "centered"]);
    assert_eq!(code, 0);
    assert!(has_braille(&stdout), "braille art missing:\n{stdout}");
    assert!(
        !stdout.contains('█'),
        "old ASCII logo still present:\n{stdout}"
    );
}

#[test]
fn minimal_style_has_no_decoration() {
    let (stdout, _stderr, code) = run(&["--style", "minimal"]);
    assert_eq!(code, 0);
    // No box, no logo blocks, no padding.
    assert!(!stdout.contains('╔'));
    assert!(!stdout.contains('║'));
    assert!(!stdout.contains('█'));
    assert!(
        stdout.contains("بِسْمِ"),
        "minimal style missing Arabic phrase:\n{stdout}"
    );
}

#[test]
fn minimal_style_with_translation_has_three_lines() {
    let (stdout, _stderr, code) = run(&["--style", "minimal", "--translation"]);
    assert_eq!(code, 0);
    // Three content lines: arabic, translit, english. Each terminated
    // by `\n`, so splitting on `\n` and dropping the empty trailing
    // element yields exactly 3.
    let lines: Vec<&str> = stdout.split_inclusive('\n').collect();
    assert_eq!(
        lines.len(),
        3,
        "minimal --translation should produce 3 lines, got {}:\n{stdout}",
        lines.len()
    );
}

#[test]
fn translation_flag_adds_english() {
    let (stdout, _stderr, code) = run(&["--translation"]);
    assert_eq!(code, 0);
    assert!(
        stdout.contains("Bismill"),
        "transliteration missing:\n{stdout}"
    );
    assert!(
        stdout.contains("Merciful"),
        "english translation missing:\n{stdout}"
    );
}

#[test]
fn no_color_output_is_pure_text() {
    let (stdout, _stderr, code) = run(&["--no-color"]);
    assert_eq!(code, 0);
    // No ANSI escape (ESC = 0x1B) should ever be emitted in this mode.
    assert!(
        !stdout.contains('\u{1b}'),
        "--no-color output contained an ANSI escape:\n{:?}",
        stdout
    );
}

#[test]
fn random_flag_prints_a_known_phrase() {
    let (stdout, _stderr, code) = run(&["--random", "--translation"]);
    assert_eq!(code, 0);
    // Whatever phrase was picked, it must come from our curated set —
    // check that *some* known transliteration appears. Listing them all
    // here also guards against accidental phrase-table edits.
    let known = [
        "Bismill",
        "Alḥamdulillāh",
        "Subḥān",
        "Allāhu Akbar",
        "Mā shāʾ",
        "In shāʾ",
        "Astaghfirullāh",
        "Lā ilāha",
        "Ḥasbunā",
        "Lā ḥawla",
        "Rabbanā",
        "Allāhumma",
    ];
    assert!(
        known.iter().any(|k| stdout.contains(k)),
        "random output didn't contain any known phrase:\n{stdout}"
    );
}

#[test]
fn help_flag_works() {
    let (stdout, _stderr, code) = run(&["--help"]);
    assert_eq!(code, 0);
    assert!(stdout.to_lowercase().contains("usage"));
}

#[test]
fn version_flag_reports_cargo_version() {
    let (stdout, _stderr, code) = run(&["--version"]);
    assert_eq!(code, 0);
    assert!(stdout.contains(env!("CARGO_PKG_VERSION")));
}

#[test]
fn unknown_flag_is_rejected() {
    let (_stdout, _stderr, code) = run(&["--definitely-not-a-real-flag"]);
    assert_ne!(code, 0, "unknown flag must produce a non-zero exit code");
}

#[test]
fn font_env_var_is_accepted() {
    // Setting TASMIYAH_FONT must not crash the binary and must still
    // produce output containing the phrase.
    let (stdout, _stderr, code) =
        run_with_env(&["--style", "classic"], &[("TASMIYAH_FONT", "nerd")]);
    assert_eq!(code, 0);
    assert!(stdout.contains("بِسْمِ"));
}

#[test]
fn font_flag_overrides_env() {
    // Explicit --font standard must take precedence over the env var.
    let (stdout, _stderr, code) = run_with_env(
        &["--style", "classic", "--font", "standard"],
        &[("TASMIYAH_FONT", "nerd")],
    );
    assert_eq!(code, 0);
    assert!(stdout.contains("بِسْمِ"));
}

#[test]
fn narrow_terminal_falls_back_to_text_only() {
    // TASMIYAH_COLS below the smallest art width must drop the art and
    // still print the Arabic phrase — this is the phone/split-pane path.
    let (stdout, _stderr, code) =
        run_with_env(&["--style", "centered"], &[("TASMIYAH_COLS", "40")]);
    assert_eq!(code, 0);
    assert!(
        !has_braille(&stdout),
        "narrow terminal must skip the art:\n{stdout}"
    );
    assert!(
        stdout.contains("بِسْمِ"),
        "narrow terminal must still print the phrase:\n{stdout}"
    );
}

#[test]
fn wide_terminal_shows_braille_art() {
    let (stdout, _stderr, code) =
        run_with_env(&["--style", "centered"], &[("TASMIYAH_COLS", "120")]);
    assert_eq!(code, 0);
    assert!(
        has_braille(&stdout),
        "wide terminal should show art:\n{stdout}"
    );
    assert!(!stdout.contains('█'));
    assert!(
        !stdout.contains("بِسْمِ"),
        "plain Arabic line should be omitted when art is shown:\n{stdout}"
    );
}

/// Widest braille line, ignoring centering padding.
fn art_width(s: &str) -> usize {
    s.lines()
        .filter(|l| has_braille(l))
        .map(|l| display_width(l.trim()))
        .max()
        .unwrap_or(0)
}

#[test]
fn art_fits_exact_width() {
    let args = ["--style", "centered", "--phrase", "0"];
    let (big, _e, _c) = run_with_env(&args, &[("TASMIYAH_COLS", "400")]);
    let w = art_width(&big);
    assert!(w > 0, "{big}");
    let (out, _e, _c) = run_with_env(&args, &[("TASMIYAH_COLS", &w.to_string())]);
    assert!(has_braille(&out), "{out}");
    assert_eq!(art_width(&out), w, "{out}");
    assert!(out.lines().all(|l| display_width(l) <= w), "{out}");
    let (narrow, _e, _c) = run_with_env(&args, &[("TASMIYAH_COLS", &(w - 1).to_string())]);
    assert!(
        !has_braille(&narrow) || art_width(&narrow) < w,
        "largest art shown one column too narrow:\n{narrow}"
    );
}

#[test]
fn short_terminal_never_overflows() {
    let (out, _e, _c) = run_with_env(
        &["--style", "centered"],
        &[("TASMIYAH_ROWS", "10"), ("TASMIYAH_COLS", "200")],
    );
    // 5-row Basmala + gap + translit + English = 8, plus the prompt line = 9.
    assert!(has_braille(&out), "{out}");
    // pick_art reserves one line for the shell prompt.
    assert!(out.lines().count() <= 9, "{out}");
}

#[test]
fn every_phrase_gets_art_at_80_cols() {
    for i in 0..12 {
        let (out, _e, code) = run_with_env(
            &["--style", "centered", "--phrase", &i.to_string()],
            &[("TASMIYAH_COLS", "80")],
        );
        assert_eq!(code, 0);
        assert!(has_braille(&out), "phrase {i} has no art:\n{out}");
    }
}

#[test]
fn linux_16color_console_gets_plain_line() {
    let (out, _e, _c) = run_with_env(&["--style", "centered"], &[("TERM", "linux-16color")]);
    assert!(!has_braille(&out), "{out}");
}

#[test]
fn linux_console_gets_plain_line() {
    let (out, _e, _c) = run_with_env(&["--style", "centered"], &[("TERM", "linux")]);
    assert!(!has_braille(&out), "{out}");
    assert!(out.contains("بِسْمِ"), "{out}");
}

#[test]
fn no_color_art_has_no_escapes() {
    let (out, _e, _c) = run(&["--style", "centered", "--no-color"]);
    assert!(has_braille(&out));
    assert!(!out.contains('\x1b'));
}

#[test]
fn term_dumb_disables_color() {
    // TERM=dumb must force plain output even without --no-color.
    // (The test harness sets NO_COLOR=1 by default; here we clear it by
    // relying on TERM=dumb alone, then strip ANSI to double-check.)
    let mut cmd = bin();
    cmd.args(["--style", "minimal"])
        .env("TERM", "dumb")
        .env("NO_UPDATE_NOTIFIER", "1")
        .env_remove("NO_COLOR");
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    assert!(
        !stdout.contains('\u{1b}'),
        "TERM=dumb must suppress ANSI escapes:\n{:?}",
        stdout
    );
}

#[test]
fn theme_flag_is_accepted() {
    // Every built-in preset must be accepted by --theme.
    for preset in ["gold", "ocean", "rose", "mono"] {
        let (_stdout, _stderr, code) = run(&["--theme", preset, "--style", "minimal"]);
        assert_eq!(code, 0, "--theme {preset} must exit 0");
    }
}

#[test]
fn unknown_theme_is_rejected() {
    let (_stdout, _stderr, code) = run(&["--theme", "neon"]);
    assert_ne!(code, 0, "unknown --theme value must fail");
}

#[test]
fn style_env_var_selects_style() {
    // TASMIYAH_STYLE=classic must produce the unicode box without any flag.
    let (stdout, _stderr, code) = run_with_env(&[], &[("TASMIYAH_STYLE", "classic")]);
    assert_eq!(code, 0);
    assert!(
        stdout.contains('╔'),
        "TASMIYAH_STYLE=classic should render the box:\n{stdout}"
    );
}

#[test]
fn style_flag_beats_env_var() {
    // CLI flag must win over TASMIYAH_STYLE.
    let (stdout, _stderr, code) =
        run_with_env(&["--style", "minimal"], &[("TASMIYAH_STYLE", "classic")]);
    assert_eq!(code, 0);
    assert!(
        !stdout.contains('╔'),
        "--style minimal must override TASMIYAH_STYLE=classic:\n{stdout}"
    );
}

#[test]
fn config_file_is_used_when_no_flag_or_env() {
    // Point TASMIYAH_CONFIG at a temp file with a config that selects
    // the classic style; the binary should pick it up with no flags.
    let dir = std::env::temp_dir().join(format!("tasmiyah-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("config.toml"), "style = \"classic\"\n").unwrap();

    let mut cmd = bin();
    cmd.env("NO_COLOR", "1")
        .env("NO_UPDATE_NOTIFIER", "1")
        .env("TASMIYAH_CONFIG", dir.join("config.toml"))
        // Make sure the env var doesn't mask the config.
        .env_remove("TASMIYAH_STYLE")
        .env_remove("TASMIYAH_ARABIC")
        .env_remove("TASMIYAH_PHRASE");
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    let _ = std::fs::remove_dir_all(&dir);
    assert!(
        stdout.lines().any(|l| l.trim_start().starts_with('╔')),
        "config file style=classic should render the box:\n{stdout}"
    );
}

#[test]
fn malformed_config_does_not_crash() {
    let dir = std::env::temp_dir().join(format!("tasmiyah-bad-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("config.toml"), "style = [\n").unwrap();

    let mut cmd = bin();
    cmd.env("NO_COLOR", "1")
        .env("NO_UPDATE_NOTIFIER", "1")
        .env("TASMIYAH_CONFIG", dir.join("config.toml"))
        .env_remove("TASMIYAH_STYLE")
        .env_remove("TASMIYAH_ARABIC")
        .env_remove("TASMIYAH_PHRASE");
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(out.status.code(), Some(0));
    assert!(
        has_braille(&stdout),
        "malformed config must fall back to defaults:\n{stdout}"
    );
}

fn leading_blank_lines(s: &str) -> usize {
    s.lines().take_while(|l| l.trim().is_empty()).count()
}

#[test]
fn piped_centered_output_has_no_leading_blank_lines() {
    let (stdout, _e, code) = run(&["--style", "centered"]);
    assert_eq!(code, 0);
    assert_eq!(
        leading_blank_lines(&stdout),
        0,
        "piped output padded:\n{stdout}"
    );
}

#[test]
fn rows_env_var_still_centers_vertically() {
    // 120 cols picks the 99x8 art: 8 rows + gap 1 + translit + English = 11; (40 - 11) / 2 = 14
    let (stdout, _e, _c) = run_with_env(
        &["--style", "centered"],
        &[("TASMIYAH_ROWS", "40"), ("TASMIYAH_COLS", "120")],
    );
    assert_eq!(leading_blank_lines(&stdout), 14);
}

#[test]
fn rows_env_var_centers_with_translation() {
    // 8 art rows + gap 1 + translit + english = 11; (40 - 11) / 2 = 14
    let (stdout, _e, _c) = run_with_env(
        &["--style", "centered", "--translation"],
        &[("TASMIYAH_ROWS", "40"), ("TASMIYAH_COLS", "120")],
    );
    assert_eq!(leading_blank_lines(&stdout), 14);
}

#[test]
fn list_prints_every_phrase() {
    let (out, _e, code) = run(&["--list"]);
    assert_eq!(code, 0);
    assert_eq!(out.lines().count(), 12);
    assert!(out.lines().next().unwrap().contains("bismillah"));
    assert!(out.contains("salawat"));
}

#[test]
fn phrase_by_name_selects_it() {
    let (out, _e, code) = run(&["--style", "minimal", "--phrase", "alhamdulillah"]);
    assert_eq!(code, 0);
    assert!(out.contains("ٱلْحَمْدُ"));
}

#[test]
fn phrase_by_index_selects_it() {
    let (out, _e, _c) = run(&["--style", "minimal", "-p", "6"]);
    assert!(out.contains("أَسْتَغْفِرُ"));
}

#[test]
fn phrase_out_of_range_errors() {
    let (out, err, code) = run(&["--phrase", "99"]);
    assert_eq!(code, 2);
    assert!(out.is_empty());
    assert!(err.contains("--list"));
}

#[test]
fn unknown_phrase_errors() {
    let (_o, err, code) = run(&["--phrase", "banana"]);
    assert_eq!(code, 2);
    assert!(err.contains("unknown phrase 'banana'"));
}

#[test]
fn phrase_conflicts_with_random() {
    let (_o, _e, code) = run(&["--phrase", "0", "--random"]);
    assert_eq!(code, 2);
}

#[test]
fn phrase_env_selects_it() {
    let (out, _e, _c) = run_with_env(&["--style", "minimal"], &[("TASMIYAH_PHRASE", "inshallah")]);
    assert!(out.contains("إِنْ شَاءَ"));
}

#[test]
fn invalid_phrase_env_falls_back_to_default() {
    let (out, err, code) = run_with_env(&["--style", "minimal"], &[("TASMIYAH_PHRASE", "nope")]);
    assert_eq!(code, 0);
    assert!(out.contains("بِسْمِ"));
    assert!(err.is_empty());
}

fn run_with_config(
    name: &str,
    body: &str,
    args: &[&str],
    env: &[(&str, &str)],
) -> (String, String, i32) {
    let dir = std::env::temp_dir().join(format!("tasmiyah-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("config.toml"), body).unwrap();

    let mut cmd = bin();
    cmd.args(args)
        .env("NO_COLOR", "1")
        .env("NO_UPDATE_NOTIFIER", "1")
        .env("TASMIYAH_CONFIG", dir.join("config.toml"))
        .env_remove("TASMIYAH_STYLE")
        .env_remove("TASMIYAH_ARABIC")
        .env_remove("TASMIYAH_PHRASE");
    for (k, v) in env {
        cmd.env(k, v);
    }
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let _ = std::fs::remove_dir_all(&dir);
    (
        String::from_utf8_lossy(&out.stdout).into_owned(),
        String::from_utf8_lossy(&out.stderr).into_owned(),
        out.status.code().unwrap_or(-1),
    )
}

fn run_with_phrase_config(name: &str, args: &[&str]) -> String {
    run_with_config(name, "phrase = \"salawat\"\n", args, &[]).0
}

#[test]
fn config_phrase_is_used() {
    let out = run_with_phrase_config("phrase-cfg", &["--style", "minimal"]);
    assert!(out.contains("ٱللَّٰهُمَّ"), "config phrase ignored:\n{out}");
}

#[test]
fn random_flag_beats_config_phrase() {
    let any_other = (0..20).any(|_| {
        !run_with_phrase_config("phrase-rand", &["--random", "--style", "minimal"])
            .contains("ٱللَّٰهُمَّ")
    });
    assert!(any_other, "--random never overrode the config phrase");
}

#[test]
fn no_vcenter_flag_removes_top_padding() {
    let (out, _e, code) = run_with_env(
        &["--style", "centered", "--no-vcenter"],
        &[("TASMIYAH_ROWS", "40"), ("TASMIYAH_COLS", "120")],
    );
    assert_eq!(code, 0);
    assert!(has_braille(&out), "nothing rendered:\n{out}");
    assert_eq!(leading_blank_lines(&out), 0);
}

#[test]
fn config_vertical_center_false_removes_top_padding() {
    let dir = std::env::temp_dir().join(format!("tasmiyah-vcenter-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("config.toml"), "vertical_center = false\n").unwrap();

    let mut cmd = bin();
    cmd.args(["--style", "centered"])
        .env("NO_COLOR", "1")
        .env("NO_UPDATE_NOTIFIER", "1")
        .env("TASMIYAH_CONFIG", dir.join("config.toml"))
        .env("TASMIYAH_ROWS", "40")
        .env("TASMIYAH_COLS", "120")
        .env_remove("TASMIYAH_STYLE")
        .env_remove("TASMIYAH_ARABIC")
        .env_remove("TASMIYAH_PHRASE");
    let out = cmd.output().expect("failed to execute tasmiyah binary");
    let _ = std::fs::remove_dir_all(&dir);
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    assert!(has_braille(&stdout), "nothing rendered:\n{stdout}");
    assert_eq!(leading_blank_lines(&stdout), 0, "{stdout}");
}

#[test]
fn config_integer_phrase_is_accepted() {
    let (out, _e, code) =
        run_with_config("phrase-int", "phrase = 6\n", &["--style", "minimal"], &[]);
    assert_eq!(code, 0);
    assert!(out.contains("أَسْتَغْفِرُ"), "integer phrase ignored:\n{out}");
}

#[test]
fn env_phrase_beats_config_phrase() {
    let (out, _e, _c) = run_with_config(
        "phrase-envwins",
        "phrase = \"salawat\"\n",
        &["--style", "minimal"],
        &[("TASMIYAH_PHRASE", "inshallah")],
    );
    assert!(out.contains("إِنْ شَاءَ"), "env phrase did not win:\n{out}");
}

#[test]
fn invalid_config_phrase_is_ignored() {
    let (out, err, code) = run_with_config(
        "phrase-bad",
        "phrase = \"nope\"\n",
        &["--style", "minimal"],
        &[],
    );
    assert_eq!(code, 0);
    assert!(out.contains("بِسْمِ"));
    assert!(err.is_empty(), "{err}");
}

#[test]
fn doctor_runs_and_prints_all_sections() {
    let (out, _e, code) = run(&["doctor"]);
    assert_eq!(code, 0);
    for t in ["Locale:", "Terminal:", "Arabic font:", "Shell startup:"] {
        assert!(out.contains(t), "{t} missing:\n{out}");
    }
    assert!(!out.contains('\x1b'));
}

#[cfg(unix)]
#[test]
fn doctor_without_fontconfig_still_succeeds() {
    let empty = std::env::temp_dir().join(format!("tasmiyah-nopath-{}", std::process::id()));
    std::fs::create_dir_all(&empty).unwrap();
    let (out, _e, code) = run_with_env(&["doctor"], &[("PATH", empty.to_str().unwrap())]);
    let _ = std::fs::remove_dir_all(&empty);
    assert_eq!(code, 0);
    assert!(
        out.contains("fontconfig unavailable; font check skipped"),
        "{out}"
    );
}

#[test]
fn plain_invocation_still_prints_banner() {
    let (out, _e, _c) = run(&["--style", "minimal"]);
    assert!(out.contains("بِسْمِ"));
}

fn has_presentation_forms(s: &str) -> bool {
    s.chars().any(|c| ('\u{FE70}'..='\u{FEFC}').contains(&c))
}

#[test]
fn explicit_shaped_applies_when_piped() {
    let (out, _e, code) = run(&["--style", "minimal", "--arabic", "shaped"]);
    assert_eq!(code, 0);
    assert!(has_presentation_forms(&out), "{out}");
    assert!(!out.contains("بِسْمِ"));
}

#[test]
fn auto_is_native_when_piped_even_in_kitty() {
    let (out, _e, _c) = run_with_env(&["--style", "minimal"], &[("KITTY_WINDOW_ID", "1")]);
    assert!(out.contains("بِسْمِ"));
}

#[test]
fn classic_box_fits_shaped_line() {
    let (out, _e, _c) = run(&["--style", "classic", "--arabic", "shaped"]);
    let widths: std::collections::BTreeSet<usize> = out
        .lines()
        .map(unicode_width::UnicodeWidthStr::width)
        .collect();
    assert_eq!(widths.len(), 1, "box rows differ in width:\n{out}");
    assert!(has_presentation_forms(&out), "{out}");
}

#[test]
fn classic_box_rows_match_when_a_line_fills_the_box() {
    // At 60 cols with the Standard font, the Basmala's English line (58
    // wide) fills the box exactly; its row must not get extra padding that
    // breaks the border. (`--font standard`: Nerd Font slack widens the box.)
    let (out, _e, code) = run_with_env(
        &["--style", "classic", "--font", "standard"],
        &[("TASMIYAH_COLS", "60")],
    );
    assert_eq!(code, 0);
    let widths: std::collections::BTreeSet<usize> = out.lines().map(display_width).collect();
    assert_eq!(widths.len(), 1, "box rows differ in width:\n{out}");
    assert!(
        widths.iter().all(|&w| w <= 60),
        "box wider than terminal:\n{out}"
    );
}

#[test]
fn explicit_native_leaves_logical_text() {
    let (out, _e, _c) = run(&["--style", "minimal", "--arabic", "native"]);
    assert!(out.contains("بِسْمِ"));
}

#[test]
fn env_arabic_applies_and_cli_beats_it() {
    let (out, _e, _c) = run_with_env(&["--style", "minimal"], &[("TASMIYAH_ARABIC", "shaped")]);
    assert!(has_presentation_forms(&out), "{out}");
    let (out, _e, _c) = run_with_env(
        &["--style", "minimal", "--arabic", "native"],
        &[("TASMIYAH_ARABIC", "shaped")],
    );
    assert!(out.contains("بِسْمِ"));
}

#[test]
fn invalid_env_arabic_is_ignored() {
    let (out, err, code) = run_with_env(&["--style", "minimal"], &[("TASMIYAH_ARABIC", "bogus")]);
    assert_eq!(code, 0);
    assert!(out.contains("بِسْمِ"));
    assert!(err.is_empty(), "{err}");
}

#[test]
fn config_arabic_applies_and_env_beats_it() {
    let (out, _e, _c) = run_with_config(
        "arabic-cfg",
        "arabic = \"shaped\"\n",
        &["--style", "minimal"],
        &[],
    );
    assert!(has_presentation_forms(&out), "{out}");
    let (out, _e, _c) = run_with_config(
        "arabic-cfg-env",
        "arabic = \"shaped\"\n",
        &["--style", "minimal"],
        &[("TASMIYAH_ARABIC", "native")],
    );
    assert!(out.contains("بِسْمِ"));
}

#[test]
fn invalid_config_arabic_is_ignored() {
    let (out, err, code) = run_with_config(
        "arabic-bad",
        "arabic = \"sideways\"\n",
        &["--style", "minimal"],
        &[],
    );
    assert_eq!(code, 0);
    assert!(out.contains("بِسْمِ"));
    assert!(err.is_empty(), "{err}");
}

#[test]
fn doctor_missing_terminal_reports_shaped_when_forced() {
    let env = [("KITTY_WINDOW_ID", "1")];
    let (out, _e, _c) = run_with_env(&["--arabic", "shaped", "doctor"], &env);
    assert!(
        out.contains("using shaped Arabic (override with --arabic native)"),
        "{out}"
    );
    let (out, _e, _c) = run_with_env(&["--arabic", "native", "doctor"], &env);
    assert!(out.contains("try --arabic shaped"), "{out}");
}

#[test]
fn arabic_flag_accepted_after_doctor() {
    let (out, _e, code) = run_with_env(
        &["doctor", "--arabic", "native"],
        &[("KITTY_WINDOW_ID", "1")],
    );
    assert_eq!(code, 0);
    assert!(out.contains("try --arabic shaped"), "{out}");
}

const ENGLISH: &str = "In the name of Allah, the Most Gracious, the Most Merciful";

/// Assert the Basmala's transliteration line comes before its English line.
fn assert_translit_then_english(stdout: &str) {
    let lines: Vec<&str> = stdout.lines().collect();
    let t = lines
        .iter()
        .position(|l| l.contains("Bismillāh ir-Raḥmān ir-Raḥīm"))
        .unwrap_or_else(|| panic!("translit missing:\n{stdout}"));
    let e = lines
        .iter()
        .position(|l| l.contains(ENGLISH))
        .unwrap_or_else(|| panic!("english missing:\n{stdout}"));
    assert!(t < e, "translit must precede english:\n{stdout}");
}

#[test]
fn transliteration_and_english_show_by_default_centered() {
    let (stdout, _stderr, code) = run(&[]);
    assert_eq!(code, 0);
    assert_translit_then_english(&stdout);
}

#[test]
fn transliteration_and_english_show_by_default_classic() {
    let (stdout, _stderr, code) = run(&["--style", "classic"]);
    assert_eq!(code, 0);
    assert_translit_then_english(&stdout);
}

#[test]
fn translation_flag_is_a_no_op_in_centered_and_classic() {
    for style in ["centered", "classic"] {
        let (plain, _e, _c) = run(&["--style", style]);
        let (with_t, _e, _c) = run(&["--style", style, "-t"]);
        assert_eq!(plain, with_t, "-t changed --style {style} output");
    }
}

#[test]
fn minimal_default_is_arabic_only() {
    let (stdout, _stderr, code) = run(&["--style", "minimal"]);
    assert_eq!(code, 0);
    let n = stdout.lines().filter(|l| !l.trim().is_empty()).count();
    assert_eq!(n, 1, "minimal default should be 1 line:\n{stdout}");
}

// ---------------------------------------------------------------------------
// `install` / `uninstall` shell integration
// ---------------------------------------------------------------------------

const BLOCK_START: &str = "# >>> tasmiyah >>>";
const BLOCK_END: &str = "# <<< tasmiyah <<<";

fn temp_rc(tag: &str) -> PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!(
        "tasmiyah-test-{tag}-{}-{nanos}",
        std::process::id()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir.join(".zshrc")
}

#[test]
fn install_writes_managed_block_and_is_idempotent() {
    let rc = temp_rc("install");
    fs::write(&rc, "export EDITOR=vim\n").unwrap();
    let rc_arg = rc.to_str().unwrap();

    let (stdout, stderr, code) = run(&["install", "--shell", "zsh", "--rc", rc_arg]);
    assert_eq!(code, 0, "install failed: {stderr}");
    assert!(stdout.contains("installed"), "unexpected output: {stdout}");

    let contents = fs::read_to_string(&rc).unwrap();
    assert!(contents.starts_with("export EDITOR=vim\n"));
    assert_eq!(
        contents.matches(BLOCK_START).count(),
        1,
        "expected exactly one block:\n{contents}"
    );
    assert!(contents.contains(BLOCK_END));

    // Running it again must not duplicate the block.
    let (_stdout, _stderr, code) = run(&["install", "--shell", "zsh", "--rc", rc_arg]);
    assert_eq!(code, 0);
    let contents_again = fs::read_to_string(&rc).unwrap();
    assert_eq!(contents, contents_again, "install must be idempotent");
}

#[test]
fn install_with_rc_but_no_shell_infers_from_path() {
    let rc = temp_rc("infer");
    fs::write(&rc, "").unwrap();
    let (stdout, stderr, code) = run(&["install", "--rc", rc.to_str().unwrap()]);
    assert_eq!(code, 0, "install failed: {stderr}");
    assert!(stdout.contains("installed"));
    let contents = fs::read_to_string(&rc).unwrap();
    assert!(contents.contains("command -v tasmiyah"), "{contents}");
}

#[test]
fn install_print_writes_nothing() {
    let (stdout, _stderr, code) = run(&["install", "--shell", "fish", "--print"]);
    assert_eq!(code, 0);
    assert!(stdout.contains(BLOCK_START));
    assert!(stdout.contains("status is-interactive"));
    assert!(stdout.contains(BLOCK_END));
}

#[test]
fn install_dry_run_does_not_touch_the_file() {
    let rc = temp_rc("dry-run");
    fs::write(&rc, "keep me\n").unwrap();
    let (stdout, _stderr, code) = run(&[
        "install",
        "--shell",
        "zsh",
        "--rc",
        rc.to_str().unwrap(),
        "--dry-run",
    ]);
    assert_eq!(code, 0);
    assert!(stdout.contains("would add"));
    assert_eq!(fs::read_to_string(&rc).unwrap(), "keep me\n");
}

#[test]
fn uninstall_removes_only_the_managed_block() {
    let rc = temp_rc("uninstall");
    let original = "export EDITOR=vim\n";
    fs::write(&rc, original).unwrap();
    let rc_arg = rc.to_str().unwrap();

    let (_stdout, _stderr, code) = run(&["install", "--shell", "zsh", "--rc", rc_arg]);
    assert_eq!(code, 0);

    let (stdout, stderr, code) = run(&["uninstall", "--shell", "zsh", "--rc", rc_arg]);
    assert_eq!(code, 0, "uninstall failed: {stderr}");
    assert!(stdout.contains("removed"), "unexpected output: {stdout}");
    assert_eq!(fs::read_to_string(&rc).unwrap(), original);

    // A second uninstall is a harmless no-op.
    let (_stdout, _stderr, code) = run(&["uninstall", "--shell", "zsh", "--rc", rc_arg]);
    assert_eq!(code, 0);
}

#[test]
fn uninstall_without_a_block_succeeds() {
    let rc = temp_rc("uninstall-none");
    fs::write(&rc, "echo hi\n").unwrap();
    let (stdout, _stderr, code) =
        run(&["uninstall", "--shell", "zsh", "--rc", rc.to_str().unwrap()]);
    assert_eq!(code, 0);
    assert!(stdout.contains("no shell greeting block"));
    assert_eq!(fs::read_to_string(&rc).unwrap(), "echo hi\n");
}
