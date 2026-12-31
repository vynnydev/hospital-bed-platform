/* The compact map in another moment of the last 30 days, read from the history (past.js). It only shows: no name of patient and no action.
   Only who opens the history sees it. The address keeps the moment: bed-map.html#em-2026-12-25T14:00 */
const timeTravel = (() => {
  const { NOW, MINUTE, DAY, pastOf, stateAt } = bedPast, STEP = 15, DAYS = 30, HOUR_STEPS = 4;
  const TRIALS = { ok: "tudo certo", failed: "o servidor não respondeu", empty: "histórico só a partir de 10/12" }, SHORT = new Date(2026, 11, 10, 8);
  /* Read once, before an admission of this visit changes the beds. */
  const events = Object.fromEntries(bedsIn(UNIT).map((b) => [b.id, pastOf(b, UNIT)]));
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), two = (n) => String(n).padStart(2, "0");
  const FIRST = new Date(2026, 11, 26 - DAYS + 1), LAST = new Date(Math.floor((NOW - 1) / (STEP * MINUTE)) * STEP * MINUTE);
  const clock = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`, date = (d) => `${two(d.getDate())}/${two(d.getMonth() + 1)}`;
  const isoDay = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, weekday = (d) => d.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  const daysAgo = (d) => Math.round((midnight(NOW) - midnight(d)) / DAY), near = (d) => ["hoje, ", "ontem, "][daysAgo(d)] ?? "";
  const capital = (s) => s[0].toUpperCase() + s.slice(1), stepOf = (d) => (d.getHours() * 60 + d.getMinutes()) / STEP;
  const allowed = () => shell.user.pages.includes("history");
  let trial = "ok", mode = null;

  /* In one of the trials the history of the hospital starts later, so the moments before it have no record. */
  const recorded = (id) => trial === "empty" ? events[id].filter((e) => e.time >= SHORT) : events[id];

  function momentOf(time) {
    const beds = bedsIn(UNIT).map(({ id, room, letter, area }) => {
      const found = stateAt(recorded(id), time);
      return { id, room, letter, area, state: found?.state ?? null, since: found?.since, minutes: found && Math.floor((time - found.since) / MINUTE) };
    });
    return { time, beds, byId: Object.fromEntries(beds.map((b) => [b.id, b])), missing: trial === "failed" ? "failed" : beds.every((b) => !b.state) ? "empty" : null };
  }
  function go(time) {
    const kept = new Date(Math.min(LAST, Math.max(FIRST, time)));
    if (!view.past) { mode = view.mode; Object.assign(view, { mode: "compact", area: null, room: null, item: null }); }
    view.past = momentOf(kept);
    history.replaceState(null, "", `#em-${isoDay(kept)}T${clock(kept)}`);
    render();
  }
  function leave() {
    if (!view.past) return;
    trial = "ok"; Object.assign(view, { past: null, mode });
    if (location.hash.startsWith("#em-")) history.replaceState(null, "", location.pathname + location.search);
    render();
  }

  $("past-time").innerHTML = `<label>Dia <select id="past-day">${Array.from({ length: DAYS }, (_, i) => new Date(2026, 11, 26 - i)).map((d) => `<option value="${isoDay(d)}">${capital(`${near(d)}${weekday(d)}`)}, ${date(d)}</option>`).join("")}</select></label>
    <div class="past-hour"><label for="past-range">Hora <output id="past-clock" for="past-range"></output></label><button type="button" id="past-back" aria-label="1 hora antes">−1 h</button><input type="range" id="past-range" min="0" max="95" step="1"><button type="button" id="past-next" aria-label="1 hora depois">+1 h</button></div>`;
  $("past-lab").innerHTML = `Só no protótipo. Testar: <select id="past-trial">${Object.entries(TRIALS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`;
  const chosen = () => { const [y, m, d] = $("past-day").value.split("-").map(Number); return new Date(y, m - 1, d, 0, $("past-range").value * STEP); };
  $("past-enter").onclick = () => { go(new Date(2026, 11, 25, 14)); $("past-day").focus({ preventScroll: true }); $("past-notice").scrollIntoView({ block: "nearest" }); };
  $("past-leave").onclick = () => { leave(); ($("past-enter").hidden ? $("switch").querySelector("[aria-pressed=true]") : $("past-enter")).focus(); };
  $("past-day").onchange = $("past-range").oninput = () => go(chosen());
  for (const [id, way] of [["past-back", -1], ["past-next", 1]]) $(id).onclick = (e) => { if (e.currentTarget.getAttribute("aria-disabled") !== "true") go(+view.past.time + way * HOUR_STEPS * STEP * MINUTE); };
  $("past-trial").onchange = (e) => { trial = e.target.value; go(trial === "empty" ? new Date(2026, 11, 9, 14) : view.past.time); scrollTo({ top: 0 }); };

  function draw() {
    const { past } = view, on = !!past;
    for (const id of ["past-notice", "past-time", "past-lab"]) $(id).hidden = !on;
    document.querySelector("main").classList.toggle("in-past", on); $("switch").hidden = on; $("past-enter").hidden = on || view.mode !== "compact" || !allowed();
    $("states").hidden = !!past?.missing;
    if (!on) return;
    const { time } = past, today = daysAgo(time) === 0;
    $("past-when").textContent = `${capital(near(time) + weekday(time))}, ${date(time)}, às ${clock(time)}.`;
    $("past-day").value = isoDay(time); $("past-clock").textContent = clock(time); $("past-trial").value = trial;
    Object.assign($("past-range"), { max: today ? stepOf(LAST) : 95, value: stepOf(time) }); $("past-range").setAttribute("aria-valuetext", clock(time));
    $("past-back").setAttribute("aria-disabled", time <= FIRST); $("past-next").setAttribute("aria-disabled", time >= LAST);
  }
  /* The sentence above the map. Beds without a record are said, so the numbers never look complete when they are not. */
  function result(same) {
    if (view.past.missing) return "";
    const lost = view.past.beds.filter((b) => !b.state).length, n = same.length, first = [...same].sort((a, b) => b.minutes - a.minutes)[0];
    const gap = lost ? ` ${lost} ${lost === 1 ? "leito está sem registro: o histórico dele começa" : "leitos estão sem registro: o histórico deles começa"} depois deste momento.` : "";
    if (!view.state) return `Escolha um leito para ver desde quando ele estava assim.${gap}`;
    return `${n ? `${n} ${n === 1 ? STATES[view.state].label.toLowerCase() : STATES[view.state].plural} naquele momento. O ${first.id} estava assim há mais tempo: ${spanText(first.minutes)}.` : "Nenhum leito neste estado naquele momento."}${gap}`;
  }
  function drawMissing() {
    const failed = view.past.missing === "failed", first = new Date(Math.min(...Object.keys(events).map((id) => +(recorded(id).at(-1)?.time ?? NOW)))), start = new Date(Math.ceil(first / (STEP * MINUTE)) * STEP * MINUTE);
    $("map").innerHTML = failed ? '<div class="past-none"><b>Não foi possível carregar este momento</b><p>O servidor não respondeu. Nada foi perdido.</p><button type="button" class="go">Tentar de novo</button></div>'
      : `<div class="past-none"><b>Não há registro deste momento</b><p>O histórico deste hospital começa em ${date(first)}, às ${clock(first)}. Antes disso, não dá para saber como estavam os leitos.</p><button type="button" class="go">Ir para o primeiro registro</button></div>`;
    $("map").querySelector("button").onclick = () => { if (failed) trial = "ok"; go(failed ? view.past.time : start); $("past-range").focus({ preventScroll: true }); };
  }
  function card(bed) {
    const link = `<p><a href="history.html?unidade=${UNIT.id}#${bed.id}">Ver o histórico do leito</a></p>`;
    const start = recorded(bed.id).at(-1)?.time;
    if (!bed.state) return `<h2>Leito ${bed.id}</h2><p class="now unknown">Sem registro neste momento</p><dl><dt>Área</dt><dd>${bed.area}</dd><dt>Primeiro registro</dt><dd>${start ? `${date(start)}, às ${clock(start)}` : "Ainda não há"}</dd></dl>${link}`;
    return `<h2>Leito ${bed.id}</h2><p class="now" style="--c:var(--${bed.state})">${icon(bed.state)}${STATES[bed.state].label}</p>
      <dl><dt>Área</dt><dd>${bed.area}</dd><dt>Neste estado, naquele momento</dt><dd>${capital(spanText(bed.minutes))}</dd><dt>Desde</dt><dd>${date(bed.since)}, às ${clock(bed.since)}</dd></dl>${link}`;
  }
  /* An address with a moment opens it, for who may see it. Any other address goes back to now. */
  function fromAddress() {
    const [, y, m, d, h, min] = /^#em-(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(decodeURIComponent(location.hash)) ?? [];
    if (y && allowed()) go(Math.floor(new Date(y, m - 1, d, h, min) / (STEP * MINUTE)) * STEP * MINUTE); else leave();
  }
  shell.onUser(() => { if (view.past && !allowed()) leave(); else draw(); });
  addEventListener("hashchange", fromAddress);
  return { draw, result, drawMissing, card, fromAddress };
})();
timeTravel.draw();
timeTravel.fromAddress();
