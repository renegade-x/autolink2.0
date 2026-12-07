/**
 * The module-boundary rule (ARCHITECTURE 6.2) checked against the real lint
 * config: modules may import each other only through index.js.
 */
import path from 'node:path';

import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

import { REPO_ROOT } from '../../src/config/env.js';

const eslint = new ESLint({ cwd: REPO_ROOT });

async function boundaryErrors(code, file) {
  const filePath = path.join(REPO_ROOT, 'apps/server/src', file);
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports');
}

describe('module boundaries', () => {
  // The first lint loads the config and plugins, which can pass the default 5 s test
  // timeout when the whole suite runs at once (bug B11); pay that cost here instead.
  beforeAll(() => boundaryErrors('export {};', 'app.js'), 60_000);

  it.each([
    ["import { x } from '../health/health.repository.js';", 'modules/bookings/bookings.service.js'],
    ["import { x } from '../health/health.service.js';", 'modules/bookings/bookings.service.js'],
    ["import { x } from './modules/health/health.routes.js';", 'app.js'],
    ["import { x } from '../modules/health/health.controller.js';", 'jobs/expireRequests.js'],
  ])('blocks %s in %s', async (code, file) => {
    expect(await boundaryErrors(`${code}\nexport { x };\n`, file)).toHaveLength(1);
  });

  it.each([
    ["import { x } from '../health/index.js';", 'modules/bookings/bookings.service.js'],
    ["import { x } from './health.repository.js';", 'modules/health/health.service.js'],
    ["import { x } from './modules/health/index.js';", 'app.js'],
  ])('allows %s in %s', async (code, file) => {
    expect(await boundaryErrors(`${code}\nexport { x };\n`, file)).toHaveLength(0);
  });
});
