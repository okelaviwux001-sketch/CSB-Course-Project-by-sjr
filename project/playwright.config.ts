import { defineConfig } from '@playwright/test';

const installedChromium = process.env.LOGIC_WORKSHOP_CHROMIUM;
const externalBase = process.env.LOGIC_WORKSHOP_TEST_URL;
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  use: {
    baseURL: externalBase ?? 'http://127.0.0.1:5173',
    viewport: { width: 1440, height: 1000 },
    launchOptions: installedChromium ? { executablePath: installedChromium } : {},
    screenshot: 'only-on-failure',
  },
  webServer: externalBase ? undefined : { command: 'npm run dev -- --port 5173 --strictPort', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
});
