import { expect, type Locator, type Page } from "@playwright/test";

import { lowContrast } from "./contrast.ts";
import { answerYes, bed, button, card, dialog, notice, NURSING, open, overflow, UNKNOWN } from "./map-page.ts";
import { test } from "./simulated-gateway.ts";

const BED = "203-A";
const PATIENT = "Otto Modelo";
const LEAVE = "Confirmar saída";
const ORDER = "Registrar alta";
const CANCEL = "Cancelar alta";
const PAUSE = 30_000;

const confirm = (window: Locator, name: string) => window.getByRole("button", { name, exact: true }).click();

async function openWindow(page: Page, action: string) {
  await button(page, action).click();
  const window = dialog(page, action);
  await expect(window).toContainText(`${PATIENT}. Leito ${BED}, ocupado. UTI`);
  await expect(window).toContainText(NURSING);
  return window;
}

test("the expected day is informed, changed and removed, and the discharge is not ordered", async ({
  page,
  gateway,
}) => {
  await open(page, BED);
  await expect(card(page)).toContainText("Sem data");
  const first = await openWindow(page, "Informar alta prevista");
  await confirm(first, "Salvar data");
  await expect(first.getByRole("alert")).toHaveText("Informe a data inteira.");
  await first.getByLabel("Data prevista").fill("2026-12-25");
  await confirm(first, "Salvar data");
  await expect(first.getByRole("alert")).toContainText("A data não pode ser antes da internação.");
  await expect(first.getByLabel("Data prevista")).toBeFocused();
  await first.getByLabel("Data prevista").fill("2030-01-05");
  await confirm(first, "Salvar data");
  await expect(notice(page, "Alta prevista: 05/01/2030.")).toBeFocused();

  const second = await openWindow(page, "Mudar alta prevista");
  await expect(second.getByLabel("Nova data")).toHaveValue("2030-01-05");
  await second.getByLabel("Nova data").fill("2030-02-10");
  await confirm(second, "Salvar data");
  await expect(notice(page, "Alta prevista: 10/02/2030.")).toBeFocused();

  const third = await openWindow(page, "Mudar alta prevista");
  await third.getByLabel("Tirar a data").check();
  await expect(third.getByLabel("Nova data")).toHaveCount(0);
  await confirm(third, "Tirar a data");
  await expect(notice(page, "Alta prevista retirada.")).toBeFocused();
  await expect(card(page)).toContainText("Sem data");
  await expect(button(page, ORDER)).toBeVisible();
  expect(gateway.service.stayChanges).toEqual(
    ["2030-01-05", "2030-02-10", null].map((date) => ({ what: "expected-discharge", date })),
  );
});

test("a discharge is ordered, the patient leaves, and the bed waits for cleaning", async ({
  page,
  gateway,
  problems,
}) => {
  await open(page, BED);
  await button(page, ORDER).click();
  await expect(card(page)).toContainText(`Registrar a alta de ${PATIENT}?`);
  await expect(card(page)).toContainText("O leito continua ocupado até você confirmar a saída.");
  expect(gateway.service.stayChanges).toEqual([]);
  await button(page, "Sim, registrar").click();
  await expect(notice(page, "Alta registrada.")).toBeFocused();
  await expect(card(page)).toContainText(/Alta dadaHoje, às \d\d:\d\d/);
  await expect(bed(page, BED)).toHaveAccessibleName(`Leito ${BED}, ocupado`);

  const window = await openWindow(page, LEAVE);
  await expect(window.getByRole("radio", { name: "Alta" })).toBeChecked();
  await expect(window.getByRole("radio")).toHaveCount(5);
  await confirm(window, LEAVE);
  await expect(notice(page, "Saída registrada.")).toBeFocused();
  await expect(bed(page, BED)).toHaveAccessibleName(`Leito ${BED}, aguardando limpeza`);
  await expect(card(page)).not.toContainText(PATIENT);
  expect(gateway.service.stayChanges).toEqual([
    { what: "discharge" },
    { what: "departure", reason: "discharge" },
  ]);
  expect(problems).toEqual([]);

  await page.getByRole("link", { name: "Limpeza" }).click();
  await expect(page.getByRole("region", { name: "Na fila" })).toContainText(`Leito ${BED}`);
  await expect(page.locator("main")).not.toContainText(PATIENT);
});

test("a discharge is cancelled with a reason", async ({ page, gateway }) => {
  gateway.service.changeStay("discharge");
  await open(page, BED);
  const window = await openWindow(page, CANCEL);
  await confirm(window, CANCEL);
  await expect(window.getByRole("alert")).toHaveText("Escreva o motivo para cancelar a alta.");
  await window.getByLabel("Por que cancelar a alta?").fill("Transporte só amanhã");
  await confirm(window, CANCEL);

  await expect(notice(page, "Alta cancelada.")).toBeFocused();
  await expect(card(page)).not.toContainText("Alta dada");
  await expect(button(page, ORDER)).toBeVisible();
  expect(gateway.service.stayChanges).toEqual([{ what: "discharge/cancel", reason: "Transporte só amanhã" }]);
});

