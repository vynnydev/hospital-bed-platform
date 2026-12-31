import { expect, type Page, test } from "@playwright/test";

/** From the example data: a free bed in intensive care, and who waits for one. No warning between them. */
const BED = "Leito 202-A";
const PATIENT = "Helena Modelo";

async function openFloor(page: Page) {
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
}

// Nothing is simulated: built web app, gateway, bed service and PostgreSQL.
test("an admission made on the screen is in the database", async ({ page }) => {
  await page.goto("/");
  await openFloor(page);
  await page.getByRole("button", { name: `${BED}, livre` }).click();
  await page.getByRole("button", { name: "Internar paciente" }).click();
  await page.getByRole("radio", { name: PATIENT }).check();
  await page.getByRole("button", { name: "Confirmar internação" }).click();
  await expect(page.getByText(`Internação gravada: ${PATIENT}`)).toBeVisible();

  // Nothing of the screen survives this: what appears next was saved.
  await page.reload();
  await openFloor(page);
  const occupied = page.getByRole("button", { name: `${BED}, ocupado` });
  await expect(occupied).toBeVisible();
  await occupied.click();
  await expect(page.getByRole("complementary", { name: "Leito escolhido" })).toContainText(PATIENT);
});
