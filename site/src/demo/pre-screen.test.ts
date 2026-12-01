// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { PreScreen } from './pre-screen';

let pre: HTMLPreElement;
let screen: PreScreen;
beforeEach(() => {
  pre = document.createElement('pre');
  screen = new PreScreen(pre);
});
const spans = () => [...pre.querySelectorAll('span')];

describe('PreScreen', () => {
  it('turns CRLF into lines', () => {
    screen.write('one\r\ntwo\r\n');
    expect(pre.textContent).toBe('one\ntwo\n');
  });

  it('applies 24-bit colour', () => {
    screen.write('\x1b[38;2;218;165;32mgold\x1b[39m plain');
    expect(spans()[0].textContent).toBe('gold');
    expect(spans()[0].style.color).toBe('rgb(218, 165, 32)');
    expect(pre.textContent).toBe('gold plain');
  });

  it('applies the 16-colour palette (same as xterm.js)', () => {
    screen.write('\x1b[38;5;14mcyan\x1b[0m');
    expect(spans()[0].style.color).toBe('rgb(52, 226, 226)');
  });

  it('bold, dim+italic, underline and reset', () => {
    screen.write('\x1b[1mB\x1b[0m\x1b[2;3mD\x1b[0m\x1b[4mU\x1b[0mx');
    const [b, d, u] = spans();
    expect(b.style.fontWeight).toBe('bold');
    expect(d.style.opacity).toBe('0.6');
    expect(d.style.fontStyle).toBe('italic');
    expect(u.style.textDecoration).toBe('underline');
    expect(pre.lastChild?.textContent).toBe('x');
  });

  it('colour state carries across writes', () => {
    screen.write('\x1b[38;5;10m');
    screen.write('g');
    expect(spans()[0].style.color).toBe('rgb(138, 226, 52)');
  });

  it('erase-line rewrites the current line only', () => {
    screen.write('kept\r\n$ half-typed');
    screen.write('\r\x1b[2K$ ');
    expect(pre.textContent).toBe('kept\n$ ');
  });

  it('escapes HTML', () => {
    screen.write('<b>&</b>');
    expect(pre.innerHTML).not.toContain('<b>');
    expect(pre.textContent).toBe('<b>&</b>');
  });

  it('pins each Arabic letter (with its marks) to one cell', () => {
    screen.write('\x1b[38;5;10m║ \uFE91\u0650\uFEB4\u0652 ║\x1b[39m');
    const cells = [...pre.querySelectorAll('.cell')];
    expect(cells.map((c) => c.textContent)).toEqual(['\uFE91\u0650', '\uFEB4\u0652']);
    expect(pre.textContent).toBe('║ \uFE91\u0650\uFEB4\u0652 ║');
  });

  it('clear empties it', () => {
    screen.write('x\r\ny');
    screen.clear();
    expect(pre.textContent).toBe('');
  });
});
