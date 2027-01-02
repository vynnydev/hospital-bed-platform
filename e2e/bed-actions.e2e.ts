import { expect, type Page } from "@playwright/test";

import { lowContrast } from "./contrast.ts";
import { test } from "./simulated-gateway.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const bed = (page: Page, name: string) => page.getByRole("button", { name: `Leito ${name},` });
const card = (page: Page) => page.getByRole("complementary", { name: "Leito escolhido" });
const notice = (page: Page, title: string) => card(page).getByRole("group", { name: title });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });

const MANAGER = "Você registra como gestão de leitos, usuário de demonstração.";
const NURSING = "Você registra como enfermagem, usuário de demonstração.";
const UNKNOWN = "Não sabemos se foi gravado.";
const PAUSE = 30_000;

async function open(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
  await bed(page, name).click();
  await expect(card(page).getByRole("heading", { name: `Leito ${name}` })).toBeVisible();
}

async function block(page: Page, reason: string, note = "") {
  await button(page, "Bloquear leito").click();
  const window = dialog(page, "Bloquear leito");
  await window.getByLabel(reason).check();
  await window.getByLabel("Detalhe").fill(note);
  await window.getByRole("button", { name: "Bloquear leito" }).click();
}

test("a checked bed is released, and can receive a patient", async ({ page, gateway, problems }) => {
  await open(page, "212-A");
  await expect(card(page)).toContainText("Há 20 min");
  await expect(card(page)).toContainText(NURSING);

  await button(page, "Liberar leito").click();
  await expect(card(page)).toContainText("Você conferiu o leito 212-A?");
  await expect(button(page, "Sim, liberar")).toBeFocused();
  expect(gateway.service.steps).toEqual([]);
  await button(page, "Sim, liberar").click();

  await expect(notice(page, "O leito 212-A foi liberado.")).toBeFocused();
  await expect(bed(page, "212-A")).toHaveAccessibleName("Leito 212-A, livre");
  await expect(button(page, "Internar paciente")).toBeVisible();
  expect(gateway.service.steps).toEqual(["release"]);
  expect(problems).toEqual([]);
});

test("a cleaning is rejected with a reason, and the cleaning team reads it", async ({ page }) => {
  await open(page, "212-A");
  await button(page, "Reprovar limpeza").click();
  const window = dialog(page, "Reprovar limpeza");
  await expect(window).toContainText(NURSING);

  await window.getByRole("button", { name: "Reprovar limpeza" }).click();
  await expect(window.getByRole("alert")).toHaveText("Escreva o que precisa ser refeito.");
  await expect(window.getByLabel("O que precisa ser refeito?")).toBeFocused();
  await window.getByLabel("O que precisa ser refeito?").fill("Falta limpar o banheiro");
  await window.getByRole("button", { name: "Reprovar limpeza" }).click();

  await expect(notice(page, "A limpeza do leito 212-A foi reprovada.")).toBeFocused();
  await expect(card(page)).toContainText("Falta limpar o banheiro");
  await page.getByRole("link", { name: "Limpeza" }).click();
  await expect(page.getByRole("region", { name: "Na fila" })).toContainText("Falta limpar o banheiro");
});

test("a bed is blocked and unblocked, and goes to cleaning before being free", async ({ page, gateway }) => {
  await open(page, "201-A");
  await expect(card(page)).toContainText(MANAGER);
  await button(page, "Bloquear leito").click();
  const window = dialog(page, "Bloquear leito");
  await window.getByRole("button", { name: "Bloquear leito" }).click();
  await expect(window.getByRole("alert")).toHaveText("Escolha o motivo.");
  await window.getByLabel("Outro").check();
  await window.getByRole("button", { name: "Bloquear leito" }).click();
  await expect(window.getByRole("alert")).toHaveText("Escreva o detalhe.");
  await window.getByLabel("Detalhe").fill("Pintura do quarto");
  await window.getByRole("button", { name: "Bloquear leito" }).click();

  await expect(notice(page, "O leito 201-A foi bloqueado.")).toBeFocused();
  await expect(bed(page, "201-A")).toHaveAccessibleName("Leito 201-A, bloqueado");
  await expect(card(page)).toContainText("Pintura do quarto");

  await button(page, "Desbloquear leito").click();
  await expect(card(page)).toContainText("Ele ainda não fica livre: vai para a fila de limpeza.");
  await button(page, "Sim, desbloquear").click();
  await expect(notice(page, "O leito 201-A foi desbloqueado.")).toBeFocused();
  await expect(bed(page, "201-A")).toHaveAccessibleName("Leito 201-A, aguardando limpeza");
  expect(gateway.service.blockings).toEqual([
    { what: "block", reason: "other", note: "Pintura do quarto" },
    { what: "unblock" },
  ]);
});

