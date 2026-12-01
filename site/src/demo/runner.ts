// Drives the demo terminal: owns the input line (typing, history, paste),
// turns commands into recorded output, and makes sure a new run cleanly
// cancels whatever was in flight. Knows nothing about xterm or the DOM.
import { parseCommand, type DemoState, type Parsed } from './command';
import { outputKey, stripAnsi, type Manifest, type PhraseOutputs } from './data';
import { pickBreakpoint } from './layout';

export interface Screen {
  write(s: string): void;
  clear(): void;
}

/** Clear screen, scrollback and home the cursor — as bytes, so it stays in order with earlier writes. */
export const CLEAR_SCREEN = '\x1b[H\x1b[2J\x1b[3J';

/** A Screen over anything with an ordered write(), e.g. an xterm.js Terminal. */
export function terminalScreen(t: { write(data: string): void }): Screen {
  return { write: (s) => t.write(s), clear: () => t.write(CLEAR_SCREEN) };
}

export type RunnerOptions = {
  /** Current on-screen width in columns. */
  cols: () => number;
  /** Per-character delay when "typing" a clicked command; 0 = instant. */
  typeDelayMs: number;
  rng?: () => number;
};

export const PROMPT = '\x1b[32m$\x1b[0m ';
const DEMO_STYLE = (s: string) => `\x1b[2;3m${s}\x1b[0m\r\n`;
const ERASE_LINE = '\r\x1b[2K';
const DOCTOR_URL = 'https://github.com/bhantsi/tasmiyah-cli/blob/main/docs/USER_GUIDE.md#-troubleshooting';
const SCREENSHOT_URL = 'https://github.com/bhantsi/tasmiyah-cli#readme';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Runner {
  private generation = 0;
  private busy = false;
  private line = '';
  private history: string[] = [];
  private historyPos = 0;
  private cache = new Map<number, Promise<PhraseOutputs>>();
  private listeners: ((s: DemoState) => void)[] = [];

  constructor(
    private screen: Screen,
    private load: (i: number) => Promise<PhraseOutputs>,
    private manifest: Manifest,
    private opts: RunnerOptions,
  ) {}

  onState(cb: (s: DemoState) => void): void {
    this.listeners.push(cb);
  }

  /** Show the first prompt. */
  prompt(): void {
    this.screen.write(PROMPT);
  }

  /**
   * Run a command line. `typed` animates it onto the prompt (for clicks);
   * `echoed` means the visitor already typed it there. Any run in flight,
   * and any half-typed input, is abandoned first.
   */
  async run(line: string, o: { typed?: boolean; echoed?: boolean } = {}): Promise<void> {
    const gen = ++this.generation;
    if (this.busy || this.line !== '') this.screen.write(ERASE_LINE + PROMPT);
    this.line = '';
    this.busy = true;
    const live = () => gen === this.generation;

    if (!o.echoed) {
      if (o.typed && this.opts.typeDelayMs > 0) {
        for (const ch of line) {
          await sleep(this.opts.typeDelayMs);
          if (!live()) return;
          this.screen.write(ch);
        }
      } else {
        this.screen.write(line);
      }
    }
    this.screen.write('\r\n');

    const parsed = parseCommand(line, this.manifest.phrases);
    const out = await this.render(parsed, live);
    if (!live()) return;
    if (out !== null) this.screen.write(out);
    this.screen.write(PROMPT);
    this.busy = false;
  }

  /** Paste: every line runs in order, like a shell. */
  async runPaste(text: string): Promise<void> {
    const lines = text.split(/\r\n|\r|\n/);
    if (lines.at(-1) === '') lines.pop();
    for (const l of lines) {
      const done = this.run(l);
      const mine = this.generation; // run() claimed this synchronously
      await done;
      if (this.generation !== mine) return; // a click took over: stop pasting
    }
  }

  /** Raw keystrokes from the terminal. */
  async input(data: string): Promise<void> {
    if (data === '\x03') return this.interrupt();
    if (this.busy) return;
    if (data.length > 1 && /[\r\n]/.test(data.replace(/[\r\n]+$/, '')) ) {
      return this.runPaste(this.line + data);
    }
    switch (data) {
      case '\r': {
        const line = this.line;
        this.line = '';
        if (line.trim() !== '') this.history.push(line);
        this.historyPos = this.history.length;
        return this.run(line, { echoed: true });
      }
      case '\x7f':
        if (this.line !== '') {
          this.line = [...this.line].slice(0, -1).join('');
          this.screen.write('\b \b');
        }
        return;
      case '\x1b[A':
      case '\x1b[B': {
        const step = data === '\x1b[A' ? -1 : 1;
        this.historyPos = Math.min(Math.max(this.historyPos + step, 0), this.history.length);
        this.line = this.history[this.historyPos] ?? '';
        this.screen.write(ERASE_LINE + PROMPT + this.line);
        return;
      }
      case '\x0c':
        return this.run('clear', { echoed: true });
    }
    // Other keys arrive as escape sequences (←/→, Home/End, Delete, Alt+…).
    // The demo has no cursor movement, so ignore them rather than type them.
    if (data.startsWith('\x1b')) return;
    const text = data.replace(/[\r\n]+$/, '');
    const printable = [...text].filter((c) => c >= ' ' && c !== '\x7f').join('');
    if (printable) {
      this.line += printable;
      this.screen.write(printable);
    }
    if (text !== data) return this.input('\r');
  }

  /** Ctrl+C: abandon any run in flight (it can no longer print) and any typed input. */
  private interrupt(): void {
    this.generation++;
    this.busy = false;
    this.line = '';
    this.screen.write('^C\r\n' + PROMPT);
  }

  private phraseFile(i: number): Promise<PhraseOutputs> {
    let p = this.cache.get(i);
    if (!p) {
      p = this.load(i);
      p.catch(() => this.cache.delete(i));
      this.cache.set(i, p);
    }
    return p;
  }

  /** The bytes to print for a parsed command, or null for none. */
  private async render(c: Parsed, live: () => boolean): Promise<string | null> {
    const colour = (s: string, noColor: boolean) => (noColor ? stripAnsi(s) : s);
    switch (c.kind) {
      case 'empty':
        return null;
      case 'clear':
        this.screen.clear();
        return null;
      case 'demo-error':
        return DEMO_STYLE(c.message);
      case 'doctor':
        return DEMO_STYLE('demo: `tasmiyah doctor` checks your real terminal and fonts, so it only works once installed.') +
          DEMO_STYLE(`demo: troubleshooting guide → ${DOCTOR_URL}`);
      case 'version':
        return colour(this.manifest.version, c.noColor) + '\r\n';
      case 'list':
        return colour(this.manifest.list, c.noColor);
      case 'help':
        return colour(this.manifest.help, c.noColor);
      case 'run': {
        const n = this.manifest.phrases.length;
        const phrase = c.random ? Math.floor((this.opts.rng ?? Math.random)() * n) % n : c.state.phrase;
        const state: DemoState = { ...c.state, phrase };
        let outputs: PhraseOutputs;
        try {
          outputs = await this.phraseFile(phrase);
        } catch {
          return DEMO_STYLE(`demo: couldn't load the recorded output — see the screenshot at ${SCREENSHOT_URL}`);
        }
        if (!live()) return null;
        const cols = this.opts.cols();
        if (cols < Math.min(...this.manifest.breakpoints))
          return DEMO_STYLE('demo: this window is too narrow for the output — widen it');
        const bp = pickBreakpoint(cols, this.manifest.breakpoints);
        const bytes = outputs[outputKey(state.style, state.theme, bp, state.translation)];
        if (bytes === undefined) return DEMO_STYLE("demo: that combination wasn't recorded");
        for (const cb of this.listeners) cb(state);
        return colour(bytes, c.noColor);
      }
    }
  }
}
