// Mounts the demo terminal and connects it to a Runner.
// * Keyboard-and-mouse devices with room for 80 columns: an xterm.js terminal
//   whose font scales (10–14px) so the braille art always fits; typing allowed.
// * Touch devices and narrow windows: a read-only <pre> (PreScreen) replaying
//   the 80-column recordings, its font scaled to the width.
import { FitAddon } from '@xterm/addon-fit';
import type { Terminal } from '@xterm/xterm';
import { createTerminal } from './xterm';
import { PreScreen } from './pre-screen';
import { Runner, terminalScreen } from './runner';
import { CELL_EM, interactiveTerminal, terminalFontSize } from './layout';
import type { Manifest, PhraseOutputs } from './data';

/** Fits any banner (≤ 11 rows) plus its command, prompt and a little history. */
const ROWS = 16;
const READONLY_COLS = 80;

export type MountedTerminal = { term?: Terminal; runner: Runner };

export async function mountTerminal(
  el: HTMLElement,
  manifest: Manifest,
  load: (i: number) => Promise<PhraseOutputs>,
): Promise<MountedTerminal> {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const typeDelayMs = reduced ? 0 : 18;
  const interactive = interactiveTerminal(el.clientWidth, matchMedia('(pointer: fine)').matches);
  const frame = el.closest<HTMLElement>('.demo-terminal');
  if (frame) frame.dataset.mode = interactive ? 'interactive' : 'readonly';

  if (!interactive) {
    await document.fonts.load('16px "Tasmiyah Mono"');
    const pre = document.createElement('pre');
    pre.className = 'term-pre';
    pre.setAttribute('aria-label', 'tasmiyah demo output');
    el.append(pre);
    const fit = () => {
      pre.style.fontSize = `${Math.max(4, (el.clientWidth - 2) / (READONLY_COLS * CELL_EM))}px`;
    };
    fit();
    new ResizeObserver(fit).observe(el);
    const runner = new Runner(new PreScreen(pre), load, manifest, { cols: () => READONLY_COLS, typeDelayMs });
    runner.prompt();
    return { runner };
  }

  const term = await createTerminal(el, {
    rows: ROWS,
    cols: 80,
    fontSize: terminalFontSize(el.clientWidth),
    cursorBlink: !reduced,
    scrollback: 500,
    theme: { background: '#0f1115', foreground: '#e6e1d6', cursor: '#d4af37' },
  });
  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  fitAddon.fit();
  new ResizeObserver(() => {
    const size = terminalFontSize(el.clientWidth);
    if (term.options.fontSize !== size) term.options.fontSize = size;
    fitAddon.fit();
  }).observe(el);

  const runner = new Runner(terminalScreen(term), load, manifest, { cols: () => term.cols, typeDelayMs });
  // Tab moves focus on, as everywhere else on the page — no keyboard trap.
  term.attachCustomKeyEventHandler((e) => e.key !== 'Tab');
  term.onData((d) => void runner.input(d));
  term.textarea?.setAttribute('aria-label', 'tasmiyah demo terminal — type a tasmiyah command and press Enter');
  runner.prompt();
  return { term, runner };
}
