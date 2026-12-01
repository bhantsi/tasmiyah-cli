// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { codeBlock, mountInstallPanel } from './panel';

beforeEach(() => {
  document.body.innerHTML = `
    <p data-copy-status aria-live="polite"></p>
    <section data-install-panel><div data-install></div><div data-rc></div><div data-config></div></section>`;
});
afterEach(() => vi.unstubAllGlobals());

it('copy fallback is announced to screen readers', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
  const block = codeBlock('cargo install tasmiyah-cli');
  document.body.append(block);
  const button = block.querySelector('button')!;
  expect(button.hasAttribute('aria-label')).toBe(false);
  button.click();
  await vi.waitFor(() =>
    expect(document.querySelector('[data-copy-status]')!.textContent).toBe('Selected — press Ctrl/⌘+C to copy.'));
});

it('successful copy is announced too', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
  const block = codeBlock('x');
  document.body.append(block);
  block.querySelector('button')!.click();
  await vi.waitFor(() => expect(document.querySelector('[data-copy-status]')!.textContent).toBe('Copied to clipboard.'));
});

it('OS and shell switches are pressed-state buttons, not a half tab pattern', () => {
  mountInstallPanel(document.querySelector('[data-install-panel]')!, 'linux');
  expect(document.querySelectorAll('[role="tab"]')).toHaveLength(0);
  const os = [...document.querySelectorAll<HTMLButtonElement>('[data-install] [aria-pressed]')];
  expect(os.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
    ['macOS', 'false'], ['Linux', 'true'], ['Windows', 'false'],
  ]);
  expect(document.querySelector('[data-install] [role="group"]')?.getAttribute('aria-label')).toBe('Operating system');
});
