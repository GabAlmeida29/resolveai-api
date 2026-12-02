import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  {
    extends: './vitest.config.ts',
    test: {
      name: 'unit',
      include: ['src/tests/unit/**/*.test.ts'],
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://unit:unit@localhost:5432/unit',
        JWT_SECRET: 'unit-test-secret-com-16-chars',
      },
    },
  },
  {
    extends: './vitest.config.ts',
    test: {
      name: 'integration',
      include: ['src/tests/integration/**/*.test.ts'],
      env: { NODE_ENV: 'test' },
      globalSetup: ['src/tests/integration/global-setup.ts'],
      hookTimeout: 120000,
      testTimeout: 20000,
      pool: 'forks',
      poolOptions: { forks: { singleFork: true } },
    },
  },
]);
