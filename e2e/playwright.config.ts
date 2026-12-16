import { defineConfig, devices } from "@playwright/test";

/**
 * One browser scenario against the real backend and the built frontend (ADR 0003). Both servers
 * start fresh on their own ports, so a running dev server is never reused and its data never
 * leaks in. The frontend must be built first: `mise run e2e` depends on `build`.
 */

/** Monday 14 December 2026, 08:00 МСК: "now" for the backend and the browser clock alike. */
export const appNow = "2026-12-14T05:00:00.000Z";

const backendPort = 3100;
const frontendPort = 4174;

export default defineConfig({
  testDir: "./tests",
  // One backend with in-memory data and no reset endpoint: tests must not run in parallel.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${frontendPort}`,
    locale: "ru-RU",
    // Far from Moscow, and a day behind at appNow (Sunday 21:00): the scenario proves the screens
    // show owner time (МСК) whatever the browser's zone.
    timezoneId: "America/Los_Angeles",
    // PW_TRACE=on (the `browser` CI job) keeps the trace and screenshots of a passing run too,
    // as evidence for the exact commit that was checked.
    trace: process.env.PW_TRACE === "on" ? "on" : "retain-on-failure",
    screenshot: process.env.PW_TRACE === "on" ? "on" : "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      name: "backend",
      // `start`, not `dev`: a watcher restart would wipe the in-memory data mid-run.
      command: "node_modules/.bin/tsx src/server.ts",
      cwd: "../backend",
      url: `http://localhost:${backendPort}/health`,
      env: { PORT: String(backendPort), APP_NOW: appNow, TZ: "UTC" },
      reuseExistingServer: false,
    },
    {
      name: "frontend",
      command: `node_modules/.bin/vite preview --port ${frontendPort} --strictPort`,
      cwd: "../frontend",
      url: `http://localhost:${frontendPort}`,
      env: { API_TARGET: `http://localhost:${backendPort}` },
      reuseExistingServer: false,
    },
  ],
});
