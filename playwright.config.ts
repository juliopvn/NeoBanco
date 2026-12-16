import { defineConfig } from "@playwright/test";
import { E2E_DB, E2E_DIST_DIR, E2E_PORT, E2E_URL } from "./tests/helpers/e2e";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/helpers/globalSetup.ts",
  use: {
    baseURL: E2E_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run dev -- -p ${E2E_PORT}`,
    url: `${E2E_URL}/api/health`,
    // Siempre un servidor propio: uno ya abierto estaría apuntando a otra base de datos.
    reuseExistingServer: false,
    env: {
      MONGODB_DB: E2E_DB,
      APP_URL: E2E_URL, // los enlaces mágicos del correo y las redirecciones apuntan al servidor de los e2e
      NEXT_DIST_DIR: E2E_DIST_DIR,
      // Secreto de webhook solo para estas pruebas (el e2e firma los eventos con él); no es un secreto real.
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret_para_tests_0123456789",
    },
    timeout: 120_000,
  },
});
