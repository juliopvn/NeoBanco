import { defineConfig } from "@playwright/test";
import { E2E_DB, E2E_DIST_DIR, E2E_PORT, E2E_PROD, E2E_URL } from "./tests/helpers/e2e";

// Cada ejecución guarda sus artefactos (traza y captura de los fallos) en su propia carpeta: así un fallo intermitente no
// se pierde cuando la siguiente ejecución limpia `test-results`. Se fija una vez y los procesos de trabajo la heredan.
process.env.E2E_RUN_ID ??= new Date().toISOString().replace(/[:.]/g, "-");

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: `test-results/${process.env.E2E_RUN_ID}`,
  globalSetup: "./tests/helpers/globalSetup.ts",
  use: {
    baseURL: E2E_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: E2E_PROD
      ? `npm run build && npm run start -- -p ${E2E_PORT}`
      : `npm run dev -- -p ${E2E_PORT}`,
    url: `${E2E_URL}/api/health`,
    // Siempre un servidor propio: uno ya abierto estaría apuntando a otra base de datos.
    reuseExistingServer: false,
    env: {
      MONGODB_DB: E2E_DB,
      APP_URL: E2E_URL, // los enlaces mágicos del correo y las redirecciones apuntan al servidor de los e2e
      NEXT_DIST_DIR: E2E_DIST_DIR,
      // Los e2e nunca hablan con Stripe, aunque `.env.local` tenga una clave de pruebas: sin clave, iniciar un depósito da 503.
      STRIPE_SECRET_KEY: "",
      // Secreto de webhook solo para estas pruebas (el e2e firma los eventos con él); no es un secreto real.
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret_para_tests_0123456789",
    },
    timeout: E2E_PROD ? 300_000 : 120_000,
  },
});
