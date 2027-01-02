/* What the admission and the transfer share: who is in each bed, and the two alerts. Loaded after network.js.
   Rules: docs/domain/bed-states.md, sections 7 and 9. In the product the service checks everything again. */

/* Invented people. Those who share a room informed the same gender, except after an admission with a reason. */
const NAMES = { Feminino: ["Marina Duarte", "Helena Prado", "Alice Torres", "Lívia Campos", "Nair Lopes", "Rosa Vilela", "Teresa Nunes", "Clara Meireles"], Masculino: ["Caio Bastos", "Otávio Reis", "Bruno Sales", "Rafael Pinho", "Jorge Leme", "Saulo Brito", "Ivan Castilho", "Nilo Farias"] };
const genderIn = (bed) => (parseInt(bed.room) >> 1) % 2 ? "Feminino" : "Masculino";
/* One name for each bed of the hospital, never repeated: the same person cannot be in two beds.
   These beds keep the names that the other screens already show. */
const KEPT = ["201", "211-A", "211-B", "212-A", "212-B", "303-B", "304-A"];
const PATIENTS = (() => {
  const unit = currentUnit("hospital"), seen = { Feminino: 0, Masculino: 0 }, all = {};
  for (const bed of bedsIn(unit)) {
    const gender = genderIn(bed), names = NAMES[gender];
    if (unit.id === "modelo" && KEPT.includes(bed.id)) { all[bed.id] = names[(parseInt(bed.room) + (bed.letter === "B" ? 3 : 0)) % 8]; continue; }
    const n = seen[gender]++, first = n % 8, last = (first + 1 + Math.floor(n / 8) % 7) % 8;
    all[bed.id] = `${names[first].split(" ")[0]} ${names[last].split(" ")[1]}`;
  }
  return all;
})();
const arrivals = {}; // who arrived in this visit, by bed
const changed = {}; // the beds whose state changed in this visit
const waited = {}; // minutes a bed already waited for the cleaning before the refusal
{ const bed = returnedIn(currentUnit("hospital")); if (bed) waited[bed.id] = RETURNED.before; }
const occupant = (bed) => arrivals[bed.id] ?? { name: PATIENTS[bed.id], gender: genderIn(bed) };

/* An area without a specialty, like Observação, gives no alert. */
const SPECIALTY = { UTI: "Terapia intensiva", "Enfermaria clínica": "Clínica médica", "Enfermaria cirúrgica": "Cirurgia", Pediatria: "Pediatria" };
/* Only female and male are compared (decision of the project). */
const OPPOSITE = { Feminino: "Masculino", Masculino: "Feminino" };
const BED_ICON = { ok: '<path d="M5 13l4 4L19 7"/>', alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>', none: '<path d="M6 12h12"/>', bed: '<path d="M3 18V7M3 14h18v4M21 14v-1a4 4 0 0 0-4-4H9v5"/><circle cx="6" cy="11" r="1.5"/>' };
const bedIcon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${BED_ICON[name]}</svg>`;

/* patient: name, gender, specialty and, in a transfer, the bed where the person is now. */
function checksOf(patient, bed, beds) {
  const others = beds.filter((b) => b.room === bed.room && b.state === "occupied" && b.id !== patient.bed).map((b) => occupant(b).gender), different = others.find((g) => g === OPPOSITE[patient.gender]);
  const area = SPECIALTY[bed.area], name = escapeText(patient.name);
  const room = !others.length ? { kind: "none", text: `O quarto ${bed.room} está vazio, sem comparação.` }
    : different ? { kind: "alert", text: `O quarto ${bed.room} tem paciente do gênero ${different.toLowerCase()}. ${name} informou ${patient.gender.toLowerCase()}.` }
    : others.some((g) => g !== patient.gender) || !OPPOSITE[patient.gender] ? { kind: "none", text: "Sem comparação. Combine o quarto com a pessoa." }
    : { kind: "ok", text: `Mesmo gênero informado por quem está no quarto ${bed.room}.` };
  const skill = !area ? { kind: "none", text: `A área ${bed.area} não tem especialidade definida, sem comparação.` }
    : !patient.specialty ? { kind: "none", text: "A especialidade do paciente não foi informada, sem comparação." }
    : area !== patient.specialty ? { kind: "alert", text: `A área ${bed.area} é de ${area.toLowerCase()}. ${name} precisa de ${patient.specialty.toLowerCase()}.` }
    : { kind: "ok", text: `${area}, a mesma da área.` };
  return [{ title: "Sexo do quarto", ...room }, { title: "Especialidade", ...skill }];
}
const alertFlag = (alerts) => alerts.length ? `<span class="flag">${bedIcon("alert")}Alerta: ${alerts.map((a) => a.title.toLowerCase()).join(" e ")}</span>` : "";
/* The checks inside the chosen option, and the reason when there is an alert. */
function checksHtml(checks, reason, author) {
  const colour = { ok: "--available", alert: "--awaiting_cleaning", none: "--muted" };
  return `<div class="inside-option"><ul class="checks">${checks.map((c) => `<li style="--c:var(${colour[c.kind]})">${bedIcon(c.kind)}<span><b>${c.kind === "alert" ? "Alerta. " : ""}${c.title}:</b> ${c.text}</span></li>`).join("")}</ul>
    ${checks.some((c) => c.kind === "alert") ? `<label class="why"><span>Por que seguir mesmo assim? (obrigatório)</span><textarea name="reason" rows="2" maxlength="300" aria-describedby="why-note">${escapeText(reason)}</textarea><small id="why-note">Fica no histórico do leito, com o nome de ${escapeText(author)}. Não escreva dados de saúde.</small></label>` : ""}</div>`;
}
