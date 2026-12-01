/** The widest recorded width that fits the on-screen terminal (else the narrowest). */
export function pickBreakpoint(termCols: number, bps: number[]): number {
  const sorted = [...bps].sort((a, b) => a - b);
  return sorted.filter((bp) => bp <= termCols).at(-1) ?? sorted[0];
}

/** DejaVu Sans Mono advance width, in ems. */
export const CELL_EM = 0.602;
const ART_COLS = 80; // narrowest recording that still has the braille art
const MIN_FONT = 10;
const MAX_FONT = 14;

/** Font size (px) that fits at least 80 columns in `width`, within 10–14px. */
export function terminalFontSize(width: number): number {
  const fit = Math.floor(width / (ART_COLS * CELL_EM));
  return Math.min(MAX_FONT, Math.max(MIN_FONT, fit));
}

/** Typing needs a keyboard-and-mouse device and room for 80 columns at 10px. */
export function interactiveTerminal(width: number, finePointer: boolean): boolean {
  return finePointer && width >= ART_COLS * CELL_EM * MIN_FONT;
}