test("each state has only its actions", async ({ page }) => {
  await open(page, "204-A");
  await expect(card(page)).toContainText("Grade lateral solta");
  const actions = ["Internar paciente", "Liberar leito", "Reprovar limpeza", "Bloquear leito", "Desbloquear leito"];
  const expected: Record<string, string[]> = {
    "201-A": ["Internar paciente", "Bloquear leito"],
    "202-A": [],
    "203-A": [],
    "204-A": ["Desbloquear leito"],
    "211-A": ["Bloquear leito"],
    "211-B": ["Bloquear leito"],
    "212-A": ["Liberar leito", "Reprovar limpeza", "Bloquear leito"],
  };
  await button(page, "Fechar o leito").click();
  await expect(bed(page, "204-A")).toBeFocused();
  for (const [name, names] of Object.entries(expected)) {
    await bed(page, name).click();
    await expect(card(page).getByRole("heading", { name: `Leito ${name}` })).toBeVisible();
    const shown = await card(page).getByRole("button").allTextContents();
    expect(shown.filter((text) => actions.includes(text)), name).toEqual(names);
  }
});

test("blocking a bed in cleaning warns that the cleaning is cancelled", async ({ page }) => {
  await open(page, "211-B");
  await button(page, "Bloquear leito").click();
  await expect(dialog(page, "Bloquear leito")).toContainText("a limpeza é cancelada");

  await page.keyboard.press("Escape");
  await expect(button(page, "Bloquear leito")).toBeFocused();
});

test.describe("when someone acts first", () => {
  test("the card says how the bed is now", async ({ page, gateway }) => {
    await open(page, "212-A");
    gateway.service.takeStep("212", "A", "reject", "Falta limpar o banheiro");
    await button(page, "Liberar leito").click();
    await button(page, "Sim, liberar").click();

    await expect(notice(page, "O leito 212-A mudou antes da sua confirmação.")).toBeFocused();
    await expect(card(page)).toContainText("Agora o estado dele é “aguardando limpeza”");
    await expect(card(page)).toContainText("Falta limpar o banheiro");
    await expect(button(page, "Liberar leito")).toHaveCount(0);
  });

  test("the same action is not asked again", async ({ page, gateway }) => {
    await open(page, "204-A");
    gateway.service.blockTrouble = "someone else does it first";
    await button(page, "Desbloquear leito").click();
    await button(page, "Sim, desbloquear").click();

    await expect(notice(page, "O leito 204-A já está no estado “aguardando limpeza”.")).toBeFocused();
  });

  test("a bed that received a patient is not blocked", async ({ page, gateway }) => {
    await open(page, "201-A");
    gateway.service.blockTrouble = "someone else admits a patient";
    await block(page, "Manutenção");

    await expect(notice(page, "O leito 201-A mudou antes da sua confirmação.")).toBeFocused();
    await expect(card(page)).toContainText("Beto Modelo");
  });
});

test.describe("without an answer", () => {
  test("it was saved: reading the bed is enough", async ({ page, gateway }) => {
    await open(page, "212-A");
    gateway.service.cleaningTrouble = "saved, but the answer is lost";
    await button(page, "Liberar leito").click();
    await button(page, "Sim, liberar").click();
    await expect(notice(page, UNKNOWN)).toBeFocused();
    await expect(button(page, "Bloquear leito")).toHaveCount(0);

    await button(page, "Conferir agora").click();
    await expect(notice(page, "O leito 212-A já está no estado “livre”.")).toBeFocused();
    expect(gateway.service.steps).toEqual(["release"]);
  });

  test("it was not saved: what was written is kept, also after looking at another bed", async ({ page, gateway }) => {
    await open(page, "201-A");
    gateway.service.blockTrouble = "not saved, and the answer is lost";
    await block(page, "Manutenção", "Grade solta");
    await expect(notice(page, UNKNOWN)).toBeFocused();

    await bed(page, "203-A").click();
    await bed(page, "201-A").click();
    await expect(notice(page, UNKNOWN)).toBeVisible();
    await expect(bed(page, "201-A")).toBeFocused();

    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeFocused();
    await button(page, "Bloquear leito").click();
    await expect(dialog(page, "Bloquear leito").getByLabel("Detalhe")).toHaveValue("Grade solta");
    await dialog(page, "Bloquear leito").getByRole("button", { name: "Bloquear leito" }).click();
    await expect(notice(page, "O leito 201-A foi bloqueado.")).toBeFocused();
    expect(gateway.service.blockings).toHaveLength(2);
  });

  test("while reading also fails, the doubt stays", async ({ page, gateway }) => {
    await open(page, "204-A");
    gateway.failWith("no connection");
    await button(page, "Desbloquear leito").click();
    await button(page, "Sim, desbloquear").click();
    await button(page, "Conferir agora").click();
    await expect(card(page).getByRole("alert")).toHaveText("Ainda sem resposta. Confira de novo em instantes.");

    gateway.failWith(null);
    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeFocused();
  });
});

test("with the service stopped, the window keeps what was written", async ({ page, gateway }) => {
  await open(page, "201-A");
  await gateway.service.stop();
  await block(page, "Falta de equipe", "Turno da noite");
  const window = dialog(page, "Bloquear leito");
  await expect(window.getByRole("alert")).toContainText("Nada foi gravado");
  await expect(window.getByLabel("Detalhe")).toHaveValue("Turno da noite");

  await gateway.service.start();
  await window.getByRole("button", { name: "Bloquear leito" }).click();
  await expect(notice(page, "O leito 201-A foi bloqueado.")).toBeFocused();
});

