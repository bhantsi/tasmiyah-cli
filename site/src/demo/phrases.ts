// Phrase lookup, ported from the CLI (`src/phrases.rs`) so typed
// `--phrase <x>` resolves in the demo exactly as it would in a terminal.

export type PhraseMeta = {
  index: number;
  slug: string;
  arabic: string;
  translit: string;
  english: string;
};

export type PhraseLookup = { ok: number } | { error: 'unknown' | 'out-of-range' };

const FOLD: Record<string, string> = {
  ā: 'a', á: 'a', â: 'a', à: 'a',
  ī: 'i', í: 'i',
  ū: 'u', ú: 'u',
  ḥ: 'h', ṣ: 's', ḍ: 'd', ṭ: 't', ẓ: 'z',
};

/** Lowercase, fold the transliteration diacritics, keep ASCII alphanumerics. */
export function normalize(s: string): string {
  let out = '';
  for (const ch of s.toLowerCase()) {
    const c = FOLD[ch] ?? ch;
    if (/^[a-z0-9]$/.test(c)) out += c;
  }
  return out;
}

/** Index, then slug / transliteration, then a unique slug prefix (≥ 3 chars). */
export function findPhrase(selector: string, phrases: PhraseMeta[]): PhraseLookup {
  const trimmed = selector.trim();
  if (/^[0-9]+$/.test(trimmed)) {
    const index = Number(trimmed);
    return index < phrases.length ? { ok: index } : { error: 'out-of-range' };
  }

  const n = normalize(selector);
  const exact = phrases.findIndex((p) => p.slug === n || normalize(p.translit) === n);
  if (exact >= 0) return { ok: exact };

  if (n.length >= 3) {
    const hits = phrases.filter((p) => p.slug.startsWith(n));
    if (hits.length === 1) return { ok: hits[0].index };
  }
  return { error: 'unknown' };
}
