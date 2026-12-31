/* The invented past of the beds, by fixed rules. The history (history.js) and the map in another moment (map-past.js) read the same events,
   as the product will read the same audit (ADR 0007). It has no name of patient. */
const bedPast = (() => {
  const NOW = new Date(2026, 11, 26, 14, 20), MINUTE = 6e4, DAY = 864e5;
  /* Always a person and the profile, never only a team. Only the end of a deadline has no person. */
  const MANAGERS = ["Paulo Serra", "Marta Modelo"].map((n) => `${n}, gestão de leitos`), NURSES = ["Diego Martins", "Joana Ensaio"].map((n) => `${n}, enfermagem`), CLEANERS = ["Sônia Alves", "Ivo Modelo"].map((n) => `${n}, limpeza`), SYSTEM = "Sistema, sem ação de uma pessoa";
  const at = (day, time) => { const [d, m] = day.split("/").map(Number), [h, min] = time.split(":").map(Number); return new Date(2026, m - 1, d, h, min); };
  /* What the other prototypes already show about these beds of the model hospital. From the newest to the oldest. */
  const KNOWN = {
    "211-B": [
      ["26/12", "09:15", "occupied", "admission", "Alta prevista confirmada para hoje", NURSES[0]], ["24/12", "16:40", "occupied", "admission", "Alta prevista mudou de 28/12 para 26/12", NURSES[0]],
      ["21/12", "10:20", "occupied", "admission", "Paciente internado", MANAGERS[0]], ["21/12", "09:05", "reserved", "reserve", "Leito reservado", MANAGERS[0], "Chegada prevista para as 10h"],
      ["21/12", "08:10", "available", "cleaning", "Leito liberado", NURSES[0]], ["21/12", "07:45", "awaiting_release", "cleaning", "Limpeza concluída", CLEANERS[0]], ["21/12", "07:10", "cleaning", "cleaning", "Limpeza iniciada", CLEANERS[0]],
      ["20/12", "17:30", "awaiting_cleaning", "block", "Leito desbloqueado", MANAGERS[0]], ["20/12", "11:00", "blocked", "block", "Leito bloqueado", MANAGERS[0], "Manutenção: troca da grade lateral"], ["20/12", "10:20", "available", "cleaning", "Leito liberado", NURSES[1]],
    ],
    "105-A": [["26/12", "14:10", "awaiting_cleaning", "cleaning", "Limpeza reprovada", NURSES[0], "Piso ainda molhado perto da janela"], ["26/12", "13:55", "awaiting_release", "cleaning", "Limpeza concluída", CLEANERS[1]], ["26/12", "13:20", "cleaning", "cleaning", "Limpeza iniciada", CLEANERS[1]], ["26/12", "12:45", "awaiting_cleaning", "admission", "Saída confirmada", NURSES[1], "Alta"]],
    "217-A": [["26/12", "13:50", "awaiting_cleaning", "transfer", "Paciente transferido para o leito 212-B", MANAGERS[0]]],
    "212-B": [["26/12", "13:50", "occupied", "transfer", "Paciente recebido do leito 217-A", MANAGERS[0]], ["26/12", "13:10", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0]]],
    "216-A": [["26/12", "13:05", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 212-A"]],
    "302-A": [["26/12", "13:40", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 303-B"]],
    "214-B": [["26/12", "13:50", "available", "reserve", "Reserva vencida, leito livre de novo", SYSTEM], ["26/12", "11:50", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 211-A"]],
  };
  const REASONS = ["Manutenção: troca de lâmpada", "Manutenção: ajuste da cama", "Isolamento do quarto"], LEAVING = ["Alta", "Alta", "Alta", "Transferência para outro hospital", "Desistência do tratamento"];
  /* Before each state comes the only state the rules allow, back to 30 days ago. */
  function pastOf(bed, unit) {
    const seed = parseInt(bed.room) + (bed.letter === "B" ? 3 : 0); let random = seed * 7919 % 2147483647;
    const next = (n) => (random = random * 48271 % 2147483647) % n, one = (list) => list[next(list.length)], limit = NOW - 30 * DAY, events = [];
    let state = bed.state, time;
    const add = (kind, text, by, reason) => events.push({ bed: bed.id, area: bed.area, state, kind, text, by, reason, time: new Date(time) });
    const known = unit.id === "modelo" && KNOWN[bed.id];
    if (known) {
      for (const [day, clock, s, kind, text, by, reason] of known) { state = s; time = +at(day, clock); add(kind, text, by, reason); }
      state = state === "available" ? "awaiting_release" : state === "blocked" || state === "reserved" ? "available" : state === "occupied" ? "available" : "occupied"; time -= (20 + next(60)) * MINUTE;
    } else time = state === "occupied" ? NOW - (seed % 6 + 1) * DAY - next(300) * MINUTE : NOW - (state === "blocked" ? 26 * 60 : seed % 5 * 10 + 10) * MINUTE;
    if (!known && bed.code === "D") { const admitted = time; time = NOW - (50 + next(90)) * MINUTE; add("admission", "Alta dada", one(NURSES)); time = admitted; }
    while (time > limit) {
      if (state === "available") { add("cleaning", "Leito liberado", one(NURSES)); state = "awaiting_release"; time -= (8 + next(25)) * MINUTE; }
      else if (state === "awaiting_release") { add("cleaning", "Limpeza concluída", one(CLEANERS)); state = "cleaning"; time -= (20 + next(30)) * MINUTE; }
      else if (state === "cleaning") { add("cleaning", "Limpeza iniciada", one(CLEANERS)); state = "awaiting_cleaning"; time -= (10 + next(70)) * MINUTE; }
      else if (state === "awaiting_cleaning") {
        if (next(9) === 0) { add("block", "Leito desbloqueado", one(MANAGERS)); state = "blocked"; time -= (3 + next(20)) * 60 * MINUTE; }
        else { add("admission", "Saída confirmada", one(NURSES), one(LEAVING)); state = "occupied"; time -= (1 + next(5)) * DAY + next(400) * MINUTE; }
      }
      else if (state === "occupied") { const alert = next(7) === 0; add("admission", alert ? "Paciente internado, com alerta de especialidade" : "Paciente internado", one(MANAGERS), alert ? "Único leito livre no momento" : undefined); state = next(3) ? "available" : "reserved"; time -= (15 + next(state === "reserved" ? 90 : 300)) * MINUTE; }
      else if (state === "reserved") { add("reserve", "Leito reservado", one(MANAGERS), "Chegada prevista para o mesmo dia"); state = "available"; time -= (10 + next(200)) * MINUTE; }
      else { add("block", "Leito bloqueado", one(MANAGERS), bed.code === "I" ? "Isolamento do quarto" : one(REASONS)); state = "available"; time -= (30 + next(300)) * MINUTE; }
    }
    /* The state before each change is the one of the event that came before it. */
    return events.map((e, i) => ({ ...e, from: events[i + 1]?.state ?? null }));
  }
  /* The state of a bed in a moment, from its events (the newest first). Before the first event there is no record, and no state is guessed. */
  function stateAt(events, time) {
    let i = events.findIndex((e) => e.time <= time);
    if (i < 0) return null;
    const { state } = events[i];
    while (events[i + 1]?.state === state) i++;
    return { state, since: events[i].time };
  }
  return { NOW, MINUTE, DAY, MANAGERS, NURSES, CLEANERS, SYSTEM, pastOf, stateAt };
})();
