import { describe, expect, it } from 'vitest';
import { findPhrase, normalize } from './phrases';
import { P } from '../test/fixtures';

describe('normalize (port of src/phrases.rs)', () => {
  it('matches the CLI examples', () => {
    expect(normalize('Ḥasbunā Allāhu')).toBe('hasbunaallahu');
    expect(normalize('Mā shāʾ Allāh')).toBe('mashaallah');
  });
});

describe('findPhrase (port of phrases::find)', () => {
  it('resolves an index', () => expect(findPhrase('3', P)).toEqual({ ok: 3 }));
  it('rejects an out-of-range index', () => expect(findPhrase('12', P)).toEqual({ error: 'out-of-range' }));
  it('resolves a slug', () => expect(findPhrase('alhamdulillah', P)).toEqual({ ok: 1 }));
  it('resolves a transliteration', () => expect(findPhrase('Mā shāʾ Allāh', P)).toEqual({ ok: 4 }));
  it('resolves a unique slug prefix of 3+', () => expect(findPhrase('has', P)).toEqual({ ok: 8 }));
  it('rejects a prefix shorter than 3', () => expect(findPhrase('ha', P)).toEqual({ error: 'unknown' }));
  it('rejects an ambiguous prefix', () => expect(findPhrase('a', P)).toEqual({ error: 'unknown' }));
  // Verified against the v0.6.0 binary: `tasmiyah -p all` → Allāhu Akbar.
  it('resolves the only slug starting with all', () => expect(findPhrase('all', P)).toEqual({ ok: 3 }));
  it('rejects nonsense', () => expect(findPhrase('xyz', P)).toEqual({ error: 'unknown' }));
  it('trims whitespace around an index', () => expect(findPhrase(' 2 ', P)).toEqual({ ok: 2 }));
});
