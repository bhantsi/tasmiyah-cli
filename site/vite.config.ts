import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/tasmiyah-cli/',
  test: {
    // Recording tests shell out to the real binary; give them room.
    testTimeout: 120_000,
  },
});
