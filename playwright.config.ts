import { defineConfig, devices } from '@playwright/test'

// a separate build that can open the test files with ?fixture=name. the real build can't
const folder = 'node_modules/.fixtures-site'
const browsers = ['chromium', 'firefox', 'webkit'] as const
const device = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' }

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.playwright',
  timeout: 60_000, // firefox can take 20 seconds to start
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4180' },
  webServer: {
    command: `npx vite build --mode fixtures --outDir ${folder} --emptyOutDir && npx vite preview --outDir ${folder} --port 4180 --strictPort`,
    url: 'http://localhost:4180',
    timeout: 120_000,
    reuseExistingServer: true,
  },
  projects: [
    ...browsers.map((name) => ({
      name,
      testIgnore: /speed/,
      use: { ...devices[device[name]] },
    })),
    // runs last and on its own, so other tests don't slow it down
    {
      name: 'speed',
      testMatch: /speed/,
      dependencies: [...browsers],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
