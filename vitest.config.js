import { defineConfig } from 'vitest/config';

// Root runner: `npm test` runs every workspace's own Vitest project.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    passWithNoTests: true,
  },
});
