import { expect, test } from "@playwright/test";

/** From the example data: a bed that waits for cleaning, in the second floor. */
const BED = "leito 206-A";

// Nothing is simulated: built web app, gateway, bed service and PostgreSQL.
test("a cleaning started and finished on the screen is in the database", async ({ page }) => {
  await page.goto("/limpeza");
  await page.getByRole("button", { name: `Iniciar limpeza do ${BED}` }).click();
  await page.getByRole("button", { name: "Sim, iniciar" }).click();
  await expect(page.getByRole("region", { name: "Em limpeza" })).toContainText("Leito 206-A");

  // Nothing of the screen survives this: what appears next was saved.
  await page.reload();
  await page.getByRole("button", { name: `Concluir limpeza do ${BED}` }).click();
  await page.getByRole("button", { name: "Sim, concluir" }).click();
  await expect(page.getByRole("button", { name: `Concluir limpeza do ${BED}` })).toHaveCount(0);

  await page.goto("/");
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
  await expect(page.getByRole("button", { name: "Leito 206-A, aguardando liberação" })).toBeVisible();
});
