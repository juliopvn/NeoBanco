/**
 * Entorno propio de los e2e: otro puerto, otra base de datos y otro directorio de compilación, para no pisar el servidor
 * (`npm run dev`, puerto 3000) ni los datos de desarrollo (base `neobanco`, seeds) de quien trabaja a la vez.
 */
export const E2E_PORT = 3100;
export const E2E_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DB = "neobanco_e2e";
export const E2E_DIST_DIR = ".next-e2e";
