// Mounts the demo terminal and connects it to a Runner.
// * Desktop/tablet: an xterm.js terminal fitted to its container; typing allowed.
// * Phones: a read-only <pre> (PreScreen) with the font shrunk so the
//   80-column recordings — the ones with the braille art — fit the width.
import { FitAddon } from '@xterm/addon-fit';
import type { Terminal } from '@xterm/xterm';
import { createTerminal } from './xterm';
import { PreScreen } from './pre-screen';
import { Runner, type Screen } from './runner';
import type { Manifest, PhraseOutputs } from './data';

export const MOBILE_QUERY = '(max-width: 767px)';
const ROWS = 24;
const MOBILE_COLS = 80;
/** DejaVu Sans Mono advance width, in ems. */
const CELL_EM = 0.602;

export type MountedTerminal = { term?: Terminal; runner: Runner };

export async function mountTerminal(
  el: HTMLElement,
  manifest: Manifest,
  load: (i: number) => Promise<PhraseOutputs>,
): Promise<MountedTerminal> {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const typeDelayMs = reduced ? 0 : 18;

  if (matchMedia(MOBILE_QUERY).matches) {
    await document.fonts.load('16px "Tasmiyah Mono"');
    const pre = document.createElement('pre');
    pre.className = 'term-pre';
    pre.setAttribute('aria-label', 'tasmiyah demo output');
    el.append(pre);
    const fit = () => {
      pre.style.fontSize = `${Math.max(4, (el.clientWidth - 2) / (MOBILE_COLS * CELL_EM))}px`;
    };
    fit();
    new ResizeObserver(fit).observe(el);
    const runner = new Runner(new PreScreen(pre), load, manifest, { cols: () => MOBILE_COLS, typeDelayMs });
    runner.prompt();
    return { runner };
  }

  const term = await createTerminal(el, {
    rows: ROWS,
    cols: 80,
    fontSize: 14,
    cursorBlink: !reduced,
    scrollback: 500,
    theme: { background: '#0f1115', foreground: '#e6e1d6', cursor: '#d4af37' },
  });
  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  fitAddon.fit();
  new ResizeObserver(() => fitAddon.fit()).observe(el);

  const screen: Screen = { write: (s) => term.write(s), clear: () => term.clear() };
  const runner = new Runner(screen, load, manifest, { cols: () => term.cols, typeDelayMs });
  // Tab moves focus on, as everywhere else on the page — no keyboard trap.
  term.attachCustomKeyEventHandler((e) => e.key !== 'Tab');
  term.onData((d) => void runner.input(d));
  term.textarea?.setAttribute('aria-label', 'tasmiyah demo terminal — type a tasmiyah command and press Enter');
  runner.prompt();
  return { term, runner };
}
