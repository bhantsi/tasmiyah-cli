// What the "Make it yours" panel shows. Every command is copied verbatim
// from README.md / docs/USER_GUIDE.md so the page never drifts from the docs.
import { DEFAULT_STATE, type DemoState } from '../demo/command';
import type { PhraseMeta } from '../demo/phrases';

export type Os = 'macos' | 'linux' | 'windows';
export type Shell = 'bash' | 'zsh' | 'fish' | 'powershell' | 'nushell';
export type InstallStep = { title: string; code?: string; links?: { href: string; text: string }[]; notes?: string[] };

export const OSES: { id: Os; label: string }[] = [
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Linux' },
  { id: 'windows', label: 'Windows' },
];
export const SHELLS: { id: Shell; label: string }[] = [
  { id: 'bash', label: 'bash' },
  { id: 'zsh', label: 'zsh' },
  { id: 'fish', label: 'fish' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'nushell', label: 'Nushell' },
];

const LATEST_RELEASE = 'https://github.com/bhantsi/tasmiyah-cli/releases/latest';
const RELEASES = `${LATEST_RELEASE}/download`;

export function detectOs(userAgent: string): Os {
  if (/Windows/i.test(userAgent)) return 'windows';
  if (/Mac OS X|Macintosh|iPhone|iPad/i.test(userAgent)) return 'macos';
  return 'linux';
}

const CARGO: InstallStep = { title: 'If you have Rust', code: 'cargo install tasmiyah-cli' };
const BREW: InstallStep = { title: 'Homebrew', code: 'brew install bhantsi/tap/tasmiyah-cli' };

export function installSteps(os: Os): InstallStep[] {
  switch (os) {
    case 'macos':
      return [BREW, CARGO];
    case 'linux':
      return [
        {
          title: 'Prebuilt binary (Linux x86_64)',
          code: `curl -L ${RELEASES}/tasmiyah-x86_64-unknown-linux-musl.tar.gz \\\n  | tar -xz\nsudo install -m 755 tasmiyah /usr/local/bin/tasmiyah`,
          links: [{ href: LATEST_RELEASE, text: 'ARM64 or another architecture? Pick your archive from the latest release' }],
        },
        BREW,
        CARGO,
      ];
    case 'windows':
      return [
        {
          title: 'Download for Windows',
          links: [{ href: `${RELEASES}/tasmiyah-x86_64-pc-windows-msvc.zip`, text: 'Download tasmiyah for Windows (.zip)' }],
          notes: [
            'Extract the zip.',
            'Move tasmiyah.exe to a folder such as %USERPROFILE%\\bin.',
            'Add that folder to your PATH.',
          ],
        },
        CARGO,
      ];
  }
}

const POSIX_RC =
  'if [ -x "$HOME/.cargo/bin/tasmiyah" ]; then "$HOME/.cargo/bin/tasmiyah"\nelif command -v tasmiyah >/dev/null 2>&1; then tasmiyah; fi';

export function rcSnippet(shell: Shell): { file: string; code: string; note?: string } {
  switch (shell) {
    case 'bash':
      return { file: '~/.bashrc', code: POSIX_RC };
    case 'zsh':
      return { file: '~/.zshrc', code: POSIX_RC };
    case 'fish':
      return { file: '~/.config/fish/config.fish', code: 'if type -q tasmiyah\n    tasmiyah\nend' };
    case 'powershell':
      return { file: '$PROFILE', code: 'if (Get-Command tasmiyah -ErrorAction SilentlyContinue) {\n    tasmiyah\n}' };
    case 'nushell':
      // Nushell's config location differs per OS; it reports its own.
      return {
        file: '$nu.config-path',
        code: 'if (which tasmiyah | is-not-empty) { tasmiyah }',
        note: 'Run $nu.config-path in Nushell to see where that file is on your system.',
      };
  }
}

export function defaultShell(os: Os): Shell {
  return os === 'macos' ? 'zsh' : os === 'windows' ? 'powershell' : 'bash';
}

export function configPath(os: Os): string {
  switch (os) {
    case 'linux':
      return '~/.config/tasmiyah/config.toml';
    case 'macos':
      return '~/Library/Application Support/tasmiyah/config.toml';
    case 'windows':
      return '%APPDATA%\\tasmiyah\\config.toml';
  }
}

/** Only the keys that differ from the defaults; '' when there are none. */
export function configToml(state: DemoState, phrases: PhraseMeta[]): string {
  const lines: string[] = [];
  if (state.style !== DEFAULT_STATE.style) lines.push(`style = "${state.style}"`);
  if (state.theme !== DEFAULT_STATE.theme) lines.push(`theme = "${state.theme}"`);
  if (state.phrase !== DEFAULT_STATE.phrase) lines.push(`phrase = "${phrases[state.phrase].slug}"`);
  if (state.style === 'minimal' && state.translation) lines.push('translation = true');
  return lines.map((l) => `${l}\n`).join('');
}

/** The single short command for the hero; full options live in the panel. */
export function heroCommand(os: Os): string {
  return os === 'macos' ? BREW.code! : CARGO.code!;
}
