import { defineConfig, devices } from '@playwright/test';

const localUrl = 'http://127.0.0.1:4173/gift-1217/';
const deployedUrl = process.env.GIFT_TEST_URL;

export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: deployedUrl || localUrl,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  workers: 2,
  webServer: deployedUrl
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --strictPort --port 4173',
        env: { VITE_BASE_PATH: '/gift-1217' },
        url: localUrl,
      },
  projects: [
    {
      name: 'chromium-mobile',
      use: {
        ...devices['Pixel 7'],
        ...(process.env.GIFT_USE_SYSTEM_CHROME === '1'
          ? { channel: 'chrome' }
          : {}),
        launchOptions: {
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        },
      },
    },
    {
      name: 'webkit-mobile',
      use: { ...devices['iPhone 14'] },
    },
  ],
});
