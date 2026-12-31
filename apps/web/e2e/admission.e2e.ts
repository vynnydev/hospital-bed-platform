import { expect, type Page } from "@playwright/test";

import { test } from "./simulated-gateway.ts";

const bed = (page: Page, name: string) => page.getByRole("button", { name: `Leito ${name},` });
const button = (page: Page, name: string) => page.getByRole("button", { name });
const card = (page: Page) => page.getByRole("complementary", { name: "Leito escolhido" });
const dialog = (page: Page) => page.getByRole("dialog");
const patient = (page: Page, name: string) => dialog(page).getByRole("radio", { name });
const title = (page: Page, name: string) => dialog(page).getByRole("heading", { name });
const reason = (page: Page) => dialog(page).getByLabel("Por que seguir mesmo assim?");

const UNKNOWN = "Não sabemos se a internação foi gravada";

/** Opens the window for the free bed 201-A, on the second floor. */
async function openWindow(page: Page) {
  await page.goto("/");
  await page.getByRole("group", { name: "Andar" }).getByRole("button", { name: "2º andar" }).click();
  await bed(page, "201-A").click();
  await button(page, "Internar paciente").click();
  await expect(patient(page, "Íris Modelo")).toBeVisible();
}

async function expectAdmitted(page: Page, bedName: string, name = "Íris Modelo") {
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText(`Internação gravada: ${name}, leito ${bedName}.`)).toBeFocused();
  await expect(page.getByRole("button", { name: `Leito ${bedName}, ocupado` })).toBeVisible();
  await expect(card(page)).toContainText(name);
}

test("admitting a patient changes the map, the count and the card", async ({ page, gateway, problems }) => {
  await openWindow(page);
  await expect(dialog(page).getByRole("radio")).toHaveCount(2);
  await expect(dialog(page).getByRole("radio").first()).toHaveAccessibleName(/Íris Modelo.*Feminino/);

  await patient(page, "Íris Modelo").check();
  await expect(dialog(page)).toContainText("Sem alerta.");
  await button(page, "Confirmar internação").click();

  await expectAdmitted(page, "201-A");
  await expect(page.getByRole("button", { name: "2 Ocupado" })).toBeVisible();
  // The name is only in the card, never on the map.
  await expect(page.getByRole("region", { name: "UTI" })).not.toContainText("Íris");
  expect(gateway.service.admissions).toHaveLength(1);
  expect(problems).toEqual([]);
});

test("a warning asks for a reason, and nothing is sent without it", async ({ page, gateway }) => {
  await openWindow(page);
  await patient(page, "Davi Exemplo").check();
  await expect(dialog(page)).toContainText("tem paciente do gênero feminino. Davi Exemplo informou masculino.");
  await expect(dialog(page)).toContainText("Davi Exemplo precisa de cirurgia.");

  await reason(page).fill("   ");
  await button(page, "Confirmar internação").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Escreva a justificativa");
  await expect(reason(page)).toBeFocused();
  expect(gateway.service.admissions).toHaveLength(0);

  await reason(page).fill("Único leito livre do andar.");
  await button(page, "Confirmar internação").click();

  await expectAdmitted(page, "201-A", "Davi Exemplo");
  expect(gateway.service.admissions[0]?.justification).toBe("Único leito livre do andar.");
});

test("when someone takes the bed first, the patient stays and other beds appear", async ({ page, gateway }) => {
  await openWindow(page);
  await patient(page, "Íris Modelo").check();
  gateway.service.trouble = "someone else takes the bed";
  await button(page, "Confirmar internação").click();

  await expect(title(page, "O leito 201-A não está mais livre")).toBeFocused();
  await expect(dialog(page)).toContainText("Íris Modelo");
  // The same floor comes before the others.
  await expect(dialog(page).getByRole("radio")).toHaveCount(2);
  await expect(dialog(page).getByRole("radio").first()).toHaveAccessibleName(/Leito 212-B/);

  await patient(page, "Leito 101-A").check();
  await button(page, "Confirmar internação").click();

  // The map goes to the floor of the new bed.
  await expectAdmitted(page, "101-A");
});

test("a patient admitted elsewhere leaves the list, with an explanation", async ({ page, gateway }) => {
  await openWindow(page);
  await patient(page, "Íris Modelo").check();
  gateway.service.trouble = "the patient was admitted elsewhere";
  await button(page, "Confirmar internação").click();

  await expect(dialog(page).getByRole("alert").first()).toContainText("já tem uma internação aberta");
  await expect(patient(page, "Íris Modelo")).toHaveCount(0);
  await expect(patient(page, "Davi Exemplo")).toBeVisible();
});

test("a warning that appears late keeps the patient and asks for the reason", async ({ page, gateway }) => {
  await openWindow(page);
  await patient(page, "Íris Modelo").check();
  gateway.service.trouble = "the room changed";
  await button(page, "Confirmar internação").click();

  await expect(patient(page, "Íris Modelo")).toBeChecked();
  await reason(page).fill("Combinado com as duas pacientes.");
  await button(page, "Confirmar internação").click();

  await expectAdmitted(page, "201-A");
});

