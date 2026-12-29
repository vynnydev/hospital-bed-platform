/* Admit a patient, from the card of a free bed (BED-06 and BED-07). Everything is invented and nothing is sent.
   Rules: docs/domain/bed-states.md, sections 2 and 7. In the product the service checks everything again. */
const admission = (() => {
  const TODAY = new Date(2026, 11, 26), NOW = "14:20";
  /* Open bed requests of this hospital, one for each patient, in the order they were made. specialty: null when it was not informed. */
  const requests = [
    { id: "p1", name: "Íris Modelo", gender: "Feminino", born: "12/03/1958", specialty: "Clínica médica", asked: "11:10" },
    { id: "p2", name: "Davi Exemplo", gender: "Masculino", born: "04/09/1971", specialty: "Clínica médica", asked: "11:55" },
    { id: "p3", name: "Nina Amostra", gender: "Feminino", born: "27/01/1989", specialty: "Cirurgia", asked: "12:30" },
    { id: "p7", name: "Ariel Modelo", gender: "Outro", born: "15/02/1994", specialty: "Clínica médica", asked: "12:50" },
    { id: "p4", name: "Tomás Ensaio", gender: "Masculino", born: "18/06/1949", specialty: "Terapia intensiva", asked: "13:05" },
    { id: "p8", name: "Noa Ensaio", gender: "Não informado", born: "21/08/1982", specialty: "Clínica médica", asked: "13:25" },
    { id: "p5", name: "Lia Exemplo", gender: "Feminino", born: "09/10/2019", specialty: "Pediatria", asked: "13:40" },
    { id: "p6", name: "Rui Amostra", gender: "Masculino", born: "30/11/1996", specialty: null, asked: "14:05" },
  ];
  const GENDER = { Outro: "Outro gênero", "Não informado": "Gênero não informado" };
  const TRIALS = { ok: "tudo certo", taken: "outra pessoa ocupou o leito antes", admitted: "paciente já internado por outra pessoa", unknown: "o servidor não respondeu", empty: "ninguém na lista de espera" };
  const ico = bedIcon;

  /* step: "patient", then "bed" when the chosen bed was lost, or "unknown" when no answer came. */
  const state = { step: "patient", bed: null, lost: null, patient: null, reason: "", notice: null, busy: false, trial: "ok" };
  let box = null;

  const canAdmit = () => ["paulo", "vinicius", "renata"].includes(shell.user.id);
  const allBeds = () => bedsIn(UNIT);
  const bedOf = (id) => allBeds().find((b) => b.id === id);
  const floorOf = (bed) => UNIT.floors.find((f) => f.areas.some((a) => a.name === bed.area && (bed.room in a.left || bed.room in a.right)));
  const patientOf = (id) => requests.find((p) => p.id === id);
  const minutes = (time) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };
  const waited = (asked) => { const m = minutes(NOW) - minutes(asked); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
  function age(born) {
    const [d, m, y] = born.split("/").map(Number), before = new Date(TODAY.getFullYear(), m - 1, d) > TODAY;
    return `${TODAY.getFullYear() - y - before} anos`;
  }

  const checks = (patient, bed) => checksOf(patient, bed, allBeds()), alertsOf = (patient, bed) => checks(patient, bed).filter((c) => c.kind === "alert"), flag = alertFlag;

  /* ---------- Drawing ---------- */
  const insideOption = (patient, bed) => checksHtml(checks(patient, bed), state.reason, shell.user.name);
  function patientOption(p) {
    const bed = bedOf(state.bed), on = state.patient === p.id;
    return `<div class="option"><label><input type="radio" name="patient" value="${p.id}" ${on ? "checked" : ""}><span><b>${escapeText(p.name)}</b><small>${GENDER[p.gender] ?? p.gender}, ${age(p.born)}. ${p.specialty ?? "Especialidade não informada"}</small>${on ? "" : flag(alertsOf(p, bed))}</span><small class="side-note">Espera há ${waited(p.asked)}</small></label>${on ? insideOption(p, bed) : ""}</div>`;
  }
  function bedOption(b) {
    const p = patientOf(state.patient), on = state.bed === b.id;
    return `<div class="option"><label><input type="radio" name="bed" value="${b.id}" ${on ? "checked" : ""}><span><b>Leito ${b.id}</b><small>${b.area}, ${floorOf(b).name} andar</small>${on ? "" : flag(alertsOf(p, b))}</span></label>${on ? insideOption(p, b) : ""}</div>`;
  }
  const people = () => state.trial === "empty" ? [] : requests;
  /* A notice is plain text, { title, lines }: the same words are drawn here, escaped, and read aloud as they are. */
  function noticeHtml() {
    if (!state.notice) return "";
    const { title, lines } = state.notice, bold = title ? `<p><b>${escapeText(title)}</b></p>` : "";
    return `<div class="changed">${ico("alert")}<div>${bold}${lines.map((t) => `<p>${escapeText(t)}</p>`).join("")}</div></div>`;
  }

  function patientStep() {
    if (!people().length) return `${noticeHtml()}<div class="nobody">${ico("bed")}<h3>Ninguém espera leito agora</h3><p>O leito ${escapeText(state.bed)} continua livre. Nada mudou.</p></div>`;
    return `${noticeHtml()}<h3 id="pick">Quem vai para este leito?</h3><p class="hint">Em ordem de espera. A escolha é sua.</p><div role="radiogroup" aria-labelledby="pick">${people().map(patientOption).join("")}</div>`;
  }
  /* The beds closest to the lost one come first: same area, then same floor. */
  const distance = (b) => { const lost = bedOf(state.lost); return b.area === lost.area ? 0 : floorOf(b) === floorOf(lost) ? 1 : 2; };
  function bedStep() {
    const p = patientOf(state.patient), free = allBeds().filter((b) => b.state === "available").sort((a, b) => distance(a) - distance(b)), clear = free.filter((b) => !alertsOf(p, b).length), rest = free.filter((b) => !clear.includes(b));
    const kept = `<div class="kept"><b>${escapeText(p.name)}</b><small>Continua na lista de espera e na sua escolha. ${GENDER[p.gender] ?? p.gender}, ${age(p.born)}. ${p.specialty ?? "Especialidade não informada"}</small></div>`;
    if (!free.length) return `${noticeHtml()}${kept}<div class="nobody">${ico("bed")}<h3>Nenhum outro leito livre</h3><p>Volte ao mapa para acompanhar a limpeza e as saídas.</p></div>`;
    return `${noticeHtml()}${kept}<h3 id="pick">Escolha outro leito livre</h3><div role="radiogroup" aria-labelledby="pick">${clear.length ? clear.map(bedOption).join("") : '<p class="hint">Nenhum leito livre sem alerta.</p>'}
      ${rest.length ? `<details class="others" ${!clear.length || rest.some((b) => b.id === state.bed) ? "open" : ""}><summary>Leitos livres com alerta (${rest.length})</summary>${rest.map(bedOption).join("")}</details>` : ""}</div>`;
  }
  const unknownStep = () => `${noticeHtml()}<div class="kept"><b>${escapeText(patientOf(state.patient).name)}</b><small>Leito ${escapeText(state.bed)}. A internação não é enviada de novo sozinha.</small></div>`;

  function draw() {
    const bed = state.bed && bedOf(state.bed), title = { patient: "Internar paciente", bed: `O leito ${escapeText(state.lost)} foi ocupado`, unknown: "Não sabemos se a internação foi gravada" }[state.step];
    const action = state.step === "unknown" ? "Conferir agora" : "Confirmar internação", nothing = (state.step === "patient" && !people().length) || (state.step === "bed" && !allBeds().some((b) => b.state === "available"));
    const scroll = box.querySelector(".body")?.scrollTop ?? 0;
    box.innerHTML = `<form novalidate><div class="head"><div class="bar-top"><h2 id="admission-title" tabindex="-1">${title}</h2>${shell.CLOSE}</div>${state.step === "patient" ? `<p>Leito ${bed.id}, livre. ${bed.area}, quarto ${bed.room}</p>` : ""}</div>
      <div class="body">${{ patient: patientStep, bed: bedStep, unknown: unknownStep }[state.step]()}</div>
      <div class="foot"><p class="problem" id="problem" role="alert"></p><button type="button" class="go second" data-close>Voltar ao mapa</button>${nothing ? "" : `<button class="go" id="confirm">${action}</button>`}</div>
      <label class="trial">Dados simulados. ${state.step === "unknown" ? "" : `Testar: <select name="trial">${Object.entries(TRIALS).map(([k, v]) => `<option value="${k}" ${state.trial === k ? "selected" : ""}>${v}</option>`).join("")}</select>`}</label><p class="hear" role="status"></p></form>`;
    box.querySelector(".body").scrollTop = scroll;
  }
  function say(text) { box.querySelector(".hear").textContent = text; }
  function problem(text, field) {
    box.querySelector("#problem").innerHTML = `${ico("alert")}<span>${text}</span>`;
    if (field?.name === "reason") field.setAttribute("aria-invalid", "true");
    field?.focus();
  }

  /* ---------- Actions ---------- */
  function choose(name, value) {
    if (state[name] !== value) state.reason = ""; // the reason belongs to one patient in one bed
    state[name] = (name === "bed" ? bedOf(value) : patientOf(value)).id; // the id of the list, never the text of the page
    draw();
    const input = box.querySelector(`input[name=${name}][value="${value}"]`);
    input.focus({ preventScroll: true });
    input.closest(".option").scrollIntoView({ block: "nearest" });
    const alerts = alertsOf(patientOf(state.patient), bedOf(state.bed));
    say(alerts.length ? `${alerts.length} ${alerts.length === 1 ? "alerta" : "alertas"}: ${alerts.map((a) => a.title.toLowerCase()).join(" e ")}. Precisa de justificativa.` : "Sem alerta.");
  }
  function go(step, notice) {
    Object.assign(state, { step, notice, reason: "" });
    draw(); box.querySelector(".body").scrollTop = 0;
    box.querySelector("h2").focus(); say([notice.title, ...notice.lines].filter(Boolean).join(" "));
  }
  /* The simulated registry: the map reads the letter of the bed. Nothing is saved, so reloading starts again. */
  function occupy(id, person, reason) {
    const bed = bedOf(id), { area } = areasOf(UNIT).find(({ area }) => area.name === bed.area && (bed.room in area.left || bed.room in area.right));
    const letters = [...area[bed.side][bed.room]]; letters[bed.letter === "B" ? 1 : 0] = "O"; area[bed.side][bed.room] = letters.join("");
    arrivals[id] = { ...person, reason };
  }
  function finish() {
    const patient = patientOf(state.patient), id = state.bed;
    occupy(id, { name: patient.name, gender: patient.gender, by: shell.user.name }, state.reason.trim());
    requests.splice(requests.indexOf(patient), 1);
    Object.assign(state, { step: "patient", bed: null, lost: null, patient: null, reason: "", notice: null, trial: "ok" });
    box.close();
    showBed(id);
  }
  function answer() {
    const patient = patientOf(state.patient), trial = state.trial;
    if (state.step === "unknown") return finish();
    state.trial = "ok"; // each problem happens once, so the next try works
    if (trial === "taken") {
      const lost = state.bed;
      occupy(lost, { name: "Beto Modelo", gender: patient.gender, by: "outra pessoa" });
      Object.assign(state, { lost, bed: null }); render();
      return go("bed", { lines: [`Outra pessoa confirmou às ${NOW}, antes de você. A sua internação não foi gravada.`, "O mapa já foi atualizado."] });
    }
    if (trial === "admitted") {
      requests.splice(requests.indexOf(patient), 1); state.patient = null;
      return go("patient", { title: `${patient.name} já tem uma internação aberta.`, lines: [`Outra pessoa registrou às ${NOW}. O leito ${state.bed} continua livre e a lista foi atualizada.`] });
    }
    if (trial === "unknown") { const reason = state.reason; go("unknown", { lines: ["O servidor não respondeu a tempo. A internação pode ter sido gravada ou não.", "Confira a situação do leito antes de tentar de novo."] }); state.reason = reason; return; }
    finish();
  }
  function submit() {
    if (state.busy) return;
    if (state.step !== "unknown") {
      const wanted = state.step === "bed" ? "bed" : "patient";
      if (!state[wanted]) return problem(wanted === "bed" ? "Escolha um leito." : "Escolha um paciente.", box.querySelector(`input[name=${wanted}]`));
      if (alertsOf(patientOf(state.patient), bedOf(state.bed)).length && !state.reason.trim()) return problem("Escreva a justificativa para seguir com o alerta.", box.querySelector("textarea"));
    }
    state.busy = true;
    const button = box.querySelector("#confirm");
    button.textContent = state.step === "unknown" ? "Conferindo…" : "Internando…"; button.setAttribute("aria-disabled", "true");
    box.querySelector("#problem").textContent = "";
    box.querySelectorAll(".body input, .body textarea, .trial select").forEach((el) => el.disabled = true);
    setTimeout(() => { state.busy = false; answer(); }, 600);
  }

  function open(id) {
    if (!box) {
      box = document.createElement("dialog"); box.className = "admission"; box.setAttribute("aria-labelledby", "admission-title");
      box.addEventListener("click", (e) => { if (e.target.closest("[data-close]") && !state.busy) box.close(); });
      box.addEventListener("cancel", (e) => { if (state.busy) e.preventDefault(); });
      box.addEventListener("close", () => { if (state.step !== "patient") Object.assign(state, { step: "patient", bed: null, patient: null, notice: null, reason: "" }); if (state.bed) document.getElementById("admit")?.focus(); else if (state.lost) { focusBed(state.lost); state.lost = null; } });
      box.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
      box.addEventListener("input", (e) => { if (e.target.name === "reason") { state.reason = e.target.value; e.target.removeAttribute("aria-invalid"); box.querySelector("#problem").textContent = ""; } });
      box.addEventListener("change", (e) => {
        if (["patient", "bed"].includes(e.target.name)) choose(e.target.name, e.target.value);
        if (e.target.name === "trial") { state.trial = e.target.value; if (state.step === "patient") { if (state.trial === "empty") { state.patient = null; state.reason = ""; } draw(); box.querySelector(".trial select").focus(); } }
      });
      document.body.append(box);
    }
    /* Closing by mistake keeps the choice, as long as it is the same bed. */
    if (state.bed !== id) Object.assign(state, { step: "patient", bed: id, lost: null, patient: null, reason: "", notice: null });
    draw(); box.showModal();
    (box.querySelector("input:checked") ?? box.querySelector(".body input") ?? box.querySelector("h2")).focus();
  }

  shell.onUser(() => renderDetail());
  return { open, canAdmit };
})();
renderDetail();
