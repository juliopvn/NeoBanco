import { expect, test } from "@playwright/test";

test("la app vacía arranca y el healthcheck ve Mongo, SMTP y S3", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "NeoBanco" })).toBeVisible();
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({
    ok: true,
    checks: { mongo: { ok: true }, smtp: { ok: true }, s3: { ok: true } },
  });
});
