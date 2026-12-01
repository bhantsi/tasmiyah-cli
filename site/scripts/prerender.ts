// Record the real `tasmiyah` into the JSON the demo replays.
// Usage: npm run prerender -- [--bin <path>] [--out <dir>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { record } from './record';
import { outputKey, stripAnsi, type Manifest, type PhraseOutputs } from '../src/demo/data';
import { STYLES, THEMES, type Style } from '../src/demo/command';
import type { PhraseMeta } from '../src/demo/phrases';

export const BREAKPOINTS = [60, 80, 100, 120];
export const SIZE_BUDGET = 500_000;

/**
 * Every style can print plain Arabic (classic, minimal, and centered when the
 * art doesn't fit); xterm.js has no BiDi, so always pre-shape it. The braille
 * art itself is unaffected.
 */
const styleArgs = (style: Style) => ['-s', style, '--arabic', 'shaped'];

const lines = (s: string) => s.split(/\r?\n/);

/** Run async jobs with at most `limit` in flight. */
async function pool<T>(jobs: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

async function phraseTable(bin: string): Promise<PhraseMeta[]> {
  const list = await record(bin, ['--list', '--no-color'], 120);
  const rows = lines(list)
    .map((l) => l.match(/^\s*(\d+)\s+(\S+)\s+(.+?) — (.+?)\s*$/))
    .filter((m): m is RegExpMatchArray => m !== null);
  return Promise.all(
    rows.map(async ([, index, slug, translit, english]) => {
      const out = await record(bin, ['-s', 'minimal', '-p', index, '--no-color', '--arabic', 'native', '--no-vcenter'], 120);
      const arabic = lines(out).map((l) => l.trim()).find((l) => l !== '') ?? '';
      return { index: Number(index), slug, arabic, translit, english };
    }),
  );
}

export async function prerender(bin: string, outDir: string): Promise<{ manifest: Manifest; gzipBytes: number }> {
  mkdirSync(outDir, { recursive: true });
  const base = ['--no-vcenter'];

  // The page derives --no-color by stripping escapes; prove that holds.
  const [coloured, plain] = await Promise.all([
    record(bin, [...base, '--theme', 'gold'], 80),
    record(bin, [...base, '--no-color'], 80),
  ]);
  if (stripAnsi(coloured) !== plain) throw new Error('stripAnsi(colour output) differs from --no-color output');

  const phrases = await phraseTable(bin);
  const [version, list, help] = await Promise.all([
    record(bin, ['--version'], 80),
    record(bin, ['--list'], 80),
    record(bin, ['--help'], 80),
  ]);
  const manifest: Manifest = { version: version.trim(), breakpoints: BREAKPOINTS, phrases, list, help };
  const files: [string, string][] = [['manifest.json', JSON.stringify(manifest)]];

  for (const p of phrases) {
    const jobs: (() => Promise<[string, string]>)[] = [];
    for (const style of STYLES)
      for (const theme of THEMES)
        for (const cols of BREAKPOINTS)
          for (const t of style === 'minimal' ? [false, true] : [false]) {
            const args = [...base, '-p', String(p.index), ...styleArgs(style), '--theme', theme, ...(t ? ['-t'] : [])];
            jobs.push(async () => [outputKey(style, theme, cols, t), await record(bin, args, cols)]);
          }
    const outputs: PhraseOutputs = Object.fromEntries(await pool(jobs, 8));
    files.push([`p${p.index}.json`, JSON.stringify(outputs)]);
  }

  let gzipBytes = 0;
  for (const [name, body] of files) {
    writeFileSync(join(outDir, name), body);
    gzipBytes += gzipSync(body).length;
  }
  if (gzipBytes > SIZE_BUDGET) throw new Error(`demo data is ${gzipBytes} bytes gzipped (budget ${SIZE_BUDGET})`);
  return { manifest, gzipBytes };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const bin = resolve(arg('--bin') ?? '.bin/tasmiyah');
  const out = resolve(arg('--out') ?? 'public/demo');
  const { manifest, gzipBytes } = await prerender(bin, out);
  console.log(`${manifest.version}: ${manifest.phrases.length} phrases → ${out} (${(gzipBytes / 1024).toFixed(0)} KB gzipped)`);
}
