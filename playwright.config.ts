import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'smoke.ts',
  // Screenshots and page markup recorded with -u are kept here, out of git,
  // and each run is compared with them.
  snapshotPathTemplate: 'e2e/baseline/{projectName}/{arg}{ext}',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:5180',
    timezoneId: 'Australia/Adelaide',
    locale: 'en-AU',
    // The site turns its animations off for players who ask for less motion,
    // which keeps screenshots steady.
    reducedMotion: 'reduce',
    // For a Chromium installed somewhere Playwright doesn't look.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: 'npx vite --config e2e/vite.config.ts --port 5180 --strictPort',
    url: 'http://localhost:5180',
  },
})
