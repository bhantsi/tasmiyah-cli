/** The widest recorded width that fits the on-screen terminal (else the narrowest). */
export function pickBreakpoint(termCols: number, bps: number[]): number {
  const sorted = [...bps].sort((a, b) => a - b);
  return sorted.filter((bp) => bp <= termCols).at(-1) ?? sorted[0];
}
