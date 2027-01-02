import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./simulated-gateway.ts";

const bed = (page: Page, name: string) => page.getByRole("button", { name: `Leito ${name},` });
const choice = (page: Page, group: string, name: string) =>
  page.getByRole("group", { name: group }).getByRole("button", { name });
const detail = (page: Page) => page.getByRole("complementary", { name: "Leito escolhido" });
const style = (element: Locator, property: string) =>
  element.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);

async function openSecondFloor(page: Page) {
  await page.goto("/");
  await choice(page, "Andar", "2º andar").click();
  await expect(page.getByRole("heading", { name: "UTI" })).toBeVisible();
}

test("the map opens on the first floor, without complaints from the browser", async ({
  page,
  problems,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle("CogniHealth");
  await expect(page.getByRole("heading", { name: "Mapa de leitos" })).toBeVisible();
  await expect(choice(page, "Andar", "1º andar")).toHaveAttribute("aria-pressed", "true");
  await expect(bed(page, "101-A")).toBeVisible();
  expect(problems).toEqual([]);
});

test("changing the floor and the department changes the beds and the count", async ({ page }) => {
  await openSecondFloor(page);
  await expect(bed(page, "101-A")).toHaveCount(0);
  await expect(choice(page, "Filtrar por estado", "7 Todos os leitos")).toBeVisible();
  await expect(page.getByText("1 leito extra vazio, fora da conta.")).toBeVisible();

  await choice(page, "Área", "Enfermaria").click();

  await expect(page.getByRole("heading", { name: "UTI" })).toHaveCount(0);
  await expect(bed(page, "211-A")).toBeVisible();
  await expect(choice(page, "Filtrar por estado", "3 Todos os leitos")).toBeVisible();
});

test("the filter fades the beds in other states", async ({ page }) => {
  await openSecondFloor(page);
  const occupied = choice(page, "Filtrar por estado", "1 Ocupado");
  const blanket = bed(page, "201-A").locator("span").last();
  const before = await style(blanket, "background-color");

  await occupied.click();

  await expect(page.getByText("1 leito no estado ocupado.")).toBeVisible();
  await expect(blanket).not.toHaveCSS("background-color", before);
  await expect(bed(page, "203-A")).not.toHaveAttribute("data-faded");

  await occupied.click();
  await expect(blanket).toHaveCSS("background-color", before);
});

test("choosing a bed shows its details, and choosing again closes them", async ({ page }) => {
  await openSecondFloor(page);

  await bed(page, "211-B").click();
  await expect(detail(page).getByRole("heading", { name: "Leito 211-B" })).toBeVisible();
  await expect(detail(page)).toContainText("Em limpeza");
  await expect(detail(page)).toContainText("Enfermaria");

  await bed(page, "211-B").click();
  await expect(detail(page).getByRole("heading", { name: "Nenhum leito escolhido" })).toBeVisible();
});

test("the keyboard reaches a bed and opens it", async ({ page }) => {
  await openSecondFloor(page);
  await choice(page, "Filtrar por estado", "1 Bloqueado").focus();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(bed(page, "201-A")).toBeFocused();
  await expect(bed(page, "201-A")).toHaveCSS("outline-style", "solid");
  // The arrows follow what is on the screen: the next room, then across the corridor.
  await page.keyboard.press("ArrowRight");
  await expect(bed(page, "203-A")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(bed(page, "204-A")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("heading", { name: "Leito 204-A" })).toBeVisible();

  // The map is a single stop: Tab leaves it, and coming back returns to the same bed.
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-bed]:focus")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(bed(page, "204-A")).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("the map fits the width, and the details stay in sight", async ({ page }) => {
    await openSecondFloor(page);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBe(0);

    await bed(page, "201-A").tap();

    await expect(detail(page).getByRole("heading", { name: "Leito 201-A" })).toBeInViewport();
    await expect(bed(page, "201-A")).toBeInViewport();
    expect(await overflow()).toBe(0);
  });
});

for (const failure of ["no connection", "HTTP 502", "service down"] as const) {
  test(`with ${failure}, the screen warns, and trying again works`, async ({ page, gateway }) => {
    gateway.failWith(failure);
    await page.goto("/");
    await expect(page.getByRole("alert")).toContainText("Sistema indisponível");

    gateway.failWith(null);
    await page.getByRole("button", { name: "Tentar de novo" }).click();

    await expect(bed(page, "101-A")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("the theme changes the colours and is kept after reloading", async ({ page }) => {
  await page.goto("/");
  const body = page.locator("body");
  const dark = await style(body, "background-color");

  await page.getByRole("button", { name: "Usar tema claro" }).click();
  await expect(body).not.toHaveCSS("background-color", dark);
  const light = await style(body, "background-color");

  await page.reload();
  await expect(page.getByRole("button", { name: "Usar tema escuro" })).toBeVisible();
  await expect(body).toHaveCSS("background-color", light);
});

/** The content can arrive without its style, and every other test would still pass. */
test("the page has its style, not only its content", async ({ page }) => {
  await openSecondFloor(page);

  // Colours of the theme, the header band and the layout of the shell.
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(21, 24, 29)");
  await expect(page.getByRole("banner")).toHaveCSS("background-image", /linear-gradient/);
  // The parts that belong to the map.
  await expect(page.getByRole("group", { name: "Filtrar por estado" })).toHaveCSS("display", "grid");
  await expect(bed(page, "201-A")).toHaveCSS("border-radius", "16px");
  const colours = await page
    .locator("[data-bed] svg")
    .evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).stroke));
  expect(new Set(colours).size, "each of the seven states has its own colour").toBe(7);
  // The fonts of the product were downloaded and are in use.
  await expect(page.locator("body")).toHaveCSS("font-family", /Figtree/);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(({ status }) => status === "loaded").map(({ family }) => family);
  });
  expect(fonts.join()).toMatch(/Figtree/);
  expect(fonts.join()).toMatch(/Marcellus/);
});
