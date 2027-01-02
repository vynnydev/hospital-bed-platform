/* The fields that change a bed, shared by the map and by the page of the bed. The options are the ones of the service.
   Rules: docs/domain/bed-states.md, sections 2 and 3. In the product the service checks everything again. */
const bedForms = (() => {
  const TODAY = "2026-12-26", LIMIT = 500;
  const BLOCK = { maintenance: "Manutenção", isolation: "Isolamento", staff_shortage: "Falta de equipe", other: "Outro" };
  const DEPARTURE = { discharge: ["Alta", "A equipe médica encerrou a internação"], withdrawal: ["Desistência do tratamento", "O paciente decidiu sair e avisou a equipe"], evasion: ["Evasão", "O paciente saiu sem avisar"], external_transfer: ["Transferência para outro hospital", ""], death: ["Óbito", ""] };
  const shortDay = (iso) => iso.split("-").reverse().slice(0, 2).join("/"), dayText = (iso) => `${iso === TODAY ? "Hoje, " : ""}${shortDay(iso)}`;

  const option = (name, value, label, hint, { on, off } = {}) => `<div class="option ${off ? "off" : ""}"><label><input type="radio" name="${name}" value="${value}" ${on ? "checked" : ""} ${off ? "disabled" : ""}><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span></label></div>`;
  const left = (text) => `${text.length} de ${LIMIT}`;
  /* Free text: always with the warning about personal data and the limit of the service. */
  const text = (label, value = "") => `<label class="why"><span id="text-label">${label}</span><textarea name="text" rows="2" maxlength="${LIMIT}" aria-labelledby="text-label" aria-describedby="text-note">${escapeText(value)}</textarea><small class="under"><span id="text-note">Não escreva dado pessoal nem de saúde. Até ${LIMIT} caracteres.</span><span class="left" aria-hidden="true">${left(value)}</span></small></label>`;
  const noteLabel = (reason) => `Detalhe ${reason === "other" ? "(obrigatório)" : "(opcional)"}`;

  const warning = (state) => ({
    cleaning: ["Este leito está em limpeza.", "Se você bloquear, a limpeza é cancelada. Ao desbloquear, o leito volta para a fila."],
    awaiting_cleaning: ["", "O leito sai da fila de limpeza. Ao desbloquear, ele volta para a fila."],
    awaiting_release: ["", "A conferência fica sem efeito. Ao desbloquear, o leito volta para a fila de limpeza."],
  })[state];

  /* d: what the person already chose: { reason, text, date, keep }. bed: { state, ordered, expected, admitted }. */
  const html = {
    block: (d, bed) => { const w = warning(bed.state); return `${w?.[0] ? `<div class="changed">${bedIcon("alert")}<div><p><b>${w[0]}</b></p><p>${w[1]}</p></div></div>` : ""}
      <fieldset class="choose"><legend>Por que bloquear?</legend>${Object.entries(BLOCK).map(([k, label]) => option("reason", k, label, "", { on: d.reason === k })).join("")}</fieldset>${text(noteLabel(d.reason), d.text)}${w && !w[0] ? `<p class="soft-note">${w[1]}</p>` : ""}`; },
    depart: (d, bed) => `<fieldset class="choose"><legend>Qual foi o motivo da saída?</legend>${Object.entries(DEPARTURE).map(([k, [label, hint]]) => { const off = k === "discharge" && !bed.ordered; return option("reason", k, label, off ? "Só depois de registrar a alta" : hint, { off, on: (d.reason ?? (bed.ordered ? "discharge" : "")) === k && !off }); }).join("")}</fieldset><p class="soft-note">O leito vai para a fila de limpeza. A equipe de limpeza não vê o paciente nem o motivo.</p>`,
    expect: (d, bed) => `${bed.expected ? `<fieldset class="choose"><legend>Alta prevista: ${dayText(bed.expected).toLowerCase()}</legend>${option("reason", "change", "Mudar a data", "", { on: d.reason !== "remove" })}${option("reason", "remove", "Tirar a data", "A internação fica sem previsão", { on: d.reason === "remove" })}</fieldset>` : ""}
      <label class="why date" ${d.reason === "remove" ? "hidden" : ""}><span>${bed.expected ? "Nova data" : "Data prevista"}</span><input type="date" name="date" min="${bed.admitted}" value="${d.date ?? bed.expected ?? ""}" aria-describedby="date-note"><small id="date-note">É uma previsão, sempre opcional. Não registra a alta.</small></label>`,
    undo: (d) => `<p class="soft-note first">O paciente continua no leito, e a internação volta a ficar ativa.</p>${text("Por que cancelar a alta? (obrigatório)", d.text)}`,
    reject: (d) => `<p class="soft-note first">O leito volta para a fila, e a equipe de limpeza lê o motivo.</p>${text("O que precisa ser refeito? (obrigatório)", d.text)}`,
  };

  function read(form) { return { reason: form.querySelector("[name=reason]:checked")?.value, text: form.querySelector("[name=text]")?.value ?? "", date: form.querySelector("[name=date]")?.value }; }
  /* What is missing, and the field that receives the focus. Null when everything is right. */
  function problem(kind, d, bed, form) {
    const field = (name) => form.querySelector(`[name=${name}]:not(:disabled)`), blank = !d.text.trim();
    if (kind === "block" && !d.reason) return ["Escolha o motivo do bloqueio.", field("reason")];
    if (kind === "block" && d.reason === "other" && blank) return ["Em “Outro”, escreva o detalhe.", field("text")];
    if (kind === "depart" && !d.reason) return ["Escolha o motivo da saída.", field("reason")];
    if (kind === "undo" && blank) return ["Escreva o motivo para cancelar a alta.", field("text")];
    if (kind === "reject" && blank) return ["Escreva o motivo da reprovação.", field("text")];
    if (kind === "expect" && d.reason !== "remove") {
      if (!d.date) return ["Informe a data inteira.", field("date")];
      if (d.date < bed.admitted) return [`A data não pode ser antes da internação, em ${shortDay(bed.admitted)}.`, field("date")];
    }
    return null;
  }
  /* Keeps the labels, the counter and the date in step with what the person chooses. */
  function follow(kind, form) {
    const d = read(form), count = form.querySelector(".left"), date = form.querySelector(".date");
    if (count) count.textContent = left(d.text);
    if (kind === "block") form.querySelector("#text-label").textContent = noteLabel(d.reason);
    if (date) date.hidden = d.reason === "remove";
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    return d;
  }
  return { TODAY, BLOCK, DEPARTURE, html, read, problem, follow, warning, dayText, shortDay, text };
})();
