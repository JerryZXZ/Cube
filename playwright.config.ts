import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/Cube/`,
    // 本機使用已安裝的 Chrome（公司網路下 Playwright 下載 Chromium 失敗）；CI 使用 playwright install 下載的 Chromium
    channel: isCI ? undefined : 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: '手機', use: { ...devices['Pixel 7'], channel: isCI ? undefined : 'chrome' } },
  ],
  webServer: {
    // 對正式建置結果測試（含 Service Worker、base 路徑）
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/Cube/`,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
});