test.describe("without an answer", () => {
  test("the only way forward is to read the bed: it was saved", async ({ page, gateway }) => {
    await openWindow(page);
    await patient(page, "Íris Modelo").check();
    gateway.service.trouble = "saved, but the answer is lost";
    await button(page, "Confirmar internação").click();

    await expect(title(page, UNKNOWN)).toBeFocused();
    await expect(button(page, "Confirmar internação")).toHaveCount(0);
    await button(page, "Conferir agora").click();

    await expectAdmitted(page, "201-A");
    expect(gateway.service.admissions).toHaveLength(1);
  });

  test("it was not saved: the choice and the reason are kept for a new try", async ({ page, gateway }) => {
    await openWindow(page);
    await patient(page, "Davi Exemplo").check();
    await reason(page).fill("Único leito livre.");
    gateway.service.trouble = "not saved, and the answer is lost";
    await button(page, "Confirmar internação").click();
    await expect(title(page, UNKNOWN)).toBeVisible();
    await button(page, "Conferir agora").click();

    await expect(dialog(page)).toContainText("Ninguém está no leito 201-A.");
    await expect(patient(page, "Davi Exemplo")).toBeChecked();
    await expect(reason(page)).toHaveValue("Único leito livre.");
    // Nothing is sent again until the person confirms.
    expect(gateway.service.admissions).toHaveLength(1);
    await button(page, "Confirmar internação").click();

    await expectAdmitted(page, "201-A", "Davi Exemplo");
    expect(gateway.service.admissions).toHaveLength(2);
  });

  test("it was saved after the bed was read: the refusal is not blamed on someone else", async ({
    page,
    gateway,
  }) => {
    await openWindow(page);
    await patient(page, "Íris Modelo").check();
    gateway.service.trouble = "saved late, just before the next try";
    await button(page, "Confirmar internação").click();
    await button(page, "Conferir agora").click();
    await expect(dialog(page)).toContainText("Ninguém está no leito 201-A.");

    // The service refuses this try: the bed is taken, by this same patient.
    await button(page, "Confirmar internação").click();

    await expectAdmitted(page, "201-A");
    expect(gateway.service.admissions).toHaveLength(2);
  });

  test("the network fails: reading also fails, and the doubt stays", async ({ page, gateway }) => {
    await openWindow(page);
    await patient(page, "Íris Modelo").check();
    gateway.failWith("no connection");
    await button(page, "Confirmar internação").click();
    await expect(title(page, UNKNOWN)).toBeVisible();
    await button(page, "Conferir agora").click();
    await expect(dialog(page).getByRole("alert")).toContainText("Ainda sem resposta");
    await expect(button(page, "Confirmar internação")).toHaveCount(0);

    gateway.failWith(null);
    await button(page, "Conferir agora").click();
    await expect(dialog(page)).toContainText("Ninguém está no leito 201-A.");
    await button(page, "Confirmar internação").click();

    await expectAdmitted(page, "201-A");
  });

  test("closing the window does not hide the doubt", async ({ page, gateway }) => {
    await openWindow(page);
    await patient(page, "Íris Modelo").check();
    gateway.service.trouble = "saved, but the answer is lost";
    await button(page, "Confirmar internação").click();
    await expect(title(page, UNKNOWN)).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByText("Internação sem resposta: Íris Modelo, leito 201-A.")).toBeFocused();
    await expect(page.getByRole("button", { name: "Leito 201-A, ocupado" })).toBeVisible();
    await expect(card(page)).toContainText("Íris Modelo");
  });
});

test("when the service is stopped, nothing was saved and trying again works", async ({ page, gateway }) => {
  await openWindow(page);
  await patient(page, "Íris Modelo").check();
  await gateway.service.stop();
  await button(page, "Confirmar internação").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Nada foi gravado");

  await gateway.service.start();
  await button(page, "Confirmar internação").click();

  await expectAdmitted(page, "201-A");
  expect(gateway.service.admissions).toHaveLength(1);
});

test("everything works with the keyboard, and closing returns to the same place", async ({ page }) => {
  await openWindow(page);
  await expect(title(page, "Internar paciente")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "Internar paciente")).toBeFocused();
  // The focus comes back a moment before the old window leaves the page, and no person is that fast.
  await expect(page.locator("dialog")).toHaveCount(0);

  await page.keyboard.press("Enter");
  await expect(patient(page, "Íris Modelo")).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(patient(page, "Íris Modelo")).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(button(page, "Voltar ao mapa")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await expectAdmitted(page, "201-A");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("the window fills the screen and nothing leaves the width", async ({ page }) => {
    await openWindow(page);
    await patient(page, "Davi Exemplo").tap();

    await expect(button(page, "Confirmar internação")).toBeInViewport();
    const size = await dialog(page).evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      overflow: node.scrollWidth - node.clientWidth,
    }));
    expect(size).toEqual({ width: 360, overflow: 0 });
  });
});
