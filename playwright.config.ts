import { defineConfig, devices } from '@playwright/test'

// Runs against a test-mode build so the `__wordbusters` test hook exists.
// WebKit with iPhone and iPad emulation stands in for Safari on those devices.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 8,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5330' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'small-iphone', use: { ...devices['iPhone SE'] }, grep: /fits/ },
    { name: 'ipad', use: { ...devices['iPad Pro 11'] } },
  ],
  webServer: {
    command: 'vite build --mode test --outDir dist-test && vite preview --outDir dist-test --port 5330 --strictPort',
    url: 'http://localhost:5330',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
