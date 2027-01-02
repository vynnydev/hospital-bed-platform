import type { CleaningTask, Refusal, WorkState } from "./cleaning";

export interface Notice {
  title: string;
  text: string;
}

/** Without login, the screen says the role, and never invents a name. */
export const WHO = "limpeza, usuário de demonstração";

export const ACTIONS: Record<
  WorkState,
  { verb: string; yes: string; busy: string; ask: (bed: string) => string }
> = {
  awaiting_cleaning: {
    verb: "Iniciar limpeza",
    yes: "Sim, iniciar",
    busy: "Iniciando…",
    ask: (bed) => `Você vai limpar o ${bed} agora?`,
  },
  cleaning: {
    verb: "Concluir limpeza",
    yes: "Sim, concluir",
    busy: "Concluindo…",
    ask: (bed) => `A limpeza do ${bed} terminou?`,
  },
};

/** Why the service said no, when the queue itself does not explain it. */
export const REFUSALS: Record<Refusal, string> = {
  step_changed: "O leito mudou enquanto você confirmava. Veja a lista atualizada.",
  task_closed: "Esta limpeza já foi encerrada: o leito foi liberado ou bloqueado.",
  note_required: "Falta escrever o motivo.",
  not_found: "Esta limpeza não existe mais.",
};

export const bedLabel = ({ roomName, bedName }: CleaningTask) => `Leito ${roomName}-${bedName}`;

/** In the middle of a sentence. The name of the bed keeps its capital letter. */
export const bedInText = (task: CleaningTask) => bedLabel(task).replace("Leito", "leito");

/**
 * What to tell after a refusal, or after an answer that was lost (`reason` is null).
 * It says what happened to the bed, and never who did it: the first try may have been saved late.
 */
export function explain(
  before: CleaningTask,
  after: CleaningTask | undefined,
  isBlocked: boolean,
  reason: Refusal | null,
): Notice {
  const bed = bedInText(before);
  if (!after) {
    return isBlocked
      ? { title: `O ${bed} foi bloqueado.`, text: "A gestão de leitos cancelou esta limpeza. Escolha outro leito." }
      : { title: `O ${bed} saiu da limpeza.`, text: REFUSALS[reason ?? "task_closed"] };
  }
  if (after.state === before.state) {
    return {
      title: "Nada foi gravado.",
      text: reason ? REFUSALS[reason] : `O ${bed} está como antes. Confirme de novo.`,
    };
  }
  return {
    cleaning: {
      title: `A limpeza do ${bed} já foi iniciada.`,
      text: "Se não foi você, escolha outro leito da fila.",
    },
    awaiting_release: {
      title: `A limpeza do ${bed} já foi concluída.`,
      text: "Agora a enfermagem confere o leito.",
    },
    awaiting_cleaning: {
      title: `A limpeza do ${bed} foi reprovada.`,
      text: "O leito voltou para a fila, com o motivo.",
    },
  }[after.state];
}

/** The time between the two. The clock of this device may be a little behind, and never shows less than zero. */
export function waited(since: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(since)) / 60_000);
  if (minutes < 1) return "menos de 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 dia" : `${days} dias`;
}

export const timeOf = (date: Date) =>
  date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
