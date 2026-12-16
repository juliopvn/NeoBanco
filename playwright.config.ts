import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/helpers/globalSetup.ts",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: true,
    // Secreto de webhook solo para estas pruebas (el e2e firma los eventos con él); no es un secreto real.
    env: { STRIPE_WEBHOOK_SECRET: "whsec_test_secret_para_tests_0123456789" },
    timeout: 120_000,
  },
});
