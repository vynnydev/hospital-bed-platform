import { expect, type Page } from "@playwright/test";

import { answerYes, bed, button, card, dialog, notice, open } from "./map-page.ts";

/**
 * The steps that close the cycle of a bed, only with the screens.
 * They run with the simulated service in every change, and with the database in the CI.
 * Each step opens the page again, so what it finds was saved by the one before.
 */
export async function closeTheCycle(page: Page, name: string, patient: string) {
  await open(page, name);
  await button(page, "Internar paciente").click();
  await page.getByRole("radio", { name: patient }).check();
  await button(page, "Confirmar internação").click();
  await expect(page.getByText(`Internação gravada: ${patient}`)).toBeVisible();

  await open(page, name);
  await expect(card(page)).toContainText(patient);
  await answerYes(page, "Registrar alta", "Sim, registrar");
  await expect(notice(page, "Alta registrada.")).toBeVisible();

  await open(page, name);
  await expect(card(page)).toContainText("Alta dada");
  await button(page, "Confirmar saída").click();
  await dialog(page, "Confirmar saída").getByRole("button", { name: "Confirmar saída" }).click();
  await expect(notice(page, "Saída registrada.")).toBeVisible();

  await clean(page, name);
  await open(page, name);
  await button(page, "Reprovar limpeza").click();
  const window = dialog(page, "Reprovar limpeza");
  await window.getByLabel("O que precisa ser refeito?").fill("Falta limpar o banheiro");
  await window.getByRole("button", { name: "Reprovar limpeza" }).click();
  await expect(notice(page, `A limpeza do leito ${name} foi reprovada.`)).toBeVisible();

  await clean(page, name, "Falta limpar o banheiro");
  await open(page, name);
  await answerYes(page, "Liberar leito", "Sim, liberar");
  await expect(notice(page, `O leito ${name} foi liberado.`)).toBeVisible();

  await open(page, name);
  await expect(bed(page, name)).toHaveAccessibleName(`Leito ${name}, livre`);
  await expect(button(page, "Internar paciente")).toBeVisible();
}

async function clean(page: Page, name: string, reasonOfTheRejection = "") {
  await page.goto("/limpeza");
  await expect(page.getByRole("region", { name: "Na fila" })).toContainText(reasonOfTheRejection);
  await answerYes(page, `Iniciar limpeza do leito ${name}`, "Sim, iniciar");
  await expect(button(page, `Concluir limpeza do leito ${name}`)).toBeVisible();

  await page.reload();
  await answerYes(page, `Concluir limpeza do leito ${name}`, "Sim, concluir");
  await expect(button(page, `Concluir limpeza do leito ${name}`)).toHaveCount(0);
}

export async function blockAndUnblock(page: Page, name: string) {
  await open(page, name);
  await button(page, "Bloquear leito").click();
  const window = dialog(page, "Bloquear leito");
  await window.getByLabel("Manutenção").check();
  await window.getByLabel("Detalhe").fill("Grade solta");
  await window.getByRole("button", { name: "Bloquear leito" }).click();
  await expect(notice(page, `O leito ${name} foi bloqueado.`)).toBeVisible();

  await open(page, name);
  await expect(card(page)).toContainText("Grade solta");
  await answerYes(page, "Desbloquear leito", "Sim, desbloquear");
  await expect(notice(page, `O leito ${name} foi desbloqueado.`)).toBeVisible();

  await open(page, name);
  await expect(bed(page, name)).toHaveAccessibleName(`Leito ${name}, aguardando limpeza`);
}
