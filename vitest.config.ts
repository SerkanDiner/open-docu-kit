// Two test projects: fast unit tests (pnpm test) and FFmpeg integration tests (pnpm test:integration).
// Real Remotion renders are not Vitest tests; they are the smoke test (pnpm test:smoke).
import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    // Separate processes: the code under test installs signal handlers and changes process.exitCode.
    pool: 'forks',
    projects: [
      {test: {name: 'unit', include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000}},
      {test: {name: 'integration', include: ['tests/integration/**/*.test.ts'], testTimeout: 180_000}},
    ],
  },
});
