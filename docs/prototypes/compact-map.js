/* The compact map: every bed of the hospital at once, with the time each one is in its state. Everything is invented.
   It never shows the name of the patient: the name stays in the card of the chosen bed. Loaded after bed-rules.js. */
const HOUR = 60, DAY = 24 * HOUR;
/* Minutes in the state, by the same fixed rules of the history, and what the other prototypes already show about these beds. */
const KNOWN_SINCE = { "216-A": 75, "302-A": 40, "212-B": 30, "214-B": 30 };
function sinceOf(bed, unit) {
  if (arrivals[bed.id] || changed[bed.id]) return 0;
  if (unit.id === "modelo" && bed.id in KNOWN_SINCE) return KNOWN_SINCE[bed.id];
  const seed = parseInt(bed.room) + (bed.letter === "B" ? 3 : 0);
  if (bed.state === "occupied") return (seed % 6 + 1) * DAY;
  return bed.state === "blocked" ? 26 * HOUR : seed % 5 * 10 + 10;
}
/* What the map and the card show. A bed in the cleaning queue counts since the patient left, also after a refusal. */
const shownSince = (bed, unit) => sinceOf(bed, unit) + (bed.state === "awaiting_cleaning" ? waited[bed.id] ?? 0 : 0);
function timeText(minutes, long = false) {
  if (minutes < 1) return "agora";
  const [n, short, one, many] = minutes < HOUR ? [minutes, "min", "min", "min"] : minutes < DAY ? [Math.floor(minutes / HOUR), "h", "hora", "horas"] : [Math.floor(minutes / DAY), "d", "dia", "dias"];
  const rest = minutes >= HOUR && minutes < DAY && minutes % HOUR ? ` ${minutes % HOUR} min` : "";
  return long ? `há ${rest ? `${n} h${rest}` : `${n} ${n === 1 ? one : many}`}` : `${n} ${short}`;
}
const spanText = (minutes) => minutes < 1 ? "menos de 1 min" : timeText(minutes, true).replace("há ", "");
/* The one that is in this state for the longest time. It is a fact, not a priority. */
function longestIn(beds, unit) {
  const first = [...beds].sort((a, b) => shownSince(b, unit) - shownSince(a, unit))[0];
  return first && `O ${first.id} está assim há mais tempo: ${spanText(shownSince(first, unit))}.`;
}

/* past: the beds in another moment, by id (map-past.js). A bed without a record then has no state. */
function compactHtml(unit, { state, bed: chosen, past }, tagOf, icon) {
  const bedsHere = (area) => past ? bedsOf(area).map((b) => past.byId[b.id]) : bedsOf(area);
  const tile = (b) => {
    if (!b.state) return `<button type="button" class="tile unknown ${state ? "dim" : ""}" data-bed="${b.id}" tabindex="-1" aria-pressed="${chosen === b.id}" aria-label="Leito ${b.id}, sem registro neste momento" title="Leito ${b.id}, sem registro neste momento"><b>${b.id}</b><small>sem dado</small></button>`;
    const tag = tagOf(b), name = STATES[b.state].label.toLowerCase(), time = past ? b.minutes : shownSince(b, unit), said = `Leito ${b.id}, ${name}, ${past ? `${spanText(time)} neste estado` : timeText(time, true)}${tag ? `, ${tag.toLowerCase()}` : ""}`;
    return `<button type="button" class="tile ${b.state} ${state && state !== b.state ? "dim" : ""}" data-bed="${b.id}" tabindex="-1" aria-pressed="${chosen === b.id}" aria-label="${said}" title="${said}" style="--c:var(--${b.state})"><b>${icon(b.state)}${b.id}</b><small>${past && time < 1 ? "0 min" : timeText(time)}${tag ? ", alta" : ""}</small></button>`;
  };
  const free = (beds) => `${countOf(beds, "available")} ${countOf(beds, "available") === 1 ? "livre" : "livres"} de ${beds.length}${beds.some((b) => !b.state) ? `, ${beds.filter((b) => !b.state).length} sem registro` : ""}`;
  const areaHtml = (area) => {
    const beds = bedsHere(area), rooms = [...new Set(beds.map((b) => b.room))].sort((a, b) => a - b);
    return `<section class="zone" aria-label="${area.name}"><h3>${area.name} <span>${free(beds)}</span></h3><div class="pairs">${rooms.map((r) => `<div class="pair" role="group" aria-label="Quarto ${r}">${beds.filter((b) => b.room === r).map(tile).join("")}</div>`).join("")}</div></section>`;
  };
  return `<div class="compact">${unit.floors.map((f) => `<section class="storey"><h2>${past ? `${f.name} andar` : `<button type="button" data-storey="${f.id}" aria-label="Abrir a planta do ${f.name} andar">${f.name} andar</button>`}</h2><div class="zones">${f.areas.map(areaHtml).join("")}</div></section>`).join("")}</div>`;
}
