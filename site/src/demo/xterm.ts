// The one place that knows how to build a terminal that draws tasmiyah's
// output faithfully. Two settings matter (found in the Task 1 font check):
// * WebGL renderer — draws every cell on a strict grid. The default DOM
//   renderer lets the browser lay out text runs, which re-applies BiDi to
//   the CLI's pre-shaped Arabic and shifts box borders.
// * Unicode 11 widths — match the CLI's `unicode-width` for combining marks.
import '@xterm/xterm/css/xterm.css';
import { Terminal, type ITerminalInitOnlyOptions, type ITerminalOptions } from '@xterm/xterm';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebglAddon } from '@xterm/addon-webgl';

export const TERMINAL_FONT = '"Tasmiyah Mono", monospace';

export async function createTerminal(el: HTMLElement, opts: ITerminalOptions & ITerminalInitOnlyOptions): Promise<Terminal> {
  await document.fonts.load('16px "Tasmiyah Mono"');
  const term = new Terminal({ fontFamily: TERMINAL_FONT, allowProposedApi: true, ...opts });
  term.loadAddon(new Unicode11Addon());
  term.unicode.activeVersion = '11';
  term.open(el);
  try {
    const webgl = new WebglAddon();
    webgl.onContextLoss(() => webgl.dispose());
    term.loadAddon(webgl);
  } catch {
    // No WebGL: the DOM renderer still works; only shaped Arabic in the
    // classic/minimal styles may sit a cell or two off.
  }
  return term;
}
