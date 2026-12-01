import { expect, it } from 'vitest';
import { announcement } from './announce';
import { P } from '../test/fixtures';

it('announces the Arabic, transliteration, meaning, style and theme', () => {
  expect(announcement({ phrase: 1, style: 'classic', theme: 'ocean', translation: false }, P)).toBe(
    'عربي — Alḥamdulillāh — All praise is due to Allah. classic style, ocean theme.',
  );
});
