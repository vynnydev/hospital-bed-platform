import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./simulated-gateway.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name });
const cleaning = (page: Page) => page.getByRole("region", { name: "Em limpeza" });
const line = (page: Page) => page.getByRole("region", { name: "Na fila" });
const bed = (place: Page | Locator, name: string) => place.getByRole("heading", { name: `Leito ${name}` });
const notice = (page: Page, title: string) => page.getByRole("group", { name: title });

const UNKNOWN = "Não sabemos se foi gravado.";

async function open(page: Page) {
  await page.goto("/limpeza");
  await expect(bed(line(page), "211-A")).toBeVisible();
}

async function start(page: Page) {
  await button(page, "Iniciar limpeza do leito 211-A").click();
  await button(page, "Sim, iniciar").click();
}

test("the queue shows the place, the wait and the rejection, and nothing about the patient", async ({
  page,
  problems,
}) => {
  await open(page);

  const card = line(page).getByRole("listitem");
  await expect(card).toContainText("Enfermaria, 2º andar");
  await expect(card).toContainText("Espera há 1 h 35 min");
  await expect(card).toContainText("Reprovada há 20 min. Piso ainda molhado perto da janela");
  await expect(cleaning(page).getByRole("listitem")).toContainText(
    "Iniciada por limpeza, usuário de demonstração",
  );
  await expect(page.getByText("Você registra como limpeza, usuário de demonstração.")).toBeVisible();
  await expect(page.getByText("demo-cleaner")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("a cleaning is started and finished, and the map shows it", async ({ page, gateway }) => {
  await open(page);

  await button(page, "Iniciar limpeza do leito 211-A").click();
  await expect(page.getByText("Você vai limpar o leito 211-A agora?")).toBeVisible();
  expect(gateway.service.steps).toEqual([]);
  await button(page, "Sim, iniciar").click();
  await expect(bed(cleaning(page), "211-A")).toBeFocused();
  await expect(page.getByText("Nenhum leito espera limpeza.")).toBeVisible();

  await button(page, "Concluir limpeza do leito 211-A").click();
  await button(page, "Sim, concluir").click();
  await expect(page.getByRole("heading", { name: "Na fila (0)" })).toBeFocused();
  await page.getByText("Limpos, à espera da enfermagem (2)").click();
  await expect(page.getByText("Leito 211-A", { exact: true })).toBeVisible();
  expect(gateway.service.steps).toEqual(["start", "finish"]);

  await page.getByRole("link", { name: "Mapa" }).click();
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
  await expect(button(page, "Leito 211-A, aguardando liberação")).toBeVisible();
});

test("the floor changes the lists and the counts", async ({ page }) => {
  await open(page);

  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "1º andar" }).click();

  await expect(page.getByText("Nenhum leito espera limpeza no 1º andar.")).toBeVisible();
  await expect(page.getByText("Nenhuma limpeza em andamento no 1º andar.")).toBeVisible();
  await expect(page.getByRole("definition")).toHaveText(["0", "0", "0"]);
});

test("when someone starts first, the screen says so and shows the bed as it is", async ({ page, gateway }) => {
  await open(page);
  gateway.service.cleaningTrouble = "someone else does it first";
  await start(page);

  await expect(notice(page, "A limpeza do leito 211-A já foi iniciada.")).toBeFocused();
  await expect(bed(cleaning(page), "211-A")).toBeVisible();
});

test("when the manager blocks the bed, it leaves the queue with an explanation", async ({ page, gateway }) => {
  await open(page);
  gateway.service.cleaningTrouble = "the bed is blocked";
  await start(page);

  await expect(notice(page, "O leito 211-A foi bloqueado.")).toBeFocused();
  await expect(bed(page, "211-A")).toHaveCount(0);
});

test.describe("without an answer", () => {
  for (const { trouble, after } of [
    { trouble: "saved, but the answer is lost", after: "A limpeza do leito 211-A já foi iniciada." },
    { trouble: "not saved, and the answer is lost", after: "Nada foi gravado." },
  ] as const) {
    test(`nothing can be tried before the queue is read: ${trouble}`, async ({ page, gateway }) => {
      await open(page);
      gateway.service.cleaningTrouble = trouble;
      await start(page);

      await expect(notice(page, UNKNOWN)).toBeFocused();
      await expect(button(page, "Iniciar limpeza do leito 211-A")).toHaveAttribute("aria-disabled", "true");
      await expect(button(page, "Concluir limpeza do leito 211-B")).toHaveAttribute("aria-disabled", "true");
      await button(page, "Conferir agora").click();

      await expect(notice(page, after)).toBeFocused();
      expect(gateway.service.steps).toEqual(["start"]);
      await expect(button(page, "Concluir limpeza do leito 211-B")).toHaveAttribute("aria-disabled", "false");
    });
  }

  test("while reading also fails, the doubt stays", async ({ page, gateway }) => {
    await open(page);
    gateway.failWith("no connection");
    await start(page);
    await button(page, "Conferir agora").click();
    await expect(page.getByText("Ainda sem resposta. Confira de novo em instantes.")).toBeVisible();

    gateway.failWith(null);
    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeFocused();
    await start(page);
    await expect(bed(cleaning(page), "211-A")).toBeFocused();
  });
});

test("with the service stopped, nothing was saved and trying again works", async ({ page, gateway }) => {
  await open(page);
  await gateway.service.stop();
  await start(page);
  await expect(notice(page, "Nada foi gravado.")).toContainText("Sistema indisponível");

  await gateway.service.start();
  await start(page);
  await expect(bed(cleaning(page), "211-A")).toBeFocused();
});

test("the queue reads again by itself, and not while a question is open", async ({ page, gateway }) => {
  await page.clock.install();
  await open(page);
  await button(page, "Iniciar limpeza do leito 211-A").click();
  gateway.service.takeStep("211", "B", "finish");
  await page.clock.runFor(60_000);
  await expect(button(page, "Sim, iniciar")).toBeFocused();
  await expect(bed(cleaning(page), "211-B")).toBeVisible();

  await button(page, "Ainda não").click();
  await expect(button(page, "Iniciar limpeza do leito 211-A")).toBeFocused();
  await page.clock.runFor(30_000);
  await expect(bed(cleaning(page), "211-B")).toHaveCount(0);
  await expect(button(page, "Iniciar limpeza do leito 211-A")).toBeFocused();
});

test("a failed update keeps the queue and says how old it is", async ({ page, gateway }) => {
  await open(page);
  gateway.failWith("HTTP 502");
  await button(page, "Atualizar").click();
  await expect(page.getByRole("alert")).toContainText("Não foi possível atualizar. Os dados são das");
  await expect(bed(page, "211-A")).toBeVisible();

  gateway.failWith(null);
  await button(page, "Tentar de novo").click();
  await expect(page.getByText(/^Atualizado às \d\d:\d\d$/)).toBeVisible();
  await expect(button(page, "Atualizar")).toBeFocused();
});

test("everything works with the keyboard", async ({ page }) => {
  await open(page);
  // The page order: the buttons of the cards come after the button that updates.
  await button(page, "Atualizar").focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "Concluir limpeza do leito 211-B")).toBeFocused();
  await expect(button(page, "Concluir limpeza do leito 211-B")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(button(page, "Sim, iniciar")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(button(page, "Ainda não")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page, "Iniciar limpeza do leito 211-A")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(button(page, "Sim, iniciar")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(bed(cleaning(page), "211-A")).toBeFocused();
});

/** WCAG AA: 4.5 for text, and 3 for large text. */
async function lowContrast(page: Page) {
  return page.locator("main").evaluate((main) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No canvas");
    const paint = (colours: string[]) => {
      for (const colour of colours) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const light = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const problems: string[] = [];
    let checked = 0;
    for (const element of main.querySelectorAll<HTMLElement>("*")) {
      const text = [...element.childNodes].filter(({ nodeType }) => nodeType === Node.TEXT_NODE);
      const words = text.map((node) => node.textContent?.trim()).join("");
      if (!words || !element.checkVisibility() || element.closest("[aria-disabled=true], .sr-only")) continue;
      const layers: string[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        layers.unshift(getComputedStyle(node).backgroundColor);
      }
      const { color, fontSize } = getComputedStyle(element);
      const pair = [light(paint(layers)), light(paint([...layers, color]))].sort((a, b) => b - a);
      const ratio = ((pair[0] ?? 0) + 0.05) / ((pair[1] ?? 0) + 0.05);
      checked += 1;
      if (ratio < (Number.parseFloat(fontSize) >= 24 ? 3 : 4.5)) problems.push(`${ratio.toFixed(2)} ${words}`);
    }
    return { checked, problems };
  });
}

for (const theme of ["dark", "light"]) {
  test(`the ${theme} theme has enough contrast, also in a question and in a warning`, async ({ page, gateway }) => {
    await open(page);
    if (theme === "light") await button(page, "Usar tema claro").click();
    await page.getByText("Limpos, à espera da enfermagem").click();
    gateway.service.cleaningTrouble = "not saved, and the answer is lost";
    await start(page);
    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeVisible();
    await button(page, "Iniciar limpeza do leito 211-A").click();

    const { checked, problems } = await lowContrast(page);
    expect(checked).toBeGreaterThan(20);
    expect(problems).toEqual([]);
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("the cards fit the width, with large buttons", async ({ page }) => {
    await open(page);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBe(0);

    await button(page, "Iniciar limpeza do leito 211-A").tap();

    expect(await overflow()).toBe(0);
    const size = await button(page, "Sim, iniciar").boundingBox();
    expect(size?.height).toBeGreaterThanOrEqual(48);
    await button(page, "Sim, iniciar").tap();
    await expect(bed(cleaning(page), "211-A")).toBeInViewport();
  });
});
