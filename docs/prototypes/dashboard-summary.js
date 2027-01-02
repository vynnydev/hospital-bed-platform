/* The six cards at the top of the dashboard: how the hospital is. Where the delay is stays in the card below.
   The beds are the ones of the map, and the departures are the ones of the card below. Formulas: docs/domain/bed-states.md, section 8.
   There is no approved goal for any of these numbers, so no card says good or bad. Loaded after bed-rules.js, compact-map.js and bed-forms.js. */
function hospitalSummary(unit, departures) {
  const $ = (id) => document.getElementById(id), OBSERVATION = "Observação", beds = bedsIn(unit), areas = [...new Set(beds.map((b) => b.area))];
  const sum = (list) => list.reduce((a, b) => a + b, 0), many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const decimal = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }), tenth = (n) => Math.round(n * 10) / 10;

  /* Each departure gets the days of its stay, from its own fixed seed, so the numbers of the card below do not change.
     Typical days by area: close to what the beds of the map show today. */
  const TYPICAL_STAY = { UTI: 3.3, "Enfermaria clínica": 3.4, "Enfermaria cirúrgica": 2.9, Pediatria: 2.9 };
  let seed = 312;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const inpatient = (area) => area !== OBSERVATION;
  const usable = (list) => list.filter((b) => inpatient(b.area) && b.state !== "blocked");
  const staying = beds.filter((b) => inpatient(b.area) && b.state === "occupied").map((b) => ({ area: b.area, since: Math.floor(sinceOf(b, unit) / DAY) })), stays = [];
  /* Patients of one day. The day of the departure does not count (Portaria 312/2002, 2.3.3). Day 0 is today. */
  const patientsOn = (day, area) => stays.filter((s) => s.area === area && s.day < day && day <= s.day + s.stay).length + staying.filter((s) => s.area === area && day <= s.since).length;
  /* From the newest to the oldest. A stay only grows while the area has a bed for it, and for who leaves on the next days. */
  const leaving = (day, area) => departures.filter((d) => d.area === area && d.day === day).length;
  for (const d of departures) if (inpatient(d.area)) {
    const room = usable(beds.filter((b) => b.area === d.area)).length, wanted = Math.max(1, Math.round((TYPICAL_STAY[d.area] ?? 3) * (0.3 + 1.4 * random())));
    let stay = 1;
    while (stay < wanted && patientsOn(d.day + stay + 1, d.area) + leaving(d.day + stay, d.area) < room) stay++;
    stays.push({ area: d.area, day: d.day, stay });
  }
  /* After 24 hours with the same patient, an observation bed counts as an extra bed in use. */
  const extras = (list) => list.filter((b) => b.area === OBSERVATION && b.state === "occupied" && sinceOf(b, unit) >= DAY);

  function occupancy(list) {
    const extra = extras(list).length, busy = list.filter((b) => inpatient(b.area) && b.state === "occupied").length + extra, total = usable(list).length + extra;
    return { busy, total, rate: total ? Math.round(busy / total * 100) : null };
  }
  function period(names, from, to) {
    const list = names.filter(inpatient), out = stays.filter((s) => list.includes(s.area) && s.day >= from && s.day < to).length, room = usable(beds.filter((b) => list.includes(b.area))).length;
    const patientDays = sum(list.map((a) => sum(Array.from({ length: to - from }, (_, i) => patientsOn(from + i, a)))));
    return { stay: out ? tenth(patientDays / out) : null, turnover: room ? tenth(out / room) : null };
  }
  function reasons(list) {
    const count = {};
    for (const b of list.filter((x) => x.state === "blocked")) { const r = bedForms.BLOCK[b.code === "I" ? "isolation" : "maintenance"]; count[r] = (count[r] ?? 0) + 1; }
    const top = Math.max(0, ...Object.values(count)), names = Object.keys(count).filter((r) => count[r] === top);
    return !top ? "Nenhum bloqueio agora" : Object.keys(count).length === 1 ? `Motivo: ${names[0].toLowerCase()}` : names.length > 1 ? `Motivos: ${names.join(" e ").toLowerCase()}` : `Mais comum: ${names[0].toLowerCase()} (${top})`;
  }
  const NONE = "Sem dados";
  const change = (now, before, unitName, days) => {
    if (now === null || before === null) return "Observação não entra nesta conta";
    const d = tenth(now - before);
    return d ? `${decimal(Math.abs(d))}${unitName} a ${d > 0 ? "mais" : "menos"} que nos ${days} dias anteriores` : `Igual aos ${days} dias anteriores`;
  };

  /* Name, number, unit, what explains it, and the number of one area. */
  function cards({ area, days }) {
    const names = area ? [area] : areas, list = beds.filter((b) => names.includes(b.area)), rate = occupancy(list), now = period(names, 0, days), before = period(names, days, days * 2), last = `Últimos ${days} dias`;
    const of = (name) => beds.filter((b) => b.area === name), watched = list.filter((b) => b.area === OBSERVATION && b.state === "occupied").length, free = countOf(list, "available");
    return [
      ["Taxa de ocupação", "Agora", rate.rate === null ? NONE : `${rate.rate}%`, "", rate.rate === null ? "Nenhum leito na conta" : `${rate.busy} de ${many(rate.total, "leito", "leitos")}`, (a) => { const r = occupancy(of(a)).rate; return r === null ? "–" : `${r}%`; }],
      ["Pacientes internados", "Agora", countOf(list, "occupied"), "", area ? `Em ${many(list.length, "leito", "leitos")}` : `${watched} em observação`, (a) => countOf(of(a), "occupied")],
      ["Leitos livres", "Agora", free, "", `De ${many(list.length, "leito", "leitos")}`, (a) => countOf(of(a), "available")],
      ["Tempo médio de internação", last, now.stay === null ? NONE : decimal(now.stay), now.stay === null ? "" : "dias", change(now.stay, before.stay, "", days), (a) => { const p = period([a], 0, days).stay; return p === null ? "–" : decimal(p); }],
      ["Giro de leitos", last, now.turnover === null ? NONE : decimal(now.turnover), now.turnover === null ? "" : "saídas por leito", change(now.turnover, before.turnover, "", days), (a) => { const p = period([a], 0, days).turnover; return p === null ? "–" : decimal(p); }],
      ["Leitos bloqueados", "Agora", countOf(list, "blocked"), "", reasons(list), (a) => countOf(of(a), "blocked")],
    ];
  }

  let filter, open = matchMedia("(min-width: 1200px)").matches;
  function draw() {
    const split = open && !filter.area;
    $("numbers").innerHTML = cards(filter).map(([name, when, value, unitName, detail, by]) => `<li><p class="when">${when}</p><h3>${name}</h3><p class="value6 ${value === NONE ? "none6" : ""}"><b>${value}</b>${unitName ? ` <span>${unitName}</span>` : ""}</p><p class="detail6">${detail}</p>
      ${split ? `<dl>${areas.map((a) => { const n = by(a); return `<div><dt>${a}</dt><dd>${n === "–" ? '<span aria-hidden="true">–</span><span class="hear6">sem dados</span>' : n}</dd></div>`; }).join("")}</dl>` : ""}</li>`).join("");
    const button = $("by-area"); button.hidden = !!filter.area; button.setAttribute("aria-expanded", split); button.textContent = split ? "Esconder áreas" : "Ver por área";
  }
  $("by-area").onclick = () => { open = !open; draw(); };
  const trial = $("summary-trial");
  freshness($("fresh"), { fails: () => { const fails = trial.value === "stale"; trial.value = "ok"; return fails; } });
  return { render(next) { filter = next; draw(); }, cards, occupancy, period, patientsOn, areas };
}