test.describe("the map reads itself again", () => {
  test("after 30 seconds, and the focus is not lost when its button is gone", async ({ page, gateway }) => {
    await page.clock.install();
    await open(page, "212-A");
    await button(page, "Liberar leito").focus();
    gateway.service.takeStep("212", "A", "release");
    await page.clock.runFor(PAUSE);

    await expect(bed(page, "212-A")).toHaveAccessibleName("Leito 212-A, livre");
    await expect(card(page).getByRole("heading", { name: "Leito 212-A" })).toBeFocused();
  });

  test("not while someone writes, and nothing written is lost", async ({ page, gateway }) => {
    await page.clock.install();
    await open(page, "201-A");
    await button(page, "Bloquear leito").click();
    const note = dialog(page, "Bloquear leito").getByLabel("Detalhe");
    await note.fill("Grade solta");
    gateway.service.takeStep("212", "A", "release");
    await page.clock.runFor(PAUSE * 2);

    await expect(note).toHaveValue("Grade solta");
    await expect(note).toBeFocused();
    await page.keyboard.press("Escape");
    // The map only reads again after the window has left the page.
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(page.locator("[data-bed][data-state=awaiting_release]")).toHaveCount(1);
    await page.clock.runFor(PAUSE);
    await expect(page.locator("[data-bed][data-state=awaiting_release]")).toHaveCount(0);
  });

  test("not while the page is hidden, and at once when it comes back", async ({ page, gateway }) => {
    await page.clock.install();
    await open(page, "212-A");
    const show = (state: string) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { value, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await show("hidden");
    gateway.service.takeStep("212", "A", "release");
    await page.clock.runFor(PAUSE * 2);
    await expect(bed(page, "212-A")).toHaveAccessibleName("Leito 212-A, aguardando liberação");

    await show("visible");
    await expect(bed(page, "212-A")).toHaveAccessibleName("Leito 212-A, livre");
  });

  test("a failure keeps the map and says how old it is", async ({ page, gateway }) => {
    await open(page, "212-A");
    gateway.failWith("HTTP 502");
    await button(page, "Atualizar").click();
    await expect(page.getByRole("alert")).toContainText("Não foi possível atualizar. Os dados são das");
    await expect(bed(page, "212-A")).toBeVisible();

    gateway.failWith(null);
    await button(page, "Tentar de novo").click();
    await expect(page.getByText(/^Atualizado às \d\d:\d\d$/)).toBeVisible();
    await expect(button(page, "Atualizar")).toBeFocused();
  });
});

test("everything works with the keyboard", async ({ page }) => {
  await open(page, "212-A");
  await bed(page, "212-A").focus();
  const tab = () => page.keyboard.press("Tab");
  await tab();
  await expect(button(page, "Fechar o leito")).toBeFocused();
  await tab();
  await page.keyboard.press("Enter");
  await expect(button(page, "Sim, liberar")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(button(page, "Liberar leito")).toBeFocused();

  await tab();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(dialog(page, "Reprovar limpeza").locator(":focus")).toHaveCount(1);
  await dialog(page, "Reprovar limpeza").getByLabel("O que precisa ser refeito?").focus();
  await page.keyboard.type("Falta o banheiro");
  await tab();
  await tab();
  await page.keyboard.press("Enter");
  await expect(notice(page, "A limpeza do leito 212-A foi reprovada.")).toBeFocused();
});

for (const theme of ["dark", "light"]) {
  test(`the ${theme} theme has enough contrast in the card and in the window`, async ({ page, gateway }) => {
    await open(page, "212-A");
    if (theme === "light") await button(page, "Usar tema claro").click();
    const check = async (place: string) => {
      const { checked, problems } = await lowContrast(page, place);
      expect(checked).toBeGreaterThan(5);
      expect(problems).toEqual([]);
    };
    await check("aside");
    await button(page, "Reprovar limpeza").click();
    await page.getByRole("dialog").getByRole("button", { name: "Reprovar limpeza" }).click();
    await check("dialog");
    await page.keyboard.press("Escape");
    gateway.service.cleaningTrouble = "not saved, and the answer is lost";
    await button(page, "Liberar leito").click();
    await check("aside");
    await button(page, "Sim, liberar").click();
    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeVisible();
    await check("aside");
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("the card and the window fit the width", async ({ page }) => {
    await open(page, "212-A");
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    await expect(button(page, "Liberar leito")).toBeInViewport({ ratio: 1 });
    expect(await overflow()).toBe(0);
    await button(page, "Reprovar limpeza").tap();
    const size = await dialog(page, "Reprovar limpeza").boundingBox();
    expect(size).toMatchObject({ x: 0, y: 0, width: 360 });
    expect(await overflow()).toBe(0);
  });
});
