import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { prerender } from './prerender';
import { outputKey, type Manifest, type PhraseOutputs } from '../src/demo/data';

const BIN = process.env.TASMIYAH_BIN;
const runnable = process.platform === 'linux' && !!BIN;

describe.skipIf(!runnable)('prerender (needs TASMIYAH_BIN on Linux)', () => {
  let dir: string;
  let manifest: Manifest;
  let p0: PhraseOutputs;
  let gzipBytes: number;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'tasmiyah-demo-'));
    ({ gzipBytes } = await prerender(BIN!, dir));
    manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    p0 = JSON.parse(readFileSync(join(dir, 'p0.json'), 'utf8'));
  }, 300_000);

  it('describes all 12 phrases from the binary', () => {
    expect(manifest.phrases).toHaveLength(12);
    expect(manifest.phrases[0]).toMatchObject({ index: 0, slug: 'bismillah', translit: 'Bismillāh ir-Raḥmān ir-Raḥīm' });
    expect(manifest.phrases[8].english).toBe('Allah is sufficient for us, and He is the best Disposer of affairs');
    expect(manifest.phrases[0].arabic).toBe('بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  });

  it('records version, list and help', () => {
    expect(manifest.version).toMatch(/^tasmiyah-cli \d+\.\d+\.\d+$/);
    expect(manifest.breakpoints).toEqual([60, 80, 100, 120]);
    expect(manifest.list).toContain('alhamdulillah');
    expect(manifest.help).toContain('--phrase');
  });

  it('records every style × theme × width for a phrase', () => {
    expect(Object.keys(p0)).toHaveLength(4 * 4 * 4);
    expect(p0[outputKey('centered', 'gold', 100, false)]).toContain('⣿');
    expect(p0[outputKey('minimal', 'ocean', 80, true)]).toContain('In the name of Allah');
    expect(p0[outputKey('minimal', 'ocean', 80, false)]).not.toContain('In the name of Allah');
  });

  it('shapes the plain-Arabic fallback too (xterm has no BiDi)', () => {
    const narrow = p0[outputKey('centered', 'gold', 60, false)];
    expect(narrow).not.toContain('⣿');
    expect(narrow).toMatch(/[\uFB50-\uFDFF\uFE70-\uFEFF]/);
    expect(narrow).not.toMatch(/[\u0628\u0633\u0645]/); // no unshaped beh/seen/meem
  });

  it('stays within the size budget', () => expect(gzipBytes).toBeLessThanOrEqual(500_000));
});
