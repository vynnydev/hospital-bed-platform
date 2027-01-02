import { expect, type Page } from "@playwright/test";

import { test } from "./simulated-gateway.ts";

const PAGES = [
  {
    address: "/",
    title: "Mapa de leitos",
    folder: "/beds/",
    file: "/beds/BedMap.js",
    content: (page: Page) => page.getByRole("button", { name: "Leito 101-A," }),
  },
  {
    address: "/limpeza",
    title: "Limpeza",
    folder: "/housekeeping/",
    file: "/housekeeping/CleaningQueue.js",
    content: (page: Page) => page.getByRole("heading", { name: "Leito 211-A" }),
  },
];
const [MAP, CLEANING] = PAGES as [(typeof PAGES)[0], (typeof PAGES)[0]];
const menu = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Páginas" }).getByRole("link", { name });

for (const { address, title, folder, file, content } of PAGES) {
  const other = address === "/" ? CLEANING : MAP;

  async function expectOnlyTheShell(page: Page) {
    await expect(page.getByRole("alert")).toHaveText("Esta parte do sistema não abriu.");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCSS("background-image", /linear-gradient/);
    await expect(content(page)).toHaveCount(0);
  }

  test.describe(`in ${address}`, () => {
    test("with its app down, the shell warns, and the other page still opens", async ({ page }) => {
      await page.route(`**${folder}**`, (route) => route.abort());
      await page.goto(address);
      await expectOnlyTheShell(page);

      await menu(page, address === "/" ? "Limpeza" : "Mapa").click();
      await expect(other.content(page)).toBeVisible();

      await page.goBack();
      await expectOnlyTheShell(page);
      await page.unroute(`**${folder}**`);
      await page.getByRole("button", { name: "Tentar de novo" }).click();
      await expect(content(page)).toBeVisible();
    });

    /** A style that fails alone would leave the app on the screen, ugly and without a warning. */
    test("no file of its app can be missing without a warning", async ({ page }) => {
      const files = new Set<string>();
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/beds/") || pathname.startsWith("/housekeeping/")) files.add(pathname);
      });
      await page.goto(address);
      await expect(content(page)).toBeVisible();
      expect([...files]).toContain(file);
      // The other app is not downloaded.
      expect([...files].filter((one) => !one.startsWith(folder))).toEqual([]);

      for (const one of [...files]) {
        await test.step(`without ${one}`, async () => {
          await page.route(`**${one}`, (route) => route.fulfill({ status: 404 }));
          await page.reload();
          await expectOnlyTheShell(page);
          await page.unroute(`**${one}`);
        });
      }
    });

    test("its app is asked for by the page, before the shell runs", async ({ page }) => {
      let isShellStopped = false;
      await page.route("**/assets/main-*.js", async (route) => {
        isShellStopped = true;
        await route.abort();
      });

      const asked = page.waitForRequest(`**${file}`);
      await page.goto(address);

      await asked;
      expect(isShellStopped).toBe(true);
    });
  });
}

test("the menu changes the page, and reloading and going back keep the address", async ({ page, problems }) => {
  await page.goto("/");
  await expect(menu(page, "Mapa")).toHaveAttribute("aria-current", "page");

  await menu(page, "Limpeza").click();
  await expect(page).toHaveURL("/limpeza");
  await expect(CLEANING.content(page)).toBeVisible();
  await expect(menu(page, "Limpeza")).toHaveAttribute("aria-current", "page");
  await expect(menu(page, "Mapa")).not.toHaveAttribute("aria-current", "page");

  await page.reload();
  await expect(CLEANING.content(page)).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(MAP.content(page)).toBeVisible();
  expect(problems).toEqual([]);
});

test("an address that does not exist is an error, never the map", async ({ page }) => {
  expect((await page.goto("/nada"))?.status()).toBe(404);
});
