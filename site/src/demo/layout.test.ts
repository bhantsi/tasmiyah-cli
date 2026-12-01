import { describe, expect, it } from 'vitest';
import { interactiveTerminal, pickBreakpoint, terminalFontSize } from './layout';

const BPS = [60, 80, 100, 120];
it('picks the largest breakpoint that fits', () => {
  expect(pickBreakpoint(130, BPS)).toBe(120);
  expect(pickBreakpoint(120, BPS)).toBe(120);
  expect(pickBreakpoint(99, BPS)).toBe(80);
});
it('falls back to the smallest when nothing fits', () => expect(pickBreakpoint(40, BPS)).toBe(60));

describe('terminalFontSize — aims for 80+ columns so the braille art fits', () => {
  it('caps at 14px on wide containers', () => expect(terminalFontSize(887)).toBe(14));
  it('shrinks so 80 columns still fit', () => expect(terminalFontSize(517)).toBe(10));
  it('never goes below 10px', () => expect(terminalFontSize(300)).toBe(10));
});

describe('interactiveTerminal — typing needs a keyboard pointer and room for 80 columns', () => {
  it('wide desktop window', () => expect(interactiveTerminal(887, true)).toBe(true));
  it('narrow desktop window that still fits 80 columns', () => expect(interactiveTerminal(560, true)).toBe(true));
  it('too narrow for 80 columns at 10px', () => expect(interactiveTerminal(470, true)).toBe(false));
  it('touch screens get the read-only view', () => expect(interactiveTerminal(900, false)).toBe(false));
});
