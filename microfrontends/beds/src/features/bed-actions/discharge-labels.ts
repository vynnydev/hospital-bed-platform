import type { Occupant } from "../admission/admission";

import type { DepartureReason, Now, Refusal, StayCommand, Target } from "./bed-actions";
import { ACTIONS, type Notice, REFUSALS } from "./labels";

/** The reasons of the service, in the order of the window. All of them look the same, on purpose. */
export const DEPARTURES: Record<DepartureReason, { label: string; hint?: string }> = {
  discharge: { label: "Alta", hint: "A equipe médica encerrou a internação" },
  withdrawal: { label: "Desistência do tratamento", hint: "O paciente decidiu sair e avisou a equipe" },
  evasion: { label: "Evasão", hint: "O paciente saiu sem avisar" },
  external_transfer: { label: "Transferência para outro hospital" },
  death: { label: "Óbito" },
};

/** YYYY-MM-DD of a moment. The service counts the days in this time zone. */
export const admissionDay = (moment: string | Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date(moment));

/** "Hoje, 05/01", or with the year when it is another one. Read as text: a time zone could change the day. */
export function dayText(day: string, now = new Date()): string {
  const today = admissionDay(now);
  const [year, month, date] = day.split("-");
  const short = `${date}/${month}`;
  if (day === today) return `hoje, ${short}`;
  return today.startsWith(`${year}-`) ? short : `${short}/${year}`;
}

/** "Hoje, às 13:40". */
export function momentText(moment: string, now = new Date()): string {
  const day = dayText(admissionDay(moment), now);
  const time = new Date(moment).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${day.startsWith("hoje") ? "hoje" : day}, às ${time}`;
}

export const planLabel = ({ expectedDischargeDate }: Occupant) =>
  `${expectedDischargeDate ? "Mudar" : "Informar"} alta prevista`;

/** Plain words in every case: one of the reasons to leave is a death. */
export const savedStay = (command: StayCommand): Notice => ({
  title: {
    plan: `Alta prevista: ${command.kind === "plan" ? dayText(command.date) : ""}.`,
    unplan: "Alta prevista retirada.",
    order: "Alta registrada.",
    cancel: "Alta cancelada.",
    depart: "Saída registrada.",
  }[command.kind],
  text: ACTIONS[command.kind].done,
  isGood: true,
});

/** When the admission is already as the person wanted. */
function settledAs(command: StayCommand, stay: Occupant): string | null {
  switch (command.kind) {
    case "order":
      return stay.dischargeOrderedAt && "A alta já está registrada.";
    case "cancel":
      return stay.dischargeOrderedAt ? null : "A internação já está sem alta dada.";
    case "plan":
      return stay.expectedDischargeDate === command.date
        ? `A alta prevista já é ${dayText(command.date)}.`
        : null;
    case "unplan":
      return stay.expectedDischargeDate ? null : "A internação já está sem alta prevista.";
    case "depart":
      return null;
  }
}

/** The refusals that only happen when the admission is as the person wanted. */
const SAME_RESULT: Partial<Record<Refusal, StayCommand["kind"]>> = {
  discharge_already_ordered: "order",
  discharge_not_ordered: "cancel",
};

/**
 * What to tell after a refusal, or after an answer that was lost (`reason` is null).
 * It says how the admission is, and never who changed it: the first try may have been saved late.
 */
export function explainStay(
  command: StayCommand,
  { name, stay: before }: Target,
  { stay }: Now,
  reason: Refusal | null,
): Notice {
  if (stay?.admissionId !== command.admissionId) {
    return {
      title: `O paciente não está mais no ${name}.`,
      text: reason ? REFUSALS[reason] : "Ele pode ter saído ou trocado de leito. Não repita a ação.",
    };
  }
  const settled = !reason || SAME_RESULT[reason] === command.kind ? settledAs(command, stay) : null;
  if (settled) return { title: settled, text: "Não precisa repetir." };
  const isSame =
    stay.expectedDischargeDate === before?.expectedDischargeDate &&
    stay.dischargeOrderedAt === before.dischargeOrderedAt;
  if (!isSame) {
    return {
      title: "A internação mudou antes da sua confirmação.",
      text: reason ? REFUSALS[reason] : "Veja no cartão como ela está agora.",
    };
  }
  return {
    title: "Nada foi gravado.",
    text: reason ? REFUSALS[reason] : "A internação está como antes. Se ainda for o caso, confirme de novo.",
  };
}
