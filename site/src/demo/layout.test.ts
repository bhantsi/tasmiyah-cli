import { expect, it } from 'vitest';
import { pickBreakpoint } from './layout';

const BPS = [60, 80, 100, 120];
it('picks the largest breakpoint that fits', () => {
  expect(pickBreakpoint(130, BPS)).toBe(120);
  expect(pickBreakpoint(120, BPS)).toBe(120);
  expect(pickBreakpoint(99, BPS)).toBe(80);
});
it('falls back to the smallest when nothing fits', () => expect(pickBreakpoint(40, BPS)).toBe(60));
