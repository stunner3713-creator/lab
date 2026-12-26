import { getViteConfig } from 'astro/config';
import type { ViteUserConfig } from 'astro';

// Vitest reads the `test` block; Vite's config type does not include it.
const userConfig = {
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
} as ViteUserConfig;

export default getViteConfig(userConfig);
