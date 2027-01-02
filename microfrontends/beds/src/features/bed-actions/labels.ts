import type { BedState } from "../bed-map/bed-map";
import { STATES } from "../bed-map/labels";

import {
  type BlockReason,
  type Kind,
  type QuickCommand,
  type Refusal,
  RESULT,
  type StayCommand,
  type Target,
} from "./bed-actions";

export interface Notice {
  title: string;
  text: string;
  isGood?: boolean;
}

/** Without login, the screen says the role, and never invents a name. */
export const MANAGER = "Você registra como gestão de leitos, usuário de demonstração.";
export const NURSING = "Você registra como enfermagem, usuário de demonstração.";

const SAVING = "Gravando…";

export const ACTIONS: Record<Kind, { verb: string; busy: string; who: string; done: string }> = {
  release: {
    verb: "Liberar leito",
    busy: "Liberando…",
    who: NURSING,
    done: "Ele já pode receber um paciente.",
  },
  reject: {
    verb: "Reprovar limpeza",
    busy: "Reprovando…",
    who: NURSING,
    done: "Ele voltou para a fila, e a equipe de limpeza lê o motivo.",
  },
  block: {
    verb: "Bloquear leito",
    busy: "Bloqueando…",
    who: MANAGER,
    done: "Ninguém pode usar o leito até o desbloqueio.",
  },
  unblock: {
    verb: "Desbloquear leito",
    busy: "Desbloqueando…",
    who: MANAGER,
    done: "Ele ainda não está livre: foi para a fila de limpeza.",
  },
  plan: { verb: "Salvar data", busy: SAVING, who: NURSING, done: "É uma previsão. A alta ainda não foi registrada." },
  unplan: { verb: "Tirar a data", busy: SAVING, who: NURSING, done: "A internação está sem previsão de alta." },
  order: {
    verb: "Registrar alta",
    busy: "Registrando…",
    who: NURSING,
    done: "O leito continua ocupado até você confirmar a saída.",
  },
  cancel: {
    verb: "Cancelar alta",
    busy: "Cancelando…",
    who: NURSING,
    done: "O paciente continua no leito, com a internação ativa.",
  },
  depart: {
    verb: "Confirmar saída",
    busy: "Confirmando…",
    who: NURSING,
    done: "O leito está na fila de limpeza.",
  },
};

export const QUESTIONS: Record<
  QuickCommand["kind"],
  { yes: string; text: string; ask: (target: Target) => string }
> = {
  release: {
    yes: "Sim, liberar",
    text: "Ele fica livre para receber um paciente.",
    ask: ({ name }) => `Você conferiu o ${name}?`,
  },
  unblock: {
    yes: "Sim, desbloquear",
    text: "Ele ainda não fica livre: vai para a fila de limpeza.",
    ask: ({ name }) => `Desbloquear o ${name}?`,
  },
  order: {
    yes: "Sim, registrar",
    text: ACTIONS.order.done,
    ask: ({ stay, name }) => `Registrar a alta de ${stay?.patient.name ?? `quem está no ${name}`}?`,
  },
};

export const REASONS: Record<BlockReason, string> = {
  maintenance: "Manutenção",
  isolation: "Isolamento",
  staff_shortage: "Falta de equipe",
  other: "Outro",
};

/** What blocking does to a bed that was on its way to be available. */
export const BLOCK_EFFECTS: Partial<Record<BedState, string>> = {
  available: "Ao desbloquear, o leito passa pela limpeza antes de ficar livre.",
  awaiting_cleaning: "O leito sai da fila de limpeza. Ao desbloquear, ele volta para a fila.",
  cleaning:
    "Este leito está em limpeza. Se você bloquear, a limpeza é cancelada. Ao desbloquear, o leito volta para a fila.",
  awaiting_release:
    "A conferência fica sem efeito. Ao desbloquear, o leito volta para a fila de limpeza.",
};

/** Why the service said no, when the state of the bed does not explain it. */
export const REFUSALS: Record<Refusal, string> = {
  step_changed: "A limpeza mudou enquanto você confirmava.",
  task_closed: "Esta limpeza já foi encerrada.",
  bed_occupied: "O leito tem paciente. Ele só pode ser bloqueado depois da saída.",
  bed_reserved: "O leito está reservado. A reserva precisa ser cancelada antes.",
  already_blocked: "O leito já está bloqueado.",
  not_blocked: "O leito já está desbloqueado.",
  note_required: "Escreva o motivo.",
  not_found: "O leito, a limpeza ou a internação não existe mais.",
  admission_closed: "A saída já foi registrada.",
  bed_changed: "O paciente trocou de leito.",
  discharge_not_ordered: "A alta não está registrada. Registre a alta antes de confirmar a saída por alta.",
  discharge_already_ordered: "A alta já foi registrada. Para mudar a previsão, cancele a alta antes.",
  reason_required: "Escreva o motivo.",
  invalid_date: "A data não pode ser antes da internação.",
};

/** The actions about the bed. The ones about the admission are in discharge-labels.ts. */
export type BedKind = Exclude<Kind, StayCommand["kind"]>;

const stateInText = (state: BedState) => STATES[state].label.toLowerCase();

export const succeeded = (kind: BedKind, { name }: Target): Notice => ({
  title: {
    release: `O ${name} foi liberado.`,
    reject: `A limpeza do ${name} foi reprovada.`,
    block: `O ${name} foi bloqueado.`,
    unblock: `O ${name} foi desbloqueado.`,
  }[kind],
  text: ACTIONS[kind].done,
  isGood: true,
});

/**
 * What to tell after a refusal, or after an answer that was lost (`reason` is null).
 * It says how the bed is, and never who changed it: the first try may have been saved late.
 */
export function explain(kind: BedKind, { name, state }: Target, now: BedState, reason: Refusal | null): Notice {
  const verb = ACTIONS[kind].verb.toLowerCase();
  if (now === state) {
    return {
      title: "Nada foi gravado.",
      text: reason ? REFUSALS[reason] : `O ${name} está como antes. Se ainda for o caso, confirme de novo.`,
    };
  }
  if (now === RESULT[kind]) {
    return {
      title: `O ${name} já está no estado “${stateInText(now)}”.`,
      text: `É o resultado de “${verb}”. Não precisa repetir.`,
    };
  }
  return {
    title: `O ${name} mudou antes da sua confirmação.`,
    text: `Agora o estado dele é “${stateInText(now)}”, e não “${stateInText(state)}”. Veja as ações de agora.`,
  };
}
