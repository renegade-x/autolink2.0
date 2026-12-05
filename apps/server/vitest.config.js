import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { defineProject } from 'vitest/config';

// Tests read TEST_DATABASE_URL from the repo's .env (CI can set it directly instead).
const envFile = path.resolve(import.meta.dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineProject({
  test: {
    name: 'server',
    environment: 'node',
    include: ['src/**/*.test.js', 'test/**/*.test.js'],
    globalSetup: ['./test/setup/globalSetup.js'],
    setupFiles: ['./test/setup/perFile.js'],
    // Files share one test database and truncate it, so they must not overlap.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      // Code under test that reads DATABASE_URL must hit the test database.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      LOG_LEVEL: 'silent',
      // Uploads from tests (avatars) never land in the real uploads/ folder.
      UPLOAD_DIR: path.join(tmpdir(), 'autolink-test-uploads'),
      // CI may run without .env; any 32+ character value works for tests.
      JWT_SECRET: process.env.JWT_SECRET ?? 'test-only-secret-that-is-at-least-32-characters',
    },
  },
});
