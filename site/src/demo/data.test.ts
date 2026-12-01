import { expect, it } from 'vitest';
import { outputKey, stripAnsi } from './data';

it('outputKey ignores -t outside minimal', () => {
  expect(outputKey('classic', 'rose', 80, true)).toBe('classic|rose|80|-');
  expect(outputKey('minimal', 'rose', 80, true)).toBe('minimal|rose|80|t');
  expect(outputKey('minimal', 'gold', 60, false)).toBe('minimal|gold|60|-');
});

it('stripAnsi removes colour escapes only', () => {
  expect(stripAnsi('\x1b[38;5;14mBis\x1b[39m\r\nmillah\x1b[0m')).toBe('Bis\r\nmillah');
});