test("without the discharge, the patient leaves for one of the other four reasons", async ({ page }) => {
  await open(page, BED);
  const window = await openWindow(page, LEAVE);
  await expect(window.getByRole("radio", { name: "Alta" })).toBeDisabled();
  await expect(window).toContainText("Só depois de registrar a alta");
  await confirm(window, LEAVE);
  await expect(window.getByRole("alert")).toHaveText("Escolha o motivo da saída.");
  await expect(window.getByRole("radio", { name: "Desistência do tratamento" })).toBeFocused();
});

for (const [label, reason] of [
  ["Desistência do tratamento", "withdrawal"],
  ["Evasão", "evasion"],
  ["Transferência para outro hospital", "external_transfer"],
  ["Óbito", "death"],
] as const) {
  test(`the screen says the same words for every reason: ${reason}`, async ({ page, gateway }) => {
    await open(page, BED);
    const window = await openWindow(page, LEAVE);
    await window.getByRole("radio", { name: label }).check();
    await confirm(window, LEAVE);
    await expect(notice(page, "Saída registrada.")).toHaveText("Saída registrada.O leito está na fila de limpeza.");
    expect(gateway.service.stayChanges).toEqual([{ what: "departure", reason }]);
  });
}

test.describe("when someone acts first", () => {
  test("the same discharge is not asked again", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.changeStay("discharge");
    await answerYes(page, ORDER, "Sim, registrar");
    await expect(notice(page, "A alta já está registrada.")).toBeFocused();
    await expect(button(page, CANCEL)).toBeVisible();
  });

  test("a date after the discharge is refused with the way out", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.changeStay("discharge");
    const window = await openWindow(page, "Informar alta prevista");
    await window.getByLabel("Data prevista").fill("2030-01-05");
    await confirm(window, "Salvar data");
    await expect(notice(page, "A internação mudou antes da sua confirmação.")).toBeFocused();
    await expect(card(page)).toContainText("cancele a alta antes");
  });

  test("a discharge cancelled meanwhile does not let the patient leave by discharge", async ({ page, gateway }) => {
    gateway.service.changeStay("discharge");
    await open(page, BED);
    gateway.service.changeStay("discharge/cancel");
    await confirm(await openWindow(page, LEAVE), LEAVE);
    await expect(notice(page, "A internação mudou antes da sua confirmação.")).toBeFocused();
    await expect(card(page)).toContainText("Registre a alta antes");
    await expect(bed(page, BED)).toHaveAccessibleName(`Leito ${BED}, ocupado`);
  });

  test("the patient already left", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.changeStay("departure");
    await answerYes(page, ORDER, "Sim, registrar");
    await expect(notice(page, `O paciente não está mais no leito ${BED}.`)).toBeFocused();
    await expect(card(page)).toContainText("A saída já foi registrada.");
    await expect(button(page, "Bloquear leito")).toBeVisible();
  });

  test("the patient changed beds", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.stayTrouble = "the patient changed beds";
    await answerYes(page, ORDER, "Sim, registrar");
    await expect(card(page)).toContainText("O paciente trocou de leito.");
  });
});

test.describe("without an answer", () => {
  test("the departure was saved: reading the bed is enough", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.stayTrouble = "saved, but the answer is lost";
    const window = await openWindow(page, LEAVE);
    await window.getByRole("radio", { name: "Evasão" }).check();
    await confirm(window, LEAVE);
    await expect(notice(page, UNKNOWN)).toBeFocused();
    await expect(button(page, LEAVE)).toHaveCount(0);

    await button(page, "Conferir agora").click();
    await expect(notice(page, `O paciente não está mais no leito ${BED}.`)).toBeFocused();
    await expect(card(page)).toContainText("Não repita a ação.");
    expect(gateway.service.stayChanges).toHaveLength(1);
  });

  test("the cancellation was not saved: what was written is kept", async ({ page, gateway }) => {
    gateway.service.changeStay("discharge");
    await open(page, BED);
    gateway.service.stayTrouble = "not saved, and the answer is lost";
    const window = await openWindow(page, CANCEL);
    await window.getByLabel("Por que cancelar a alta?").fill("Transporte só amanhã");
    await confirm(window, CANCEL);
    await button(page, "Conferir agora").click();
    await expect(notice(page, "Nada foi gravado.")).toBeFocused();

    const again = await openWindow(page, CANCEL);
    await expect(again.getByLabel("Por que cancelar a alta?")).toHaveValue("Transporte só amanhã");
  });

  test("the discharge was saved: the card says so, and asks nothing again", async ({ page, gateway }) => {
    await open(page, BED);
    gateway.service.stayTrouble = "saved, but the answer is lost";
    await answerYes(page, ORDER, "Sim, registrar");
    await button(page, "Conferir agora").click();
    await expect(notice(page, "A alta já está registrada.")).toBeFocused();
    expect(gateway.service.stayChanges).toHaveLength(1);
  });

  test("with the service stopped, the window keeps the date", async ({ page, gateway }) => {
    await open(page, BED);
    const window = await openWindow(page, "Informar alta prevista");
    await window.getByLabel("Data prevista").fill("2030-01-05");
    await gateway.service.stop();
    await confirm(window, "Salvar data");
    await expect(window.getByRole("alert")).toContainText("Nada foi gravado");

    await gateway.service.start();
    await confirm(window, "Salvar data");
    await expect(notice(page, "Alta prevista: 05/01/2030.")).toBeFocused();
  });
});

