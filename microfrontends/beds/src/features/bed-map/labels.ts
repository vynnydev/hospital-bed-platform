import type { BedKind, BedState } from "./bed-map";

/** Text and drawing of each state. The state is never shown only by its colour. */
export const STATES: Record<BedState, { label: string; icon: string }> = {
  available: { label: "Livre", icon: "M5 12.5l4.5 4.5L19 7.5" },
  reserved: { label: "Reservado", icon: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 8v4.5l3 2" },
  occupied: {
    label: "Ocupado",
    icon: "M12 4a3.75 3.75 0 1 0 0 7.5A3.75 3.75 0 0 0 12 4M5 20c.5-3.5 3.3-5.5 7-5.5s6.5 2 7 5.5",
  },
  awaiting_cleaning: {
    label: "Aguardando limpeza",
    icon: "M7 3.5h10M7 20.5h10M8 3.5c0 5 8 6.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 6.5-8 8.5s8 3.5 8 8.5",
  },
  cleaning: { label: "Em limpeza", icon: "M12 3.5c3.5 4.2 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 2.5-6.3 6-10.5z" },
  awaiting_release: {
    label: "Aguardando liberação",
    icon: "M6 5h12v15.5H6zM9.5 3h5v4h-5zM9 13.5l2 2 4-4",
  },
  blocked: { label: "Bloqueado", icon: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M6 6l12 12" },
};

export const KINDS: Record<BedKind, string> = {
  inpatient: "Internação",
  observation: "Observação",
  extra: "Extra",
};

export const bedLabel = (roomName: string, bedName: string) => `Leito ${roomName}-${bedName}`;

/** In the middle of a sentence. The name of the bed keeps its capital letter. */
export const bedInText = (roomName: string, bedName: string) => `leito ${roomName}-${bedName}`;
