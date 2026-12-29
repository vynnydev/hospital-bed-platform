import { expect, type Page } from "@playwright/test";

import { test } from "./simulated-gateway.ts";

const firstBed = (page: Page) => page.getByRole("button", { name: "Leito 101-A," });

async function expectOnlyTheShell(page: Page) {
  await expect(page.getByRole("alert")).toHaveText("Esta parte do sistema não abriu.");
  await expect(page.getByRole("heading", { name: "Leitos" })).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCSS("background-image", /linear-gradient/);
  await expect(firstBed(page)).toHaveCount(0);
}

test("with web-beds down, the shell opens and warns, and trying again works", async ({ page }) => {
  await page.route("**/beds/**", (route) => route.abort());
  await page.goto("/");
  await expectOnlyTheShell(page);

  await page.unroute("**/beds/**");
  await page.getByRole("button", { name: "Tentar de novo" }).click();

  await expect(firstBed(page)).toBeVisible();
});

/** A style that fails alone would leave the map on the screen, ugly and without a warning. */
test("no file of web-beds can be missing without a warning", async ({ page }) => {
  const files = new Set<string>();
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/beds/")) files.add(pathname);
  });
  await page.goto("/");
  await expect(firstBed(page)).toBeVisible();
  expect([...files]).toContain("/beds/BedMap.js");

  for (const file of [...files]) {
    await test.step(`without ${file}`, async () => {
      await page.route(`**${file}`, (route) => route.fulfill({ status: 404 }));
      await page.reload();
      await expectOnlyTheShell(page);
      await page.unroute(`**${file}`);
    });
  }
});

test("web-beds is asked for by the page, before the shell runs", async ({ page }) => {
  await page.route("**/assets/index-*.js", (route) => route.abort());

  const asked = page.waitForRequest("**/beds/BedMap.js");
  await page.goto("/");

  await asked;
});
