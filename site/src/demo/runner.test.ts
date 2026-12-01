import { describe, expect, it } from 'vitest';
import { CLEAR_SCREEN, Runner, terminalScreen, type Screen } from './runner';
import { outputKey, type Manifest, type PhraseOutputs } from './data';
import type { DemoState } from './command';
import { P } from '../test/fixtures';

class FakeScreen implements Screen {
  text = '';
  clears = 0;
  write(s: string) { this.text += s; }
  clear() { this.text = ''; this.clears++; }
}

const manifest: Manifest = {
  version: 'tasmiyah-cli 0.6.0', breakpoints: [60, 80, 100, 120], phrases: P,
  list: '\x1b[1m 0\x1b[0m bismillah\r\n', help: 'Usage: tasmiyah [OPTIONS]\r\n',
};
// Every phrase file holds one marker per key so tests can see which was printed.
const outputsFor = (i: number): PhraseOutputs => {
  const o: PhraseOutputs = {};
  for (const style of ['centered', 'classic', 'minimal'] as const)
    for (const theme of ['gold', 'ocean', 'rose', 'mono'] as const)
      for (const cols of manifest.breakpoints)
        for (const t of [false, true])
          o[outputKey(style, theme, cols, t)] = `\x1b[33m<P${i} ${outputKey(style, theme, cols, t)}>\x1b[0m\r\n`;
  return o;
};

function setup(opts: { cols?: number; typeDelayMs?: number; load?: (i: number) => Promise<PhraseOutputs>; rng?: () => number } = {}) {
  const screen = new FakeScreen();
  const loads: number[] = [];
  const load = opts.load ?? (async (i: number) => { loads.push(i); return outputsFor(i); });
  const runner = new Runner(screen, load, manifest, {
    cols: () => opts.cols ?? 100, typeDelayMs: opts.typeDelayMs ?? 0, rng: opts.rng,
  });
  return { screen, runner, loads };
}

