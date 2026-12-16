import { expect, type Page } from "@playwright/test";

export const TABLAS = {
  usuarios: "Usuarios",
  cuentas: "Cuentas",
  prestamos: "Solicitudes de préstamo pendientes",
  mandatos: "Mandatos activos",
} as const;

/** Busca una fila en SU tabla del panel (el nombre de Ana sale en varias) recorriendo sus páginas con «Siguiente →». */
export async function showRow(page: Page, seccion: keyof typeof TABLAS, row: RegExp) {
  const nav = page.getByRole("navigation", { name: `Paginación de ${seccion}` });
  const rows = () =>
    page.getByRole("table", { name: TABLAS[seccion] }).getByRole("row", { name: row });
  for (let i = 0; i < 40; i++) {
    if ((await rows().count()) > 0) break;
    const next = nav.getByRole("link", { name: /Siguiente/ });
    if ((await next.count()) === 0) break;
    const before = await nav.innerText();
    await next.click();
    await expect(nav).not.toHaveText(before);
  }
  await expect(rows().first()).toBeVisible();
}
