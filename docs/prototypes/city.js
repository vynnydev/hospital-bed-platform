/* The city, the trip through the sectors and the settings of each unit. The search follows fixed rules, with no AI behind it. */
const $ = (id) => document.getElementById(id);
const ico2 = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const manager = () => shell.user.role === "manager" || (shell.user.role === "desk" && !shell.user.group), staff = () => shell.user.role !== "patient";
const v = { mode: "city", unit: new URLSearchParams(location.search).get("unidade"), layer: "beds", query: "", result: null, zoom: 1, x: 0, y: 0, stop: 0, playing: false };
if (!unitById(v.unit)) v.unit = "modelo";
const plural2 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TIPS = () => staff() ? ["UTI com leito livre", "Hospitais públicos", "Clínicas com laboratório", "Com fila de limpeza"] : ["Clínicas no Centro", "Clínicas com farmácia", "Hospitais no Lago"];
const LEGEND = { beds: [["--available", "Com vagas"], ["--awaiting_cleaning", "Poucas vagas"], ["--blocked", "Sem leito livre"], ["--reserved", "Clínica"], ["--muted", "Sem entrada"]], cleaning: [["--awaiting_cleaning", "Fila maior que 2"], ["--cleaning", "Fila pequena ou vazia"], ["--reserved", "Clínica"], ["--muted", "Sem entrada"]] };

