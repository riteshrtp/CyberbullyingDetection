import { defineConfig } from "@playwright/test";

const PORT = 3100;
const DATA = "test-results/data";

/** Runs against a production build with its own database: `npm run build && npm run test:e2e`. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `rm -rf ${DATA} && npm run db:seed && next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    env: { DATABASE_URL: `file:${DATA}/e2e.db`, UPLOAD_DIR: `${DATA}/uploads`, APP_URL: `http://localhost:${PORT}` },
    timeout: 120_000,
  },
});