test.describe("the card reads itself again", () => {
  test("after 30 seconds, with the buttons of now and without losing the focus", async ({ page, gateway }) => {
    await page.clock.install();
    await open(page, BED);
    await button(page, ORDER).focus();
    gateway.service.changeStay("discharge");
    await page.clock.runFor(PAUSE);

    await expect(button(page, CANCEL)).toBeVisible();
    await expect(button(page, ORDER)).toHaveCount(0);
    await expect(card(page).getByRole("heading", { name: `Leito ${BED}` })).toBeFocused();
  });

  test("not while someone writes", async ({ page, gateway }) => {
    gateway.service.changeStay("discharge");
    await page.clock.install();
    await open(page, BED);
    const window = await openWindow(page, CANCEL);
    const reason = window.getByLabel("Por que cancelar a alta?");
    await reason.fill("Transporte");
    gateway.service.changeStay("departure");
    await page.clock.runFor(PAUSE * 2);
    await expect(reason).toHaveValue("Transporte");
    await expect(reason).toBeFocused();

    await page.keyboard.press("Escape");
    // The map only reads again after the window has left the page.
    await expect(page.locator("dialog")).toHaveCount(0);
    await page.clock.runFor(PAUSE);
    await expect(bed(page, BED)).toHaveAccessibleName(`Leito ${BED}, aguardando limpeza`);
  });
});

test("without reading the patient, nobody is discharged", async ({ page, gateway }) => {
  await open(page, "201-A");
  gateway.failWith("HTTP 502");
  await bed(page, BED).click();
  await expect(card(page)).toContainText("Não foi possível ler o paciente.");
  for (const action of [ORDER, LEAVE]) await expect(button(page, action)).toHaveCount(0);

  gateway.failWith(null);
  await card(page).getByRole("button", { name: "Tentar de novo" }).click();
  await expect(button(page, ORDER)).toBeVisible();
});

test("everything works with the keyboard", async ({ page }) => {
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await open(page, BED);
  await expect(button(page, ORDER)).toBeVisible();
  await bed(page, BED).focus();
  await press("Tab", "Tab");
  await expect(button(page, ORDER)).toBeFocused();
  await press("Enter");
  await expect(button(page, "Sim, registrar")).toBeFocused();
  await press("Enter");
  await expect(notice(page, "Alta registrada.")).toBeFocused();
  await expect(button(page, CANCEL)).toBeVisible();

  await press("Tab", "Enter");
  const window = dialog(page, LEAVE);
  await window.getByRole("radio", { name: "Alta" }).focus();
  await press("ArrowDown");
  await expect(window.getByRole("radio", { name: "Desistência do tratamento" })).toBeChecked();
  await press("Escape");
  await expect(button(page, LEAVE)).toBeFocused();
});

for (const theme of ["dark", "light"]) {
  test(`the ${theme} theme has enough contrast in the card and in each window`, async ({ page }) => {
    await open(page, BED);
    if (theme === "light") await button(page, "Usar tema claro").click();
    await expect(button(page, ORDER)).toBeVisible();
    const check = async (place: string) => {
      const { checked, problems } = await lowContrast(page, place);
      expect(checked).toBeGreaterThan(5);
      expect(problems).toEqual([]);
    };
    await check("aside");
    for (const action of ["Informar alta prevista", LEAVE]) {
      await openWindow(page, action);
      await check("dialog");
      await page.keyboard.press("Escape");
    }
    await answerYes(page, ORDER, "Sim, registrar");
    await expect(button(page, CANCEL)).toBeVisible();
    await check("aside");
    await openWindow(page, CANCEL);
    await check("dialog");
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("the three actions and each window fit", async ({ page }) => {
    await open(page, BED);
    for (const action of ["Informar alta prevista", LEAVE, ORDER]) {
      await expect(button(page, action)).toBeInViewport({ ratio: 1 });
    }
    expect(await overflow(page)).toBe(0);
    for (const action of ["Informar alta prevista", LEAVE]) {
      await button(page, action).tap();
      const window = dialog(page, action);
      expect(await window.boundingBox()).toMatchObject({ x: 0, y: 0, width: 360 });
      await expect(window.getByRole("button", { name: "Voltar ao mapa" })).toBeInViewport({ ratio: 1 });
      expect(await overflow(page)).toBe(0);
      await window.getByRole("button", { name: "Voltar ao mapa" }).tap();
    }
  });
});
