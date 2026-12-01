import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { record } from './record';

const BIN = process.env.TASMIYAH_BIN;
const runnable = process.platform === 'linux' && !!BIN;

describe.skipIf(!runnable)('record (needs TASMIYAH_BIN on Linux)', () => {
  test('records colour at the requested width', async () => {
    const out = await record(BIN!, ['--no-vcenter'], 100);
    expect(out).toMatch(/\x1b\[38;5;\d+m/);
    expect(out).toContain('\r\n');
    expect(out).toContain('⣿');
  });

  test('60 columns falls back to the plain Arabic line', async () => {
    const out = await record(BIN!, ['--no-vcenter'], 60);
    expect(out).not.toContain('⣿');
  });

  test('ignores the developer config and env', async () => {
    const home = mkdtempSync(join(tmpdir(), 'tasmiyah-home-'));
    mkdirSync(join(home, '.config', 'tasmiyah'), { recursive: true });
    writeFileSync(join(home, '.config', 'tasmiyah', 'config.toml'), 'theme = "rose"\nstyle = "minimal"\n');
    const saved = { HOME: process.env.HOME, XDG: process.env.XDG_CONFIG_HOME, T: process.env.TASMIYAH_THEME };
    process.env.HOME = home;
    process.env.XDG_CONFIG_HOME = join(home, '.config');
    process.env.TASMIYAH_THEME = 'ocean';
    try {
      const polluted = await record(BIN!, ['--no-vcenter'], 80);
      const explicit = await record(BIN!, ['--no-vcenter', '--theme', 'gold', '--style', 'centered'], 80);
      expect(polluted).toBe(explicit);
    } finally {
      process.env.HOME = saved.HOME;
      process.env.XDG_CONFIG_HOME = saved.XDG;
      if (saved.T === undefined) delete process.env.TASMIYAH_THEME;
      else process.env.TASMIYAH_THEME = saved.T;
    }
  });

  test('quotes arguments with spaces', async () => {
    const out = await record(BIN!, ['--no-vcenter', '-s', 'minimal', '-p', 'Mā shāʾ Allāh', '-t', '--no-color'], 80);
    expect(out).toContain('What Allah has willed');
  });
});
