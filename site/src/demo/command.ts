// Turns a line typed into the demo terminal into something the demo can
// show, and turns the controls' state back into the command line they stand
// for. Pure: no DOM, no data loading.
import { findPhrase, type PhraseMeta } from './phrases';

export type Style = 'centered' | 'classic' | 'minimal';
export type Theme = 'gold' | 'ocean' | 'rose' | 'mono';
export type DemoState = { phrase: number; style: Style; theme: Theme; translation: boolean };

export type Parsed =
  | { kind: 'run'; state: DemoState; random: boolean; noColor: boolean }
  | { kind: 'list' | 'help' | 'version'; noColor: boolean }
  | { kind: 'doctor' }
  | { kind: 'clear' }
  | { kind: 'empty' }
  | { kind: 'demo-error'; message: string };

export const STYLES: readonly Style[] = ['centered', 'classic', 'minimal'];
export const THEMES: readonly Theme[] = ['gold', 'ocean', 'rose', 'mono'];
export const DEFAULT_STATE: DemoState = { phrase: 0, style: 'centered', theme: 'gold', translation: false };

const demo = (message: string): Parsed => ({ kind: 'demo-error', message: `demo: ${message}` });
const needsInstall = (word: string): Parsed => demo(`\`${word}\` works once you install tasmiyah`);
const notAnOption = (word: string): Parsed => demo(`tasmiyah doesn't take \`${word}\` — try \`tasmiyah --help\``);
/** Real CLI options the demo can't show (they depend on your terminal or fonts). */
const REAL_ONLY = new Set(['--font', '-f', '--arabic', '--no-vcenter']);
const unknown = (word: string): Parsed => (REAL_ONLY.has(word) ? needsInstall(word) : notAnOption(word));
const STYLE_HELP = demo('--style takes centered, classic or minimal');
const THEME_HELP = demo('--theme takes gold, ocean, rose or mono');

/**
 * Split like a POSIX shell: whitespace, '…' and "…" quoting, and backslash
 * escapes (outside quotes, and before $ ` " \\ inside double quotes; single
 * quotes keep backslashes literal). Null on an open quote.
 */
function tokenize(line: string): string[] | null {
  const out: string[] = [];
  let cur = '';
  let inWord = false;
  let quote: '"' | "'" | null = null;
  const chars = [...line];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (ch === '\\' && quote !== "'" && next !== undefined && (quote === null || '$`"\\'.includes(next))) {
      cur += next;
      inWord = true;
      i++;
    } else if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      inWord = true;
    } else if (/\s/.test(ch)) {
      if (inWord) out.push(cur);
      cur = '';
      inWord = false;
    } else {
      cur += ch;
      inWord = true;
    }
  }
  if (quote) return null;
  if (inWord) out.push(cur);
  return out;
}

type Flags = {
  phrase?: string; style?: string; theme?: string;
  random: boolean; noColor: boolean; translation: boolean;
  list: boolean; help: boolean; version: boolean; doctor: boolean;
};

const LONG_BOOL: Record<string, keyof Flags> = {
  '--no-color': 'noColor', '--translation': 'translation', '--random': 'random',
  '--list': 'list', '--help': 'help', '--version': 'version',
};
const SHORT_BOOL: Record<string, keyof Flags> = {
  n: 'noColor', t: 'translation', r: 'random', l: 'list', h: 'help', V: 'version',
};
const LONG_VALUE: Record<string, 'phrase' | 'style' | 'theme'> = {
  '--phrase': 'phrase', '--style': 'style', '--theme': 'theme',
};
const SHORT_VALUE: Record<string, 'phrase' | 'style'> = { p: 'phrase', s: 'style' };

