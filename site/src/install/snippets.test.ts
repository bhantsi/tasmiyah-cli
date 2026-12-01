import { describe, expect, it } from 'vitest';
import { configPath, configToml, defaultShell, detectOs, heroCommand, installSteps, rcSnippet } from './snippets';
import { DEFAULT_STATE } from '../demo/command';
import { P } from '../test/fixtures';

describe('detectOs', () => {
  it('macOS', () => expect(detectOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('macos'));
  it('Windows', () => expect(detectOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows'));
  it('Linux', () => expect(detectOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux'));
  it('defaults to Linux', () => expect(detectOs('')).toBe('linux'));
  it('iPhone counts as macOS (Homebrew instructions)', () =>
    expect(detectOs('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('macos'));
});

describe('installSteps (verbatim from README)', () => {
  it('macOS leads with Homebrew', () => expect(installSteps('macos')[0].code).toBe('brew install bhantsi/tap/tasmiyah-cli'));
  it('Linux offers the static musl build', () =>
    expect(installSteps('linux').map((s) => s.code).join('\n')).toContain(
      'curl -L https://github.com/bhantsi/tasmiyah-cli/releases/latest/download/tasmiyah-x86_64-unknown-linux-musl.tar.gz \\\n  | tar -xz\nsudo install -m 755 tasmiyah /usr/local/bin/tasmiyah',
    ));
  it('the Linux prebuilt is labelled x86_64 and points other architectures at the releases', () => {
    const step = installSteps('linux')[0];
    expect(step.title).toBe('Prebuilt binary (Linux x86_64)');
    expect(step.links).toEqual([{ href: 'https://github.com/bhantsi/tasmiyah-cli/releases/latest', text: 'ARM64 or another architecture? Pick your archive from the latest release' }]);
  });
  it('Windows links the release zip', () =>
    expect(installSteps('windows')[0].links?.[0].href).toBe(
      'https://github.com/bhantsi/tasmiyah-cli/releases/latest/download/tasmiyah-x86_64-pc-windows-msvc.zip',
    ));
  it('every OS ends with cargo', () => {
    for (const os of ['macos', 'linux', 'windows'] as const)
      expect(installSteps(os).at(-1)).toMatchObject({ title: 'If you have Rust', code: 'cargo install tasmiyah-cli' });
  });
});

describe('rcSnippet (verbatim from USER_GUIDE § Shell Integration)', () => {
  it('fish', () => expect(rcSnippet('fish')).toEqual({ file: '~/.config/fish/config.fish', code: 'if type -q tasmiyah\n    tasmiyah\nend' }));
  it('zsh', () =>
    expect(rcSnippet('zsh')).toEqual({
      file: '~/.zshrc',
      code: 'if [ -x "$HOME/.cargo/bin/tasmiyah" ]; then "$HOME/.cargo/bin/tasmiyah"\nelif command -v tasmiyah >/dev/null 2>&1; then tasmiyah; fi',
    }));
  it('powershell', () =>
    expect(rcSnippet('powershell')).toEqual({ file: '$PROFILE', code: 'if (Get-Command tasmiyah -ErrorAction SilentlyContinue) {\n    tasmiyah\n}' }));
  it('nushell', () => expect(rcSnippet('nushell').code).toBe('if (which tasmiyah | is-not-empty) { tasmiyah }'));
  it('nushell points at $nu.config-path, which differs per OS', () => {
    expect(rcSnippet('nushell').file).toBe('$nu.config-path');
    expect(rcSnippet('nushell').note).toBe('Run $nu.config-path in Nushell to see where that file is on your system.');
  });
  it('default shell per OS', () => {
    expect(defaultShell('macos')).toBe('zsh');
    expect(defaultShell('linux')).toBe('bash');
    expect(defaultShell('windows')).toBe('powershell');
  });
});

describe('configToml', () => {
  it('is empty for the defaults', () => expect(configToml(DEFAULT_STATE, P)).toBe(''));
  it('emits only non-default keys, in order', () =>
    expect(configToml({ phrase: 1, style: 'classic', theme: 'ocean', translation: false }, P)).toBe(
      'style = "classic"\ntheme = "ocean"\nphrase = "alhamdulillah"\n',
    ));
  it('translation only counts for minimal', () => {
    expect(configToml({ ...DEFAULT_STATE, style: 'minimal', translation: true }, P)).toBe('style = "minimal"\ntranslation = true\n');
    expect(configToml({ ...DEFAULT_STATE, translation: true }, P)).toBe('');
  });
  it('config file location per OS', () => {
    expect(configPath('linux')).toBe('~/.config/tasmiyah/config.toml');
    expect(configPath('macos')).toBe('~/Library/Application Support/tasmiyah/config.toml');
    expect(configPath('windows')).toBe('%APPDATA%\\tasmiyah\\config.toml');
  });
});

describe('heroCommand', () => {
  it('Homebrew on macOS', () => expect(heroCommand('macos')).toBe('brew install bhantsi/tap/tasmiyah-cli'));
  it('cargo elsewhere (one short line)', () => {
    expect(heroCommand('linux')).toBe('cargo install tasmiyah-cli');
    expect(heroCommand('windows')).toBe('cargo install tasmiyah-cli');
  });
});
