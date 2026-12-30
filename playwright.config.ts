import { defineConfig, devices } from '@playwright/test'

// SITE_URL runs only the smoke tests, against a site that is already up, such as the live one
const site = process.env.SITE_URL

// otherwise the tests use a separate build that can open the test files with ?fixture=name.
// the real build can't
const folder = 'node_modules/.fixtures-site'
const local = 'http://localhost:4180/filestory/'
const browsers = ['chromium', 'firefox', 'webkit'] as const
const device = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' }
const everyBrowser = browsers.map((name) => ({ name, use: { ...devices[device[name]] } }))

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.playwright',
  timeout: 60_000, // firefox can take 20 seconds to start
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: { baseURL: site ?? local },
  webServer: site
    ? undefined
    : {
        command: `npx vite build --mode fixtures --outDir ${folder} --emptyOutDir && npx vite preview --outDir ${folder} --port 4180 --strictPort`,
        url: local,
        timeout: 120_000,
        reuseExistingServer: true,
      },
  projects: site
    ? everyBrowser.map((project) => ({ ...project, testMatch: /smoke/ }))
    : [
        ...everyBrowser.map((project) => ({ ...project, testIgnore: /speed/ })),
        // runs last and on its own, so other tests don't slow it down
        {
          name: 'speed',
          testMatch: /speed/,
          dependencies: [...browsers],
          use: { ...devices['Desktop Chrome'] },
        },
      ],
})