/* ---------- The city ---------- */
let map = null;
function fit() { const { clientWidth: w, clientHeight: h } = $("sky"); const wide = w / map.box[2], high = h / map.box[3]; return w < 700 ? Math.max(wide, high) : Math.min(wide, high); } // on a phone the city is dragged
function moveMap() {
  const sky = $("sky"), size = fit() * v.zoom, w = map.box[2] * size, h = map.box[3] * size, land = $("land");
  const mx = Math.max(0, (w - sky.clientWidth) / 2), my = Math.max(0, (h - sky.clientHeight) / 2);
  v.x = Math.min(mx, Math.max(-mx, v.x)); v.y = Math.min(my, Math.max(-my, v.y));
  land.style.width = `${map.box[2] * fit()}px`; land.style.height = `${map.box[3] * fit()}px`;
  land.style.setProperty("--z", v.zoom); land.style.transform = `translate(${(v.x - w / 2).toFixed(1)}px, ${(v.y - h / 2).toFixed(1)}px) scale(${v.zoom})`;
}
function flyTo(id, zoom = Math.max(v.zoom, 1.7)) {
  const tag = map.tags.find((t) => t.unit.id === id); if (!tag) return;
  v.zoom = zoom; const size = fit() * zoom;
  v.x = (map.box[2] / 2 - (tag.base[0] - map.box[0])) * size; v.y = (map.box[3] / 2 - (tag.base[1] - map.box[1])) * size + 40; moveMap();
}
const detail = (u) => {
  const s = situation(u, v.layer), beds = bedsIn(u);
  return `<h2>${u.name}</h2><p class="soft">${u.type === "clinic" ? "Clínica" : "Hospital"}, bairro ${u.district}<br>${RUN[u.run]}</p><p class="stat" style="--c:var(${s.colour})"><i></i>${s.label}</p>
    ${u.type === "clinic" ? `<p>${u.modules.map((m) => MODULE_NAMES[m]).join(", ")}.</p>` : `<ul class="lines">${areasOf(u).slice(0, 6).map(({ floor, area }) => `<li><span><b>${area.name}</b><small>${floor.name} andar</small></span><span>${countOf(bedsOf(area), "available")} de ${bedsOf(area).length} livres</span></li>`).join("")}</ul>`}
    <p class="soft" style="margin-top:10px">${u.type === "clinic" ? "Aberta" : "Visitas"} das ${u.from} às ${u.to}${beds.length ? `. ${beds.length} leitos` : ""}.</p>
    ${shell.user.pages.includes(u.type === "clinic" ? "clinic" : "bed-map") ? `<a class="go" href="${pageOf(u)}">${u.type === "clinic" ? "Abrir a clínica" : "Abrir o mapa de leitos"}</a>` : ""}${isPublic(u) && shell.user.pages.includes("queue") ? `<a class="go second" href="queue.html?unidade=${u.id}">Ver as filas do SUS</a>` : ""}<button type="button" class="go second" data-do="trip:${u.id}">Viajar pelos setores</button>${manager() ? `<button type="button" class="go second" data-do="setup:${u.id}">Configurar</button>` : ""}`;
};
function attention() {
  const hospitals = UNITS.filter((u) => u.type === "hospital"), list = [];
  for (const u of hospitals) for (const { area } of areasOf(u)) { const beds = bedsOf(area), free = countOf(beds, "available"), queue = countOf(beds, "awaiting_cleaning"); if (!free && queue) list.push([u, `${area.name}: nenhum livre, ${plural2(queue, "aguarda", "aguardam")} limpeza`, 3]); else if (!free) list.push([u, `${area.name}: nenhum leito livre`, 2]); else if (queue > 1) list.push([u, `${area.name}: ${queue} aguardam limpeza`, 1]); }
  return list.sort((a, b) => b[2] - a[2]).slice(0, 4);
}
function renderCity() {
  map = drawCityMap(v.layer, v.unit);
  const hit = v.result && !v.result.health ? new Set(v.result.units.map((u) => u.id)) : null, dim = (id) => hit?.size && !hit.has(id) ? "dim" : "", pos = ([x, y]) => `left:${((x - map.box[0]) / map.box[2] * 100).toFixed(2)}%;top:${((y - map.box[1]) / map.box[3] * 100).toFixed(2)}%`;
  $("hint").textContent = "Escolha um prédio, ou escreva o que procura. Arraste para andar pela cidade.";
  $("tools").innerHTML = `<div class="seek"><form id="seek"><input name="q" value="${escapeText(v.query)}" autocomplete="off" maxlength="120" placeholder="O que você procura na cidade?" aria-label="Buscar na cidade">${v.query ? `<button type="button" class="go second" data-do="clear" aria-label="Limpar a busca">${ico2('<path d="M6 6l12 12M18 6L6 18"/>')}</button>` : ""}<button class="go" aria-label="Buscar">${ico2('<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>')}</button></form>${v.query ? "" : `<div class="tips">${TIPS().map((t) => `<button type="button" data-do="seek:${t}">${t}</button>`).join("")}</div>`}</div>`;
  $("screen").innerHTML = `<div class="town"><div><div class="sky" id="sky"><div class="land" id="land"><svg viewBox="${map.box.join(" ")}" aria-hidden="true">${map.svg}</svg>
      ${map.tags.map((t) => `<button type="button" class="pin3 ${dim(t.unit.id)}" style="--c:var(${t.s.colour});${pos(t.at)}" data-do="pick:${t.unit.id}" aria-pressed="${v.unit === t.unit.id}" aria-label="${t.unit.name}, ${t.s.label}"><i></i><b>${t.unit.name}</b><small>${t.s.label}</small></button>`).join("")}</div>
      ${v.result ? `<div class="found"><p role="status">${v.result.health ? "Isso é com a equipe de saúde. Em emergência, ligue 192." : v.result.units.length ? `${plural2(v.result.units.length, "unidade", "unidades")}: ${v.result.found.join(", ")}` : v.result.found.length ? `Nada encontrado para ${v.result.found.join(", ")}. Tente outro bairro ou setor.` : "Tente um setor, um bairro ou um tipo de unidade."}</p><div>${v.result.units.map((u) => `<button type="button" data-do="pick:${u.id}" aria-pressed="${u.id === v.unit}"><b>${u.name}</b><small>${u.district}</small><small>${u.type === "clinic" ? situation(u).label : `${plural2(v.result.free(u), "livre", "livres")}${v.result.sector ? ` em ${v.result.sector}` : ""}`}</small></button>`).join("")}</div></div>` : ""}
      <div class="near"><button type="button" data-do="zoom:1.35" aria-label="Aproximar">${ico2('<path d="M12 5v14M5 12h14"/>')}</button><button type="button" data-do="zoom:0.74" aria-label="Afastar">${ico2('<path d="M5 12h14"/>')}</button><button type="button" data-do="whole" aria-label="Ver a cidade inteira">${ico2('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')}</button></div></div>
    <div class="under"><section class="box"><h3>O que merece atenção</h3>${staff() ? `<ul class="lines">${attention().map(([u, text]) => `<li><span><b>${u.name}</b><small>${text}</small></span><button type="button" class="go second" data-do="pick:${u.id}" aria-label="Ver ${u.name}">Ver</button></li>`).join("") || "<li>Nada parado agora.</li>"}</ul>` : `<p class="soft">Esta parte é da equipe dos hospitais.</p>`}</section>
    <section class="box"><h3>Cor dos prédios</h3><div class="layers">${[["beds", "Vagas"], ["cleaning", "Fila da limpeza"]].map(([id, t]) => `<button type="button" class="choice" data-do="layer:${id}" aria-pressed="${v.layer === id}">${t}</button>`).join("")}</div>
      <ul class="legend">${LEGEND[v.layer].map(([c, t]) => `<li style="--c:var(${c})"><i></i>${t}</li>`).join("")}</ul><p class="soft" style="margin:12px 0">A cidade, as unidades e os números são inventados. A busca lê palavras, sem IA ligada.</p>${manager() ? `<div class="row3"><button type="button" class="go second" data-do="create">Nova unidade</button><button type="button" class="go second" data-do="restore">Restaurar exemplo</button></div>` : ""}</section></div></div>
    <aside id="unit" aria-live="polite">${detail(unitById(v.unit))}</aside></div>`;
  const land = $("land"); land.style.transition = "none"; moveMap(); land.getBoundingClientRect(); land.style.transition = "";
  if (hit) document.querySelectorAll(".place").forEach((g) => g.classList.toggle("dim", !!dim(g.dataset.unit)));
  drag();
}
/* Choosing a unit keeps the drawing and changes only its marks. */
function pick(id) {
  v.unit = id; history.replaceState(null, "", `?unidade=${id}`);
  document.querySelectorAll(".place").forEach((g) => g.classList.toggle("on", g.dataset.unit === id)); document.querySelectorAll("[data-do^='pick:'][aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.do === `pick:${id}`));
  $("unit").innerHTML = detail(unitById(id)); flyTo(id);
}
function drag() {
  const sky = $("sky"); let from = null, moved = false;
  sky.onpointerdown = (e) => { if (e.button || e.target.closest(".near, .found")) return; from = [e.clientX - v.x, e.clientY - v.y, e.clientX, e.clientY]; moved = false; };
  sky.onpointermove = (e) => { if (!from) return; if (!moved && Math.hypot(e.clientX - from[2], e.clientY - from[3]) < 5) return; if (!moved) { moved = true; sky.setPointerCapture(e.pointerId); sky.classList.add("drag"); } v.x = e.clientX - from[0]; v.y = e.clientY - from[1]; moveMap(); };
  sky.onpointerup = sky.onpointercancel = (e) => { sky.classList.remove("drag"); if (from && !moved && e.type === "pointerup") { const g = e.target.closest(".place"); if (g) pick(g.dataset.unit); } from = null; };
}

/* ---------- The trip: one stop for each sector, or for each room of a clinic ---------- */
const stopsOf = (u) => u.type === "clinic" ? CLINIC.flat().filter((id) => u.modules.includes(id)).map((id) => ({ id, name: MODULE_NAMES[id], small: "Sala" })) : u.floors.flatMap((f) => f.areas.map((area, i) => ({ floor: f, area, index: i, name: area.name, small: `${f.name} andar` })));
let scene = null, timer = 0;
function sceneOf(u, stop) {
  const key = `${u.id}/${stop.floor?.id ?? "clinic"}`;
  if (scene?.key === key) return scene;
  if (u.type === "clinic") { const d = drawClinic(null); return { key, svg: d.svg, box: d.box, clinic: true, points: Object.fromEntries(d.places.map((p) => [p.id, [p.at[0], p.at[1] - 42]])) }; }
  const d = drawWard(stop.floor.areas, { selected: null, state: null }), n = stop.floor.areas.length;
  return { key, svg: d.svg, box: d.box, points: d.labels.map((l, i) => [d.box[0] + d.box[2] / 2, l.at[1]]), n };
}
const said = (u, stop) => { if (!stop.area) return ["Sala da clínica", stop.id in shellModules ? shellModules[stop.id] : ""]; const beds = bedsOf(stop.area), free = countOf(beds, "available"), queue = countOf(beds, "awaiting_cleaning") + countOf(beds, "cleaning"), out = beds.filter((b) => b.code === "D").length; return [`${plural2(free, "livre", "livres")} de ${beds.length}`, [queue && `${queue} em limpeza ou na fila`, out && `${plural2(out, "alta dada", "altas dadas")}`].filter(Boolean).join(", ")]; };
const shellModules = { images: "Exames e laudos", lab: "Resultados", office: "Atendimento e receita", ai: "Modelos e testes", chat: "Mensagens e atendentes", patient: "Área do paciente", pharmacy: "Estoque e receitas", finance: "Contas do mês", settings: "Módulos e permissões" };
function camera3(fresh) {
  const u = unitById(v.unit), stop = stopsOf(u)[v.stop], view3 = $("trip"), w = view3.clientWidth, h = view3.clientHeight, [bx, by, bw, bh] = scene.box, base = Math.min(w / bw, h / bh), point = scene.clinic ? scene.points[stop.id] : scene.points[stop.index];
  const zoom = scene.clinic ? 2.3 : scene.n > 1 ? 1.75 : 1.12, px = (point[0] - bx - bw / 2) * base + w / 2, py = (point[1] - by - bh / 2) * base + h / 2;
  view3.classList.toggle("fresh", !!fresh); $("flight").style.transform = `translate(${(w / 2 - px * zoom).toFixed(1)}px, ${(h / 2 - py * zoom).toFixed(1)}px) scale(${zoom})`; if (fresh) { view3.getBoundingClientRect(); view3.classList.remove("fresh"); }
}
function renderTrip() {
  const u = unitById(v.unit), stops = stopsOf(u); v.stop = Math.min(v.stop, stops.length - 1);
  scene = null; scene = sceneOf(u, stops[v.stop]);
  $("hint").textContent = "A câmera passa por um setor de cada vez.";
  $("tools").innerHTML = "";
  $("screen").innerHTML = `<div class="trip" id="trip"><div class="flight" id="flight"><svg viewBox="${scene.box.join(" ")}" aria-hidden="true">${scene.svg}</svg></div><p class="caption" id="caption" role="status" style="margin:0"></p></div>
    <div class="route" id="route" role="group" aria-label="Paradas da viagem">${stops.map((s, i) => `<button type="button" data-do="stop:${i}">${s.name}<small>${s.small}</small></button>`).join("")}</div>
    <div class="drive"><button type="button" class="go" id="play" data-do="play"></button><button type="button" class="go second" data-do="next:-1">Anterior</button><button type="button" class="go second" data-do="next:1">Próximo</button><a class="go second" id="open"></a><label class="field"><span>Unidade</span><select id="where">${UNITS.map((x) => `<option value="${x.id}" ${x === u ? "selected" : ""}>${x.name}</option>`).join("")}</select></label></div>`;
  $("where").onchange = (e) => { stopTrip(); v.unit = e.target.value; v.stop = 0; history.replaceState(null, "", `?unidade=${v.unit}#viagem`); renderTrip(); $("where").focus(); };
  marks(); camera3(true);
}
function marks() {
  const u = unitById(v.unit), stop = stopsOf(u)[v.stop], [a, b] = said(u, stop);
  $("caption").innerHTML = `<b>${stop.name}</b><span>${stop.area ? `${stop.small}. ${a}${b ? `. ${b}` : ""}` : b}</span>`;
  [...$("route").children].forEach((el, i) => { if (i === v.stop) { el.setAttribute("aria-current", "step"); const r = $("route"); r.scrollLeft = el.offsetLeft - r.offsetLeft - r.clientWidth / 2 + el.offsetWidth / 2; } else el.removeAttribute("aria-current"); });
  $("play").textContent = v.playing ? "Pausar" : "Viajar"; const open = $("open"), can = shell.user.pages.includes(u.type === "clinic" ? "clinic" : "bed-map"); open.hidden = !can; open.style.display = can ? "" : "none"; open.textContent = stop.area ? "Abrir este andar" : "Abrir esta sala"; open.href = pageOf(u, stop.area ? `andar-${stop.floor.id}` : stop.id);
}
function goStop(i) {
  const u = unitById(v.unit), stops = stopsOf(u); v.stop = (i + stops.length) % stops.length;
  const next = sceneOf(u, stops[v.stop]);
  if (next !== scene) { scene = next; $("flight").innerHTML = `<svg class="fade" viewBox="${scene.box.join(" ")}" aria-hidden="true">${scene.svg}</svg>`; camera3(true); } else camera3();
  marks();
}
function stopTrip() { clearInterval(timer); v.playing = false; if ($("play")) $("play").textContent = "Viajar"; }
function play() {
  if (v.playing) return stopTrip();
  const last = stopsOf(unitById(v.unit)).length - 1; if (v.stop === last) goStop(0);
  v.playing = true; marks(); timer = setInterval(() => { if (v.stop >= last) return stopTrip(); goStop(v.stop + 1); if (v.stop >= last) stopTrip(); }, 3200);
}

/* ---------- Settings of a unit ---------- */
let sheet = null, editing = null, told = "";
const clean = (text) => text.replace(/[<>&"]/g, "").trim().slice(0, 40);
const TAKEN = /[OHDR]/g; // occupied or reserved
const codesOf = (area) => Object.values({ ...area.left, ...area.right }).join("");
const mapCodes = (area, change) => ["left", "right"].forEach((side) => Object.keys(area[side]).forEach((room) => { area[side][room] = [...area[side][room]].map(change).join(""); }));
function openSetup(id) {
  sheet ??= shell.dialog("Configurar unidade", '<div class="pad"></div>');
  sheet.onclose = () => { render(); document.querySelector(`[data-do="setup:${v.unit}"]`)?.focus(); };
  editing = id; told = ""; drawSetup(); if (!sheet.open) sheet.showModal();
}
const fieldOf = (name, label, input) => `<label class="field"><span>${label}</span>${input.replace("#", `name="${name}"`)}</label>`;
const options = (list, now) => list.map((x) => `<option ${x === now ? "selected" : ""}>${x}</option>`).join("");
function sectorRow(f, area, i) {
  const left = (codesOf(area).match(TAKEN) ?? []).length, key = `${f.id}.${i}`, beds = bedsOf(area).length;
  const text = area.closing ? (left ? `Fechando: ${plural2(left, "paciente ou reserva", "pacientes ou reservas")} para transferir` : "Vazio, pronto para sair") : `${Object.keys({ ...area.left, ...area.right }).length} quartos, ${beds} leitos`;
  const buttons = !area.closing ? [["close", "Fechar setor"]] : [["reopen", "Reabrir"], left ? ["empty", "Simular transferências"] : ["remove", "Tirar setor"]];
  return `<li><span><b>${area.name}</b><small>${text}</small></span><span class="row3">${buttons.map(([a, t]) => `<button type="button" class="go second" data-set="${a}:${key}">${t}</button>`).join("")}</span></li>`;
}
function drawSetup() {
  const u = unitById(editing), hospital = u.type === "hospital", scroll = sheet.firstChild.scrollTop;
  sheet.firstChild.innerHTML = `<div class="bar-top"><h2>Configurar ${u.name}</h2>${shell.CLOSE}</div><p class="said" role="status">${told}</p>
    <h3>Unidade</h3><div class="two">${fieldOf("name", "Nome", `<input # value="${u.name}" maxlength="40">`)}${fieldOf("district", "Bairro", `<select #>${options(DISTRICTS, u.district)}</select>`)}${fieldOf("from", hospital ? "Visitas das" : "Aberta das", `<input # type="time" value="${u.from}">`)}${fieldOf("to", "até", `<input # type="time" value="${u.to}">`)}</div>
    ${hospital ? fieldOf("run", "Quem administra", `<select #>${Object.entries(RUN).map(([id, t]) => `<option value="${id}" ${id === u.run ? "selected" : ""}>${t}</option>`).join("")}</select>`) + '<p class="soft" style="margin:0 0 6px">As filas do SUS só existem em hospital público, mesmo quando uma entidade privada faz a gestão.</p>' : ""}
    <button type="button" class="flip" role="switch" aria-checked="${u.accepts}" data-set="accepts"><span>Aceita novas entradas<small>Desligada, a unidade sai das buscas por vaga</small></span><i></i></button>
    ${hospital ? `<h3>Setores</h3><p class="soft" style="margin:0">Um setor com pacientes não some do mapa. Feche, transfira as pessoas e só então tire.</p>${[...u.floors].reverse().map((f) => `<div class="floor3"><h4>${f.name} andar</h4><ul class="lines">${f.areas.map((a, i) => sectorRow(f, a, i)).join("")}</ul></div>`).join("")}
      <h3>Novo setor</h3><form id="add"><div class="two">${fieldOf("sector", "Setor", `<select #>${options(SECTORS)}</select>`)}${fieldOf("floor", "Andar", `<select #>${u.floors.filter((f) => f.areas.length < 2).map((f) => `<option value="${f.id}">${f.name} andar</option>`).join("")}${u.floors.length < 6 ? '<option value="new">Novo andar, no topo</option>' : ""}</select>`)}${fieldOf("rooms", "Quartos", `<select #>${options(["4", "6", "8", "10"], "6")}</select>`)}${fieldOf("beds", "Leitos por quarto", `<select #>${options(["1", "2"], "2")}</select>`)}</div><button class="go" ${u.floors.length >= 6 && u.floors.every((f) => f.areas.length > 1) ? "disabled" : ""}>Adicionar setor</button></form>`
    : `<h3>Módulos</h3>${Object.entries(MODULE_NAMES).filter(([m]) => m !== "settings").map(([m, t]) => `<button type="button" class="flip" role="switch" aria-checked="${u.modules.includes(m)}" data-set="module:${m}"><span>${t}<small>${shellModules[m]}</small></span><i></i></button>`).join("")}`}
    ${u.created ? `<h3>Excluir</h3><button type="button" class="go second" data-set="delete">Excluir esta unidade</button>` : ""}<p class="soft" style="margin:18px 0 0">As mudanças ficam só neste navegador.</p>`;
  sheet.firstChild.scrollTop = scroll;
}
function addSector(u, { sector, floor, rooms, beds }) {
  const f = floor === "new" ? { id: u.floors.at(-1).id + 1, name: `${u.floors.at(-1).id + 1}º`, areas: [] } : u.floors.find((x) => x.id === +floor);
  if (floor === "new") u.floors.push(f);
  const used = f.areas.flatMap((a) => Object.keys({ ...a.left, ...a.right }).map(Number)), start = used.length ? Math.ceil((Math.max(...used) + 1) / 10) * 10 : f.id * 100, same = areasOf(u).filter(({ area }) => area.name.startsWith(sector)).length;
  const side = (first) => Object.fromEntries(Array.from({ length: rooms / 2 }, (_, r) => [start + first + r * 2, "L".repeat(+beds)]));
  f.areas.push({ name: same ? `${sector} ${same + 1}` : sector, left: side(1), right: side(2) });
  told = `${sector} entrou no ${f.name} andar, com ${rooms * beds} leitos livres.`;
}
const SET = {
  accepts: (u) => { u.accepts = !u.accepts; }, module: (u, m) => { u.modules = Object.keys(MODULE_NAMES).filter((x) => x === m ? !u.modules.includes(m) : u.modules.includes(x)); },
  close: (u, f, i) => { const a = f.areas[i]; a.closing = true; mapCodes(a, (c) => "OHDR".includes(c) ? c : "B"); told = `${a.name} não recebe mais ninguém. Os leitos vagos foram bloqueados.`; },
  reopen: (u, f, i) => { const a = f.areas[i]; delete a.closing; mapCodes(a, (c) => c === "B" ? "A" : c); told = `${a.name} reaberto. Os leitos vagos aguardam limpeza.`; },
  empty: (u, f, i) => { mapCodes(f.areas[i], () => "B"); told = `Transferências simuladas. ${f.areas[i].name} está vazio.`; },
  remove: (u, f, i) => {
    if (areasOf(u).length === 1) { told = "Um hospital precisa de pelo menos um setor."; return; }
    if (f.areas.length === 1 && f !== u.floors.at(-1)) { told = `O ${f.name} andar ficaria vazio no meio do prédio. Coloque outro setor nele antes.`; return; }
    const [a] = f.areas.splice(i, 1); if (!f.areas.length) u.floors.pop(); told = `${a.name} saiu do hospital.`; },
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-set]"); if (!b || !sheet?.contains(b)) return;
  const [action, value = ""] = b.dataset.set.split(":"), u = unitById(editing); told = "";
  if (action === "delete") { UNITS.splice(UNITS.indexOf(u), 1); v.unit = "modelo"; saveNetwork(); sheet.close(); return; }
  if (/^\d/.test(value)) { const [f, i] = value.split(".").map(Number); SET[action](u, u.floors.find((x) => x.id === f), i); } else SET[action](u, value);
  saveNetwork(); drawSetup(); (sheet.querySelector(`[data-set="${b.dataset.set}"]`) ?? sheet.querySelector(`[data-set$=":${value}"]`) ?? sheet.querySelector(".close")).focus();
});
document.addEventListener("change", (e) => {
  if (!sheet?.contains(e.target) || e.target.closest("#add") || !e.target.name) return;
  const u = unitById(editing), value = clean(e.target.value); if (!value) { e.target.value = u[e.target.name]; return; }
  u[e.target.name] = value; saveNetwork(); sheet.querySelector(".bar-top h2").textContent = `Configurar ${u.name}`;
});
function createUnit() {
  const box = createUnit.box ??= shell.dialog("Nova unidade", '<div class="pad"></div>'), spot3 = CITY.spots.find((p) => !UNITS.some((u) => u.block.join() === p.join()));
  box.firstChild.innerHTML = `<div class="bar-top"><h2>Nova unidade</h2>${shell.CLOSE}</div>${spot3 ? `<form id="new" style="margin-top:16px">${fieldOf("name", "Nome", '<input # required maxlength="40">')}<div class="two">${fieldOf("type", "Tipo", '<select #><option value="hospital">Hospital</option><option value="clinic">Clínica</option></select>')}${fieldOf("district", "Bairro", `<select #>${options(DISTRICTS)}</select>`)}</div><button class="go">Criar unidade</button></form>` : `<p class="alert" style="margin-top:16px">A cidade do protótipo está cheia. Exclua uma unidade criada antes.</p>`}`;
  box.spot = spot3; box.showModal();
}
document.addEventListener("submit", (e) => {
  const id = e.target.id; if (!["seek", "add", "new"].includes(id)) return; e.preventDefault(); const data = Object.fromEntries(new FormData(e.target));
  if (id === "seek") return seek(data.q);
  if (id === "add") { addSector(unitById(editing), data); saveNetwork(); drawSetup(); sheet.firstChild.scrollTop = 0; return; }
  const name = clean(data.name); if (!name) return;
  const u = { id: `nova-${Date.now()}`, created: true, run: data.type === "clinic" ? "private" : "public", accepts: true, goal: 40, from: "08:00", to: "18:00", type: data.type, name, district: data.district, block: createUnit.box.spot };
  if (u.type === "clinic") u.modules = ["office", "chat", "patient", "finance", "settings"]; else { u.floors = [{ id: 1, name: "1º", areas: [{ name: "Observação", left: { 101: "LL", 103: "LL" }, right: { 102: "LL", 104: "LL" } }] }]; }
  UNITS.push(u); saveNetwork(); createUnit.box.close(); v.unit = u.id; v.result = null; v.query = ""; render(); flyTo(u.id); openSetup(u.id);
});

/* ---------- Actions ---------- */
function seek(text) { v.query = text.trim(); v.result = v.query ? findUnits(v.query) : null; if (v.result?.units.length && !v.result.units.some((u) => u.id === v.unit)) v.unit = v.result.units[0].id; v.zoom = 1; v.x = v.y = 0; renderCity(); document.querySelector("#seek input").focus(); }
const DO = {
  mode: (m) => { stopTrip(); v.mode = m; history.replaceState(null, "", `?unidade=${v.unit}${m === "trip" ? "#viagem" : ""}`); render(); document.querySelector(`[data-do="mode:${m}"]`).focus(); }, pick, seek, clear: () => seek(""),
  layer: (l) => { v.layer = l; renderCity(); document.querySelector(`[data-do="layer:${l}"]`).focus(); }, zoom: (n) => { const to = Math.min(3, Math.max(1, v.zoom * n)); v.x *= to / v.zoom; v.y *= to / v.zoom; v.zoom = to; moveMap(); }, whole: () => { v.zoom = 1; v.x = v.y = 0; moveMap(); },
  trip: (id) => { v.unit = id; v.stop = 0; flyTo(id, 3); setTimeout(() => { DO.mode("trip"); play(); $("mode").scrollIntoView({ block: "start" }); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520); }, setup: openSetup, create: createUnit,
  restore: () => { if (!confirm("Restaurar as unidades do exemplo? As mudanças feitas aqui serão perdidas.")) return; stored.drop("network-1"); UNITS.splice(0, UNITS.length, ...sampleUnits()); v.unit = "modelo"; seek(""); },
  stop: (i) => { stopTrip(); goStop(+i); }, next: (n) => { stopTrip(); goStop(v.stop + +n); }, play,
};
document.querySelector("main").addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (!b) return; const i = b.dataset.do.indexOf(":"); i < 0 ? DO[b.dataset.do]() : DO[b.dataset.do.slice(0, i)](b.dataset.do.slice(i + 1)); });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopTrip(); });
function render() { if (document.querySelector("main").hidden) return; document.querySelectorAll("#mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.do === `mode:${v.mode}`)); v.mode === "trip" ? renderTrip() : renderCity(); }
let size = 0; addEventListener("resize", () => { cancelAnimationFrame(size); size = requestAnimationFrame(() => { if ($("trip")) camera3(true); else if ($("sky")) moveMap(); }); });
shell.onUser(() => { stopTrip(); render(); });
function start() { const hash = location.hash.slice(1); if (hash === "viagem") v.mode = "trip"; render(); if (hash === "configurar" && manager()) openSetup(v.unit); }
addEventListener("hashchange", start); start();