describe('Runner', () => {
  it('prints recorded bytes for a run', async () => {
    const { screen, runner } = setup();
    await runner.run('tasmiyah --theme ocean');
    expect(screen.text).toContain('tasmiyah --theme ocean\r\n');
    expect(screen.text).toContain(`<P0 ${outputKey('centered', 'ocean', 100, false)}>`);
  });

  it('uses the breakpoint that fits the terminal', async () => {
    const { screen, runner } = setup({ cols: 85 });
    await runner.run('tasmiyah -s minimal -t');
    expect(screen.text).toContain('<P0 minimal|gold|80|t>');
  });

  it('strips ANSI for --no-color', async () => {
    const { screen, runner } = setup();
    await runner.run('tasmiyah -n -p 2');
    expect(screen.text).toContain('<P2 centered|gold|100|->\r\n');
    expect(screen.text).not.toContain('\x1b[33m');
  });

  it('prints list, help and version from the manifest', async () => {
    const { screen, runner } = setup();
    await runner.run('tasmiyah --list');
    await runner.run('tasmiyah --help');
    await runner.run('tasmiyah -V');
    expect(screen.text).toContain('bismillah');
    expect(screen.text).toContain('Usage: tasmiyah');
    expect(screen.text).toContain('tasmiyah-cli 0.6.0\r\n');
  });

  it('prints demo: line for unknown input and never throws', async () => {
    const { screen, runner } = setup();
    await runner.run('rm -rf /');
    await runner.run('tasmiyah -p "unclosed');
    expect(screen.text).toContain('demo: this demo only knows `tasmiyah`');
    expect(screen.text).toContain('demo: that quote is never closed');
  });

  it('explains doctor instead of faking it', async () => {
    const { screen, runner } = setup();
    await runner.run('tasmiyah doctor');
    expect(screen.text).toContain('demo: `tasmiyah doctor` checks your real terminal');
  });

  it('clear wipes the screen', async () => {
    const { screen, runner } = setup();
    await runner.run('tasmiyah');
    await runner.run('clear');
    expect(screen.clears).toBe(1);
    expect(screen.text).not.toContain('<P0');
  });

  it('random picks a phrase with rng and reports it', async () => {
    const { screen, runner } = setup({ rng: () => 0.5 });
    const states: DemoState[] = [];
    runner.onState((s) => states.push(s));
    await runner.run('tasmiyah -r');
    expect(screen.text).toContain('<P6 ');
    expect(states.at(-1)?.phrase).toBe(6);
  });

  it('emits state for controls sync', async () => {
    const { runner } = setup();
    const states: DemoState[] = [];
    runner.onState((s) => states.push(s));
    await runner.run('tasmiyah -p has --style classic');
    expect(states).toEqual([{ phrase: 8, style: 'classic', theme: 'gold', translation: false }]);
  });

  it('caches phrase files', async () => {
    const { runner, loads } = setup();
    await runner.run('tasmiyah -p 1');
    await runner.run('tasmiyah -p 1 --theme rose');
    expect(loads).toEqual([1]);
  });

  it('cancels in-flight run', async () => {
    const { screen, runner } = setup({ typeDelayMs: 5 });
    const a = runner.run('tasmiyah --phrase alhamdulillah', { typed: true });
    const b = runner.run('tasmiyah --theme rose', { typed: true });
    await Promise.all([a, b]);
    expect(screen.text).not.toContain('<P1 ');
    expect(screen.text).toContain('<P0 centered|rose|100|->');
  });

  it('runs pasted lines sequentially', async () => {
    const { screen, runner } = setup();
    await runner.runPaste('tasmiyah -p 1\ntasmiyah -p 2\r\n');
    const i1 = screen.text.indexOf('<P1 ');
    const i2 = screen.text.indexOf('<P2 ');
    expect(i1).toBeGreaterThan(-1);
    expect(i2).toBeGreaterThan(i1);
  });

  it('reports load failure', async () => {
    const { screen, runner } = setup({ load: () => Promise.reject(new Error('404')) });
    await runner.run('tasmiyah');
    expect(screen.text).toContain("demo: couldn't load");
  });

  it('typed keys build a line; Enter runs it; Backspace edits', async () => {
    const { screen, runner } = setup();
    await runner.input('tasmiyah -p 3x');
    await runner.input('\x7f');
    await runner.input('\r');
    expect(screen.text).toContain('<P3 ');
  });

  it('history recalls the previous command with the up arrow', async () => {
    const { screen, runner } = setup();
    await runner.input('tasmiyah -p 4\r');
    screen.text = '';
    await runner.input('\x1b[A');
    await runner.input('\r');
    expect(screen.text).toContain('<P4 ');
  });

  it('a click discards half-typed input', async () => {
    const { screen, runner } = setup();
    await runner.input('tasmiyah -p 9');
    await runner.run('tasmiyah -p 1', { typed: true });
    await runner.input('\r');
    expect(screen.text).not.toContain('<P9 ');
  });

  it('ignores cursor, Home/End, Delete and Alt keys instead of typing their bytes', async () => {
    const { screen, runner } = setup();
    for (const k of ['tasmiyah -p 2', '\x1b[D', '\x1b[C', '\x1b[H', '\x1b[F', '\x1b[3~', '\x1bb', '\x1bOH']) await runner.input(k);
    expect(screen.text).not.toMatch(/\[D|\[C|\[3~|OH/);
    await runner.input('\r');
    expect(screen.text).toContain('<P2 ');
  });

  it('a click during a multi-line paste wins over the remaining lines', async () => {
    const slow = (i: number) => new Promise<PhraseOutputs>((r) => setTimeout(() => r(outputsFor(i)), 5));
    const { runner } = setup({ load: slow });
    const states: DemoState[] = [];
    runner.onState((s) => states.push(s));
    const paste = runner.runPaste('tasmiyah -p 1\ntasmiyah -p 2\ntasmiyah -p 3');
    await new Promise((r) => setTimeout(r, 1)); // first pasted line is still loading
    const click = runner.run('tasmiyah -p 5', { typed: true });
    await Promise.all([paste, click]);
    expect(states.at(-1)?.phrase).toBe(5);
  });

  it('Ctrl+C interrupts a run that is still loading', async () => {
    let release: (o: PhraseOutputs) => void = () => {};
    const load = (i: number) =>
      i === 1 ? new Promise<PhraseOutputs>((r) => (release = r)) : Promise.resolve(outputsFor(i));
    const { screen, runner } = setup({ load });
    const pending = runner.run('tasmiyah -p 1', { echoed: true });
    await runner.input('\x03');
    expect(screen.text).toContain('^C');
    release(outputsFor(1));
    await pending;
    expect(screen.text).not.toContain('<P1 ');
    await runner.input('tasmiyah -p 2\r');
    expect(screen.text).toContain('<P2 ');
  });

  it('a terminal narrower than every recording gets a demo: line, not wrapped art', async () => {
    const { screen, runner } = setup({ cols: 40 });
    await runner.run('tasmiyah');
    expect(screen.text).toContain('demo: this window is too narrow for the output — widen it');
    expect(screen.text).not.toContain('<P0 ');
  });
});

describe('terminalScreen', () => {
  it('clears with escape sequences queued behind earlier writes', () => {
    const writes: string[] = [];
    const s = terminalScreen({ write: (d: string) => writes.push(d) });
    s.write('output');
    s.clear();
    expect(writes).toEqual(['output', CLEAR_SCREEN]);
    expect(CLEAR_SCREEN).toBe('\x1b[H\x1b[2J\x1b[3J');
  });
});

