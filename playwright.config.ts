import { defineConfig } from '@playwright/test';

// Needs DATABASE_URL: a superuser connection to a scratch Postgres with supabase/migrations applied
// (supabase/tests/run.sh does that). Set PW_CHROMIUM to use a preinstalled Chromium.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 390, height: 844 },
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: [
    { command: 'node e2e/rpc-shim.mjs', port: 54330, reuseExistingServer: !process.env.CI },
    {
      command: 'npx vite build --outDir dist-e2e && node e2e/static-server.mjs',
      url: 'http://localhost:5174',
      env: { VITE_SUPABASE_URL: 'http://localhost:54330', VITE_SUPABASE_ANON_KEY: 'local-test-key' },
    },
  ],
});
