/* The registry of the prototype: units, floors, rooms and beds. Everything is invented.
   Every page reads from here. Changes made in the city page are kept in this browser. */
const STATES = {
  available: { label: "Livre", plural: "livres", icon: '<path d="M5 13l4 4L19 7"/>', next: ["Gestor de leitos", "Internar ou reservar"] },
  reserved: { label: "Reservado", plural: "reservados", icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', next: ["Gestor de leitos", "Internar o paciente ou cancelar a reserva"] },
  occupied: { label: "Ocupado", plural: "ocupados", icon: '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8"/>', next: ["Enfermagem", "Confirmar a saída, quando o paciente deixar o leito"] },
  awaiting_cleaning: { label: "Aguardando limpeza", short: "Aguarda limpeza", plural: "aguardando limpeza", icon: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>', next: ["Limpeza", "Iniciar a limpeza"] },
  cleaning: { label: "Em limpeza", plural: "em limpeza", icon: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>', next: ["Limpeza", "Concluir a limpeza"] },
  awaiting_release: { label: "Aguardando liberação", short: "Aguarda liberação", plural: "aguardando liberação", icon: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6M9 13l2 2 4-4"/>', next: ["Enfermagem", "Conferir e liberar, ou reprovar a limpeza"] },
  blocked: { label: "Bloqueado", plural: "bloqueados", icon: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>', next: ["Gestor de leitos", "Desbloquear quando o motivo acabar"] },
};
const CODE = { L: "available", R: "reserved", O: "occupied", H: "occupied", D: "occupied", A: "awaiting_cleaning", C: "cleaning", F: "awaiting_release", B: "blocked", I: "blocked" };

/* One string per room, one letter per bed. The order is the position in the corridor.
   H = discharge expected today, D = discharge ordered, I = blocked by isolation. */
const MODEL_FLOORS = [
  { id: 1, name: "1º", areas: [
    { name: "Observação", left: { 101: "OL", 103: "OO", 105: "AL" }, right: { 102: "HO", 104: "LC", 106: "OO" } } ] },
  { id: 2, name: "2º", areas: [
    { name: "UTI", left: { 201: "O", 203: "O", 205: "L", 207: "D", 209: "O" }, right: { 202: "O", 204: "B", 206: "R", 208: "O", 210: "C" } },
    { name: "Enfermaria clínica", left: { 211: "OH", 213: "LO", 215: "OI", 217: "AO" }, right: { 212: "OO", 214: "FL", 216: "RO", 218: "DO" } } ] },
  { id: 3, name: "3º", areas: [
    { name: "Enfermaria cirúrgica", left: { 301: "OO", 303: "HO", 305: "LL", 307: "OA" }, right: { 302: "RO", 304: "OO", 306: "CO", 308: "BB" } },
    { name: "Pediatria", left: { 311: "OL", 313: "LO", 315: "OO" }, right: { 312: "LL", 314: "OF", 316: "HO" } } ] },
];

function bedsOf(area) {
  return ["left", "right"].flatMap((side) => Object.entries(area[side]).flatMap(([room, codes]) =>
    [...codes].map((code, i) => ({ id: codes.length > 1 ? `${room}-${"AB"[i]}` : room, letter: codes.length > 1 ? "AB"[i] : "Único",
      room, side, code, area: area.name, state: CODE[code] }))));
}
/* Other units: simulated registries in the same format. The seed is fixed. */
function simulateUnit(seed, plan) {
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const letter = () => "OOOOOOLLLRACFBHD"[Math.floor(random() * 16)];
  return plan.map((areas, i) => ({ id: i + 1, name: `${i + 1}º`, areas: areas.map(([name, rooms, beds], a) => {
    const side = (first) => Object.fromEntries(Array.from({ length: rooms }, (_, r) => [(i + 1) * 100 + a * 10 + first + r * 2, Array.from({ length: beds }, letter).join("")]));
    return { name, left: side(1), right: side(2) };
  }) }));
}
const MODULE_NAMES = { images: "Imagem", lab: "Laboratório", office: "Consultório", ai: "Central de IA", chat: "WhatsApp", patient: "Paciente", pharmacy: "Farmácia", finance: "Financeiro", settings: "Ajustes" };
const SECTORS = ["Observação", "UTI", "Enfermaria clínica", "Enfermaria cirúrgica", "Pediatria", "Maternidade", "Recuperação"];
const DISTRICTS = ["Centro", "Norte", "Lago", "Serra", "Jardim", "Porto"];
/* Who runs the unit. A public hospital managed by a private organization is still public, so it keeps the SUS queues. */
const RUN = { public: "Público", partner: "Público, com gestão de entidade privada", private: "Particular" };
const isPublic = (unit) => unit.type === "hospital" && unit.run !== "private";
/* block: the place in the city, as [column, row]. */
const sampleUnits = () => [
  { id: "modelo", type: "hospital", name: "Hospital Modelo", district: "Centro", run: "public", block: [3, 2], floors: structuredClone(MODEL_FLOORS) },
  { id: "norte", type: "hospital", name: "Unidade Norte", district: "Norte", run: "partner", block: [2, 0], floors: simulateUnit(7, [[["Observação", 5, 2]], [["UTI", 7, 1]], [["Enfermaria clínica", 5, 2]], [["Enfermaria cirúrgica", 5, 2]], [["Maternidade", 4, 2]]]) },
  { id: "lago", type: "hospital", name: "Unidade Lago", district: "Lago", block: [5, 1], floors: simulateUnit(21, [[["Enfermaria clínica", 4, 2]], [["UTI", 3, 1], ["Enfermaria cirúrgica", 3, 2]]]) },
  { id: "serra", type: "hospital", name: "Unidade Serra", district: "Serra", run: "public", block: [0, 1], floors: simulateUnit(99, [[["Observação", 4, 2]], [["Enfermaria clínica", 5, 2]], [["Enfermaria cirúrgica", 4, 2]], [["Pediatria", 5, 2]]]) },
  { id: "clinica-modelo", type: "clinic", name: "Clínica Modelo", district: "Centro", block: [4, 3], modules: Object.keys(MODULE_NAMES) },
  { id: "clinica-jardim", type: "clinic", name: "Clínica Jardim", district: "Jardim", block: [1, 3], modules: ["images", "lab", "ai", "chat", "patient", "finance", "settings"] },
  { id: "clinica-porto", type: "clinic", name: "Clínica Porto", district: "Porto", block: [6, 3], modules: ["office", "chat", "patient", "pharmacy", "finance", "settings"] },
].map((u) => ({ run: "private", accepts: true, goal: 40, from: "08:00", to: "18:00", ...u }));
const stored = { get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }, set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not saved */ } }, drop(key) { try { localStorage.removeItem(key); } catch { /* nothing to remove */ } } };
const known = stored.get("network-1");
const UNITS = Array.isArray(known) && known.some((u) => u.id === "modelo") && known.some((u) => u.type === "clinic") ? known : sampleUnits();
/* Units saved before the field existed. */
for (const u of UNITS) u.run ??= sampleUnits().find((x) => x.id === u.id)?.run ?? (u.type === "hospital" ? "public" : "private");
const saveNetwork = () => stored.set("network-1", UNITS);
const unitById = (id) => UNITS.find((u) => u.id === id);
/* The unit in the address, then the last one used, then the first of its type. */
function currentUnit(type) {
  const wanted = [new URLSearchParams(location.search).get("unidade"), stored.get(`last-${type}`)].map(unitById).find((u) => u?.type === type) ?? UNITS.find((u) => u.type === type);
  stored.set(`last-${type}`, wanted.id);
  return wanted;
}
const pageOf = (unit, hash = "") => `${unit.type === "clinic" ? "clinic" : "bed-map"}.html?unidade=${unit.id}${hash && `#${hash}`}`;
const areasOf = (unit) => (unit.floors ?? []).flatMap((f) => f.areas.map((area) => ({ floor: f, area })));
const bedsIn = (unit) => areasOf(unit).flatMap(({ area }) => bedsOf(area));
/* The bed whose cleaning was refused, the same on every screen. The wait counts since the patient left and does not start again.
   before: minutes between the patient leaving and the refusal. */
const RETURNED = { reason: "Piso ainda molhado perto da janela", before: 85 }, returnedIn = (unit) => bedsIn(unit).find((b) => b.state === "awaiting_cleaning");
const countOf = (beds, state) => beds.filter((b) => b.state === state).length;
const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const escapeText = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* The situation of a unit in words and colour. It speaks of places, never of which hospital suits a disease. */
function situation(unit, layer = "beds") {
  if (!unit.accepts) return { key: "closed", label: "Sem entrada", colour: "--muted" };
  if (unit.type === "clinic") return { key: "clinic", label: `${unit.modules.length} módulos`, colour: "--reserved" };
  const beds = bedsIn(unit), free = countOf(beds, "available"), queue = countOf(beds, "awaiting_cleaning");
  if (layer === "cleaning") return queue > 2 ? { key: "queue", label: `${queue} na fila da limpeza`, colour: "--awaiting_cleaning" } : { key: "calm", label: queue ? `${queue} na fila da limpeza` : "Sem fila de limpeza", colour: "--cleaning" };
  if (!free) return { key: "full", label: "Sem leito livre", colour: "--blocked" };
  return free / beds.length < 0.15 ? { key: "tight", label: `Poucas vagas: ${free} de ${beds.length}`, colour: "--awaiting_cleaning" } : { key: "free", label: `Com vagas: ${free} de ${beds.length}`, colour: "--available" };
}
const HEALTH_QUESTION = /\b(dor|dores|febre|sintoma|sintomas|remedio|remedios|medicamento|dose|diagnostico|tratamento|tratar|doenca|melhor hospital|sangramento|falta de ar|infarto|avc|passando mal)\b/;
/* Search by words: type, district, sector or module, places. No AI behind it. */
function findUnits(text) {
  const t = plain(text), found = [], has = (word) => t.includes(plain(word));
  if (HEALTH_QUESTION.test(t)) return { health: true, units: [], found };
  let list = [...UNITS];
  const keep = (label, test) => { found.push(label); list = list.filter(test); };
  const named = list.filter((u) => has(u.name)); if (named.length) keep(named.map((u) => u.name).join(", "), (u) => named.includes(u));
  else {
    if (/hospita/.test(t)) keep("hospitais", (u) => u.type === "hospital"); else if (/clinicas?\b/.test(t) && !/enfermaria/.test(t)) keep("clínicas", (u) => u.type === "clinic");
    if (/\bsus\b|public[oa]s?\b/.test(t)) keep("públicos", isPublic); else if (/particular|privad/.test(t)) keep("particulares", (u) => u.run === "private");
    const district = DISTRICTS.find((d) => new RegExp(`\\b${plain(d)}\\b`).test(t)); if (district) keep(`bairro ${district}`, (u) => u.district === district);
  }
  const sector = [...new Set([...SECTORS, ...UNITS.flatMap((u) => areasOf(u).map(({ area }) => area.name))])].find(has), wantsFree = /vaga|livre|disponiv/.test(t);
  if (sector) keep(`setor ${sector}`, (u) => areasOf(u).some(({ area }) => area.name === sector));
  const module = Object.entries(MODULE_NAMES).find(([, n]) => has(n) || (n === "Imagem" && /exame/.test(t)))?.[0]; if (module && !sector) keep(MODULE_NAMES[module].toLowerCase(), (u) => u.modules?.includes(module));
  const free = (u) => countOf(sector ? areasOf(u).filter(({ area }) => area.name === sector).flatMap(({ area }) => bedsOf(area)) : bedsIn(u), "available");
  if (wantsFree) keep("com leito livre", (u) => u.accepts && free(u) > 0);
  if (/limpeza/.test(t)) keep("com fila de limpeza", (u) => countOf(bedsIn(u), "awaiting_cleaning") > 0);
  return { health: false, found, sector, units: found.length ? list.sort((a, b) => free(b) - free(a)) : [], free };
}
