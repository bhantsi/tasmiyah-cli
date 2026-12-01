// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { copyText } from './copy';

afterEach(() => vi.unstubAllGlobals());

it('copies with the clipboard API', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const el = document.createElement('code');
  expect(await copyText('brew install x', el)).toBe('copied');
  expect(writeText).toHaveBeenCalledWith('brew install x');
});

it('copy falls back to selection', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
  const el = document.createElement('code');
  el.textContent = 'cargo install tasmiyah-cli';
  document.body.append(el);
  expect(await copyText('cargo install tasmiyah-cli', el)).toBe('selected');
  expect(window.getSelection()?.toString()).toBe('cargo install tasmiyah-cli');
});

it('falls back when there is no clipboard API at all', async () => {
  vi.stubGlobal('navigator', {});
  const el = document.createElement('code');
  el.textContent = 'x';
  document.body.append(el);
  expect(await copyText('x', el)).toBe('selected');
});
