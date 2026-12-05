import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'shared',
    environment: 'node',
    // A machine zone far from Karachi (with DST) proves business dates never use local time.
    env: { TZ: 'America/New_York' },
    include: ['src/**/*.test.js', 'test/**/*.test.js'],
  },
});
