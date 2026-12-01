import type { DemoState } from './command';
import type { PhraseMeta } from './phrases';

/** What the screen-reader live region says after each run. */
export function announcement(s: DemoState, phrases: PhraseMeta[]): string {
  const p = phrases[s.phrase];
  return `${p.arabic} — ${p.translit} — ${p.english}. ${s.style} style, ${s.theme} theme.`;
}
