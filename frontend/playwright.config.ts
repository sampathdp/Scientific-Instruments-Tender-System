import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the real stack: Next.js on :3000 proxying to the Laravel API on :8000
 * with the seeded demo database. They create records (quotations, POs, deliveries, invoices, payments);
 * reset with `php artisan migrate:fresh --seed` afterwards if a pristine demo is needed.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    timezoneId: "Asia/Colombo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Uses the locally installed Google Chrome (channel "chrome"); set E2E_CHANNEL="" to use Playwright's bundled Chromium instead.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL ?? "chrome", viewport: { width: 1440, height: 900 } } }],
});