export function parseCommand(line: string, phrases: PhraseMeta[]): Parsed {
  const words = tokenize(line);
  if (!words) return demo('that quote is never closed');
  if (words.length === 0) return { kind: 'empty' };
  const [cmd, ...rest] = words;
  if (cmd === 'clear' && rest.length === 0) return { kind: 'clear' };
  if (cmd !== 'tasmiyah') return demo(`this demo only knows \`tasmiyah\` — install it to try \`${cmd}\` for real`);

  const f: Flags = { random: false, noColor: false, translation: false, list: false, help: false, version: false, doctor: false };
  const missing = new Set<'phrase' | 'style' | 'theme'>();
  const seen = new Set<string>();
  /** clap refuses a flag given twice; so does the demo. Returns an error or null. */
  const once = (flag: string): Parsed | null => {
    if (seen.has(flag)) return demo(`${flag} can only be given once`);
    seen.add(flag);
    return null;
  };
  const LONG_NAME: Record<string, string> = {
    noColor: '--no-color', translation: '--translation', random: '--random', list: '--list',
    help: '--help', version: '--version', phrase: '--phrase', style: '--style', theme: '--theme',
  };

  for (let i = 0; i < rest.length; i++) {
    const w = rest[i];
    if (w.startsWith('--')) {
      const eq = w.indexOf('=');
      const name = eq >= 0 ? w.slice(0, eq) : w;
      if (LONG_BOOL[name] && eq < 0) {
        const dup = once(LONG_NAME[LONG_BOOL[name]]);
        if (dup) return dup;
        (f[LONG_BOOL[name]] as boolean) = true;
      } else if (LONG_VALUE[name]) {
        const dup = once(LONG_NAME[LONG_VALUE[name]]);
        if (dup) return dup;
        const value = eq >= 0 ? w.slice(eq + 1) : rest[++i];
        if (value === undefined) missing.add(LONG_VALUE[name]);
        else f[LONG_VALUE[name]] = value;
      } else {
        return unknown(LONG_BOOL[name] ? w : name);
      }
    } else if (w.startsWith('-') && w.length > 1) {
      for (let j = 1; j < w.length; j++) {
        const c = w[j];
        if (SHORT_BOOL[c]) {
          const dup = once(LONG_NAME[SHORT_BOOL[c]]);
          if (dup) return dup;
          (f[SHORT_BOOL[c]] as boolean) = true;
        } else if (SHORT_VALUE[c]) {
          const dup = once(LONG_NAME[SHORT_VALUE[c]]);
          if (dup) return dup;
          const tail = w.slice(j + 1).replace(/^=/, '');
          const value = tail !== '' ? tail : rest[++i];
          if (value === undefined) missing.add(SHORT_VALUE[c]);
          else f[SHORT_VALUE[c]] = value;
          break;
        } else {
          return unknown(`-${c}`);
        }
      }
    } else if (w === 'doctor' && !f.doctor) {
      f.doctor = true;
    } else {
      return unknown(w);
    }
  }

  // clap acts on --help / --version before checking other values.
  if (f.help) return { kind: 'help', noColor: f.noColor };
  if (f.version) return { kind: 'version', noColor: f.noColor };

  if (missing.has('style')) return STYLE_HELP;
  if (missing.has('theme')) return THEME_HELP;
  if (missing.has('phrase')) return demo('--phrase needs a name or index — try `tasmiyah --list`');
  if (f.random && f.phrase !== undefined) return demo("--random and --phrase can't be used together");

  const state: DemoState = { ...DEFAULT_STATE, translation: f.translation };
  if (f.style !== undefined) {
    if (!STYLES.includes(f.style as Style)) return STYLE_HELP;
    state.style = f.style as Style;
  }
  if (f.theme !== undefined) {
    if (!THEMES.includes(f.theme as Theme)) return THEME_HELP;
    state.theme = f.theme as Theme;
  }
  if (f.phrase !== undefined) {
    const found = findPhrase(f.phrase, phrases);
    if ('error' in found) return demo(`no phrase called '${f.phrase}' — try \`tasmiyah --list\``);
    state.phrase = found.ok;
  }
  if (f.list) return { kind: 'list', noColor: f.noColor };
  if (f.doctor) return { kind: 'doctor' };
  return { kind: 'run', state, random: f.random, noColor: f.noColor };
}

/** The shortest command line that reproduces `state` (defaults omitted). */
export function composeCommand(state: DemoState, phrases: PhraseMeta[]): string {
  const parts = ['tasmiyah'];
  if (state.phrase !== DEFAULT_STATE.phrase) parts.push('--phrase', phrases[state.phrase].slug);
  if (state.style !== DEFAULT_STATE.style) parts.push('--style', state.style);
  if (state.theme !== DEFAULT_STATE.theme) parts.push('--theme', state.theme);
  if (state.translation) parts.push('-t');
  return parts.join(' ');
}
