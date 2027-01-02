import { expect, type Page } from "@playwright/test";

/** What the tests of the map look for. The same words for the simulated service and for the database. */
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const bed = (page: Page, name: string) => page.getByRole("button", { name: `Leito ${name},` });
export const card = (page: Page) => page.getByRole("complementary", { name: "Leito escolhido" });
export const notice = (page: Page, title: string) => card(page).getByRole("group", { name: title });
export const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });

export const NURSING = "Você registra como enfermagem, usuário de demonstração.";
export const UNKNOWN = "Não sabemos se foi gravado.";

/** Opens the map again and chooses a bed of the second floor. Nothing of the screen before survives. */
export async function open(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
  await bed(page, name).click();
  await expect(card(page).getByRole("heading", { name: `Leito ${name}` })).toBeVisible();
}

/** Clicks a button of the card, and then the button that confirms the question. */
export async function answerYes(page: Page, action: string, yes: string) {
  await button(page, action).click();
  await button(page, yes).click();
}

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
