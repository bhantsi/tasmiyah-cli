// Shape of the demo data the generator writes to public/demo/ and the page
// reads back. Every string in it is bytes the real `tasmiyah` printed.
import type { PhraseMeta } from './phrases';
import type { Style, Theme } from './command';

export type Manifest = {
  /** `tasmiyah --version`, e.g. "tasmiyah-cli 0.6.0". */
  version: string;
  breakpoints: number[];
  phrases: PhraseMeta[];
  /** `--list` and `--help`, recorded at 80 columns with colour. */
  list: string;
  help: string;
};

/** One file per phrase (`p<index>.json`): outputKey → ANSI bytes. */
export type PhraseOutputs = Record<string, string>;

/** `-t` only changes the minimal style's output, so it is keyed only there. */
export function outputKey(style: Style, theme: Theme, cols: number, translation: boolean): string {
  return `${style}|${theme}|${cols}|${style === 'minimal' && translation ? 't' : '-'}`;
}

/** Remove SGR colour escapes; what's left is exactly the `--no-color` output. */
export function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}
