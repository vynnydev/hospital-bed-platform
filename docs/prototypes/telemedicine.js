/* The video room is simulated: nobody is on the other side, and the image of the camera never leaves this computer.
   The patient agrees before entering and can ask for a visit in person at any time. The doctor writes and signs the record. */
const $ = (id) => document.getElementById(id), user3 = (id) => shell.USERS.find((u) => u.id === id);
const ico3 = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const DOCTOR = "Dra. Sofia Lins", PATIENT = "Bruno Sales";
const ICONS = {
  end: '<path d="M3 14c5-5 13-5 18 0l-2.5 3-4-1.500v-3c-1.7-.5-3.3-.5-5 0v3L5.5 17z"/>', cam: '<rect x="3" y="6.5" width="12" height="11" rx="3"/><path d="M15 11l6-3.500v9L15 13"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  words: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 12h5M15 12h2M7 15.500h2M12 15.500h5"/>', light: '<path d="M4 14v-3h4l5-4v11l-5-4zM17 9.500a4 4 0 0 1 0 6"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  weight: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5.5 5.5 0 0 1 8 0l-2.5 2h-3zM12 11l1-2"/>', heart: '<path d="M12 20S4 15 4 9.500A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.500C20 15 12 20 12 20zM7 11.500h2.500l1.5-2.5 2 4 1.2-1.500H17"/>', drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
};
const today = new Date(); today.setHours(0, 0, 0, 0); const inDays = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
const short = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }), monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const VISITS = [
  { id: 0, what: "Clínica geral", date: today, time: "Agora", why: "Retorno de rotina", video: true, state: "Sala aberta" },
  { id: 1, what: "Cardiologia", date: inDays(6), time: "14h", why: "Mostrar exames", video: true, state: "A confirmar" },
  { id: 2, what: "Nutrição", date: inDays(13), time: "10h30", why: "Primeira consulta", video: true, state: "A confirmar" },
  { id: 3, what: "Clínica geral", date: inDays(27), time: "9h", why: "Retorno de rotina", video: false, state: "Confirmada" },
];
const WEIGHT = [["jul", 84.2], ["ago", 83.6], ["set", 83.9], ["out", 82.4], ["nov", 81.8], ["dez", 81.5]]; // informed by the patient, invented
const LINES = { patient: ["Olá, Bruno. Você me ouve bem?", "Vou anotar a nossa conversa no seu prontuário.", "Você pode pedir uma consulta presencial quando quiser.", "Tem alguma dúvida antes de terminarmos?"], doctor: ["Olá, doutora. Ouço bem, sim.", "Trouxe as medidas que anotei em casa.", "Prefiro o retorno por vídeo, moro longe.", "Pode me mandar o resumo pelo aplicativo?"] };
const c = { view: shell.user.role === "doctor" ? "doctor" : "patient", step: "lobby", agreed: false, cam: true, mic: true, words: true, light: false, real: null, begin: 0, line: 0, month: new Date(today.getFullYear(), today.getMonth(), 1), day: null, note: "", person: false, signed: false, said: "", clock: 0 };

/* ---------- The drawings ---------- */
/* A larger portrait of the people of the prototype. */
function portrait({ skin, dark, hair, lit, style, wear, doctor }) {
  const curls = style === "curly" ? [[118, 150, 42], [100, 205, 40], [104, 262, 36], [282, 150, 42], [300, 205, 40], [296, 262, 36], [150, 104, 44], [200, 88, 48], [250, 104, 44], [124, 304, 28], [276, 304, 28]] : [], ring = ([x, y, r], fill, k = 1) => `<circle cx="${x}" cy="${y}" r="${r * k}" fill="${fill}"/>`;
  return `<g>${curls.map((p) => ring(p, hair)).join("")}${curls.map(([x, y, r]) => ring([x - r * 0.2, y - r * 0.25, r], lit, 0.6)).join("")}
    <path d="M160 300h80v70c-22 34-58 34-80 0z" fill="${dark}"/><path d="M24 560c4-120 34-168 120-190 28 32 84 32 112 0 86 22 116 70 120 190z" fill="${wear}"/>
    ${doctor ? `<path d="M148 366l52 92 52-92 12 4-64 190-64-190z" fill="#1fa596"/><path d="M144 370c-86 22-116 70-120 190h150z" fill="#f5f8fb"/><path d="M256 370c86 22 116 70 120 190H226z" fill="#e2eaf2"/><path d="M144 370l-24 52 30 8-12 22 58 108zM256 370l24 52-30 8 12 22-58 108z" fill="#ffffff"/><path d="M138 452l58 108M262 452l-58 108" stroke="#b9c7d6" stroke-width="2.5"/>
      <path d="M142 372c-12 60 4 92 26 112M258 372c14 50 6 80-4 108" fill="none" stroke="#24364b" stroke-width="7" stroke-linecap="round"/><path d="M168 484c-14 10-14 34 4 38M168 484c18 2 22 26 8 36" fill="none" stroke="#24364b" stroke-width="6" stroke-linecap="round"/><circle cx="252" cy="492" r="15" fill="#9fb0c2"/><circle cx="252" cy="492" r="8" fill="#e2eaf2"/><rect x="286" y="470" width="52" height="34" rx="6" fill="#d5e8f7"/><path d="M294 481h26M294 491h36" stroke="#4b708f" stroke-width="3.5" stroke-linecap="round"/>` : `<path d="M146 370c26 40 82 40 108 0" fill="none" stroke="#5f449f" stroke-width="12"/>`}
    <ellipse cx="122" cy="232" rx="13" ry="22" fill="${dark}"/><ellipse cx="278" cy="232" rx="13" ry="22" fill="${dark}"/>
    <path d="M124 208c0-66 32-98 76-98s76 32 76 98c0 74-34 132-76 132s-76-58-76-132z" fill="${skin}"/><path d="M200 110c44 0 76 32 76 98 0 74-34 132-76 132 32-30 48-74 48-130s-14-86-48-100z" fill="${dark}" opacity=".38"/>
    ${style === "curly" ? `<path d="M120 214c0-74 34-116 84-116 48 0 78 38 78 112-18-14-30-36-36-56-34 22-88 14-104 8-4 22-10 40-22 52z" fill="${hair}"/><path d="M146 146c18-26 50-36 82-26" fill="none" stroke="${lit}" stroke-width="8" stroke-linecap="round"/>` : `<path d="M121 196c-4 14-4 30 0 44M279 196c4 14 4 30 0 44" stroke="${hair}" stroke-width="9" stroke-linecap="round"/>`}
    <g fill="#fff"><ellipse cx="168" cy="222" rx="15" ry="9.5"/><ellipse cx="232" cy="222" rx="15" ry="9.5"/></g><g fill="#4a2f20"><circle cx="168" cy="222" r="8"/><circle cx="232" cy="222" r="8"/></g><g fill="#fff"><circle cx="171" cy="219" r="2.5"/><circle cx="235" cy="219" r="2.5"/></g>
    <path d="M150 217q18-13 36 0M214 217q18-13 36 0" fill="none" stroke="#2b1c15" stroke-width="3.5" stroke-linecap="round"/><path d="M148 199q19-12 38-3M214 196q20-9 38 3" fill="none" stroke="${hair}" stroke-width="6" stroke-linecap="round"/>
    <path d="M200 226c-3 18-9 28-9 34 4 6 14 6 18 1" fill="none" stroke="${dark}" stroke-width="4.5" stroke-linecap="round"/><path d="M168 284q32 32 64 0q-32 9-64 0z" fill="#fff" stroke="#a34b45" stroke-width="4.5" stroke-linejoin="round"/><g fill="#e8806f" opacity=".26"><circle cx="148" cy="260" r="16"/><circle cx="250" cy="260" r="16"/></g>
    ${doctor ? "" : '<g fill="none" stroke="#2b3a4d" stroke-width="5"><rect x="143" y="202" width="48" height="39" rx="16"/><rect x="209" y="202" width="48" height="39" rx="16"/><path d="M191 218q9-6 18 0"/></g>'}</g>`.replace(/(\.\d)00/g, "$1");
}
const LOOKS = {
  doctor: { skin: "#f0c8a8", dark: "#d79f7d", hair: "#6f3a20", lit: "#94532f", style: "curly", wear: "#f5f8fb", doctor: true },
  patient: { skin: "#e8bc98", dark: "#c98f6b", hair: "#8d7a6d", lit: "#8d7a6d", style: "bald", wear: "#7c5cc4" },
};
/* What is behind each person, in 3D and out of focus, as in a real camera. */
const scenes = {};
function scene(id) {
  return scenes[id] ??= (() => {
    look({ x: 9, y: 2.5, tilt: 16, far: 30 }); shadows = [];
    const doctor = id === "doctor", wall = doctor ? ["#36566a", "#223a4c"] : ["#8a7a6b", "#5f5247"];
    const inside = doctor ? leftFace(11.6, 16.8, 0.03, 2.4, 6.2, "url(#r-sky)") + [14.2].map((x) => leftFace(x - 0.05, x + 0.05, 0.04, 2.4, 6.2, "#e8eef5")).join("") + drawShelves(0.8, 0.2, 4.6, 4) + block(6.2, 0.2, 9.6, 0.9, 0, 1.9, WOOD) + block(6.6, 0.3, 7.9, 0.7, 1.9, 2.1, CASE) + drawPlant(15.8, 1.5, 1.5)
      : leftFace(1, 5.2, 0.03, 2.2, 6, "url(#r-sky)") + leftFace(3.05, 3.15, 0.04, 2.2, 6, "#e8eef5") + block(10.5, 0.1, 16.5, 0.7, 3.4, 3.6, WOOD) + [11, 11.5, 12, 13.2, 13.7].map((x, i) => block(x, 0.2, x + 0.35, 0.6, 3.6, 4.5 + (i % 3) * 0.2, [["#38bdf8", "#2a8fc0", "#1f6f96"], ["#fbbf24", "#c99312", "#96690a"], ["#34d399", "#22a374", "#187a56"]][i % 3])).join("") + block(3, 1.2, 15, 2.6, 0, 1.7, material("chair")) + drawPlant(16.8, 1.2, 1.3);
    shadows = null;
    return `<svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="w-${id}" x2="1" y2="1"><stop stop-color="${wall[0]}"/><stop offset="1" stop-color="${wall[1]}"/></linearGradient><filter id="b-${id}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2"/></filter></defs><rect width="960" height="600" fill="url(#w-${id})"/><g filter="url(#b-${id})"><g transform="translate(480 500) scale(2.9)">${inside}</g></g><g transform="translate(272 56) scale(1.04)">${portrait(LOOKS[id])}</g></svg>`;
  })();
}

/* ---------- The call ---------- */
const other = () => c.view === "doctor" ? "patient" : "doctor", face3 = (id) => people.picture(user3(id === "doctor" ? "sofia" : "bruno")).replaceAll("f-", "v-");
const clockText = () => { const s = Math.floor((Date.now() - c.begin) / 1000); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
const selfView = () => c.real && c.cam ? "<video id=\"live\" autoplay muted playsinline></video><span>Sua câmera</span>" : c.cam && !c.light ? `${scene(c.view).replaceAll(`w-${c.view}`, "w-me").replaceAll(`b-${c.view}`, "b-me")}<span>Você</span>` : `<div class="dark3">${face3(c.view)}</div><span>Câmera desligada</span>`;
const key3 = (id, icon, on, off, cls = "") => `<button type="button" class="${cls}" data-do="${id}" ${c[id] === undefined ? "" : `aria-pressed="${c[id]}"`} aria-label="${c[id] === false ? off : on}" title="${c[id] === false ? off : on}">${ico3(ICONS[icon])}</button>`;
function drawStage() {
  const live = c.step === "call", who = other();
  $("stage").innerHTML = `<div class="feed">${c.light && live ? `<div class="dark3">${face3(who)}</div>` : scene(who)}</div><div class="shade"></div>
    <div class="name3"><b>${who === "doctor" ? DOCTOR : PATIENT}</b><span id="time">${live ? clockText() : who === "doctor" ? "Clínica geral" : "Paciente fictício"}</span></div>
    ${live ? `<p class="words3" id="words" aria-live="polite">${c.words ? `<span>${LINES[c.view][c.line]}</span>` : ""}</p><div class="self">${selfView()}</div><div class="keys" role="group" aria-label="Controles da chamada">${key3("leave", "end", "Encerrar a consulta", "", "end")}${key3("cam", "cam", "Desligar a câmera", "Ligar a câmera")}${key3("mic", "mic", "Desligar o microfone", "Ligar o microfone")}${key3("words", "words", "Esconder as legendas", "Mostrar as legendas")}<button type="button" data-do="light" aria-pressed="${c.light}" aria-label="Só áudio, para internet fraca" title="Só áudio, para internet fraca">${ico3(ICONS.light)}</button>${key3("full", "full", "Tela cheia", "")}</div>`
    : `<div class="lobby"><div>${c.step === "over" ? `<h2>Consulta encerrada</h2><p>${c.view === "doctor" ? "Falta assinar o registro no prontuário." : "O resumo aparece na sua área quando a médica assinar."}</p><button type="button" class="go" data-do="again">Voltar à sala de espera</button>`
      : `<h2>${c.view === "doctor" ? `${PATIENT} está na sala` : `${DOCTOR} espera você`}</h2><p>${c.view === "doctor" ? "Confira se o paciente autorizou o atendimento por vídeo." : "Procure um lugar silencioso, com boa luz."}</p><button type="button" class="go second" data-do="test">${c.real ? "Desligar minha câmera" : "Testar minha câmera"}</button>${c.real ? '<video id="live" autoplay muted playsinline style="width:100%;border-radius:16px;margin-top:8px;transform:scaleX(-1)"></video>' : ""}
        ${c.view === "doctor" ? `<p class="mark" style="--c:var(--available);margin-top:12px"><i></i>Autorização do paciente registrada (simulado)</p>` : `<label class="agree"><input type="checkbox" id="agree" ${c.agreed ? "checked" : ""}><span>Autorizo o atendimento por vídeo e o uso dos meus dados nesta consulta. Posso recusar e pedir atendimento presencial.</span></label>`}
        <button type="button" class="go" data-do="enter" id="enter" ${c.view === "patient" && !c.agreed ? "disabled" : ""}>Entrar na consulta</button>${c.view === "patient" ? '<button type="button" class="go second" data-do="inperson:0">Prefiro presencial</button>' : ""}`}</div></div>`}`;
  if (c.real && $("live")) $("live").srcObject = c.real;
  if ($("agree")) $("agree").onchange = (e) => { c.agreed = e.target.checked; $("enter").disabled = !c.agreed; };
}
function stopCamera() { c.real?.getTracks().forEach((t) => t.stop()); c.real = null; }
function tick() { if (c.step !== "call" || !$("time")) return; $("time").textContent = clockText(); const line3 = Math.min(LINES[c.view].length - 1, Math.floor((Date.now() - c.begin) / 7000)); if (line3 !== c.line) { c.line = line3; if (c.words) $("words").innerHTML = `<span>${LINES[c.view][line3]}</span>`; } }
function finish(step) { clearInterval(c.clock); stopCamera(); if (document.fullscreenElement) document.exitFullscreen(); c.step = step; }

/* ---------- Around the call ---------- */
const colour3 = { "Sala aberta": "--cleaning", Confirmada: "--available", "A confirmar": "--awaiting_cleaning", "Presencial pedida": "--reserved" };
function drawVisits() {
  $("visits").innerHTML = `<h2>${c.view === "doctor" ? `Consultas de ${PATIENT}` : "Próximas consultas"}</h2><table class="vast"><thead><tr><th>Especialidade</th><th>Data</th><th>Hora</th><th class="far">Motivo</th><th class="far">Forma</th><th>Situação</th><th></th></tr></thead><tbody>${VISITS.map((x) => `<tr class="${c.day === +x.date ? "lit" : ""}"><td>${x.what}</td><td>${short.format(x.date).replace(".", "").replace(" de ", " ")}</td><td>${x.time}</td><td class="far">${x.why}</td><td class="far">${x.video ? "Vídeo" : "Presencial"}</td><td><span class="mark" style="--c:var(${colour3[x.state]})"><i></i>${x.state}</span></td><td>${c.view === "patient" && x.state === "A confirmar" ? `<button type="button" class="go" data-do="confirm:${x.id}" aria-label="Confirmar ${x.what}">Confirmar</button>` : c.view === "patient" && x.video && x.id && x.state === "Confirmada" ? `<button type="button" class="go second" data-do="inperson:${x.id}" aria-label="Pedir presencial em ${x.what}">Pedir presencial</button>` : ""}</td></tr>`).join("")}</tbody></table>`;
}
function plot() {
  const W = 336, H = 92, low = 80.5, high = 85, pts = WEIGHT.map(([, v], i) => [18 + i * (W - 36) / (WEIGHT.length - 1), 78 - (v - low) / (high - low) * 64]);
  const path = pts.map(([x, y], i) => { if (!i) return `M${x} ${y.toFixed(1)}`; const [a, b] = pts[i - 1], m = (a + x) / 2; return `C${m} ${b.toFixed(1)} ${m} ${y.toFixed(1)} ${x} ${y.toFixed(1)}`; }).join("");
  return { pts, W, svg: `<svg class="plot" id="plot" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" tabindex="0" aria-label="Peso informado, em quilos: ${WEIGHT.map(([m, v]) => `${m} ${String(v).replace(".", ",")}`).join(", ")}. Use as setas para ver cada mês."><path d="${path}L${W} ${pts.at(-1)[1]}V${H}H0V${pts[0][1]}Z" fill="var(--accent)" opacity=".16"/><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/><line id="cross" y1="0" y2="${H}" stroke="var(--muted)" stroke-width="1" vector-effect="non-scaling-stroke"/><ellipse id="dot" rx="5" ry="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/></svg>` };
}
function drawSide() {
  const p = plot(), first = new Date(c.month), shift = (first.getDay() + 6) % 7, count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), title = monthName.format(first);
  const record = `<section class="box"><h2>Prontuário</h2><p class="soft">Última consulta presencial há 64 dias. Em acompanhamento longo, o <a href="https://sistemas.cfm.org.br/normas/arquivos/resolucoes/BR/2022/2314_2022.pdf">CFM pede</a> uma a cada 180 dias, no máximo.</p><label class="field"><span>Registro do atendimento por telemedicina</span><textarea id="note" maxlength="600" ${c.signed ? "readonly" : ""}>${escapeText(c.note)}</textarea></label><button type="button" class="flip" role="switch" aria-checked="${c.person}" data-do="person" ${c.signed ? "disabled" : ""}><span>Indicar consulta presencial<small>A decisão é da médica</small></span><i></i></button><button type="button" class="go" style="width:100%;margin-top:10px" data-do="sign" id="sign" ${c.signed || !c.note.trim() ? "disabled" : ""}>${c.signed ? "Registro assinado (simulado)" : "Assinar registro"}</button></section>`;
  $("side").innerHTML = `${c.view === "doctor" ? record : ""}<div class="body3"><section class="box weight"><div><h2>${ico3(ICONS.weight)}Peso</h2><span class="big3">81,5<small>kg</small></span></div>${p.svg}<output id="tip3"></output></section><section class="box"><h2>${ico3(ICONS.heart)}Batimentos</h2><span class="big3">72<small>bpm</small></span></section><section class="box"><h2>${ico3(ICONS.drop)}Glicose</h2><span class="big3">94<small>mg/dL</small></span></section></div><p class="soft" style="margin:-8px 6px 0">Medidas inventadas, como se o paciente tivesse anotado em casa. O sistema não interpreta; quem avalia é a médica.</p>
    <section class="box"><div class="month"><button type="button" data-do="month:-1" aria-label="Mês anterior">${ico3(ICONS.left)}</button><h2 aria-live="polite">${title[0].toUpperCase()}${title.slice(1)}</h2><button type="button" data-do="month:1" aria-label="Próximo mês">${ico3(ICONS.right)}</button></div><div class="days">${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => `<small>${d}</small>`).join("")}${'<span class="void"></span>'.repeat(shift)}${Array.from({ length: count }, (_, i) => { const d = +new Date(first.getFullYear(), first.getMonth(), i + 1), has = VISITS.filter((x) => +x.date === d), now = d === +today ? "today" : ""; return has.length ? `<button type="button" class="${now}" data-do="day:${d}" aria-pressed="${c.day === d}" aria-label="Dia ${i + 1}, ${has.map((x) => x.what).join(", ")}">${i + 1}</button>` : `<span class="${now}">${i + 1}</span>`; }).join("")}</div></section>
    ${c.view === "patient" ? `<section class="box rights"><h2>Você pode escolher</h2><p>A <a href="https://www2.camara.leg.br/legin/fed/lei/2022/lei-14510-27-dezembro-2022-793576-publicacaooriginal-166678-pl.html">lei da telessaúde</a> garante o atendimento presencial sempre que você pedir.</p><button type="button" class="go" data-do="inperson:0">Pedir consulta presencial</button></section>` : ""}`;
  let at3 = WEIGHT.length - 1; const mark3 = (i) => { at3 = Math.max(0, Math.min(WEIGHT.length - 1, i)); const [x, y] = p.pts[at3], el = $("plot"), wide = el.getBoundingClientRect().width || p.W; $("cross").setAttribute("x1", x); $("cross").setAttribute("x2", x); $("dot").setAttribute("cx", x); $("dot").setAttribute("cy", y); $("dot").setAttribute("rx", 5 * p.W / wide); const t = $("tip3"); t.textContent = `${WEIGHT[at3][0]}: ${String(WEIGHT[at3][1]).replace(".", ",")} kg`; t.style.left = `${Math.max(48, Math.min(wide - 48, x / p.W * wide))}px`; };
  mark3(at3); $("plot").onpointermove = (e) => { const r = $("plot").getBoundingClientRect(); mark3(Math.round(((e.clientX - r.left) / r.width * p.W - 18) / (p.W - 36) * (WEIGHT.length - 1))); }; $("plot").onkeydown = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); mark3(at3 + (e.key === "ArrowLeft" ? -1 : 1)); } };
  if ($("note")) $("note").oninput = (e) => { c.note = e.target.value; $("sign").disabled = !c.note.trim(); };
}
function hint(text) { c.said = text; $("hint").textContent = text || (c.view === "doctor" ? "Sala simulada. A médica decide se o vídeo basta ou se precisa ser presencial." : "Sala simulada. Ninguém está do outro lado, e a sua imagem não sai do computador."); }
function render() {
  const role = shell.user.role, can = !["doctor", "patient"].includes(role); $("views").parentElement.style.display = can ? "" : "none";
  $("views").innerHTML = `<legend>Ver como</legend>${[["patient", "Paciente"], ["doctor", "Médica"]].map(([id, t]) => `<button type="button" class="choice" data-do="view:${id}" aria-pressed="${c.view === id}">${t}</button>`).join("")}`;
  if (!$("stage")) $("screen").innerHTML = '<div class="tele into-band"><div><div class="box room3"><p class="result" id="hint" role="status"></p><section class="stage3" id="stage" aria-label="Sala de vídeo"></section></div><section class="box" id="visits"></section></div><div id="side"></div></div>';
  drawStage(); drawVisits(); drawSide(); hint(c.said);
}
const DO = {
  view: (id) => { finish("lobby"); c.view = id; c.said = ""; render(); },
  enter: () => { c.step = "call"; c.begin = Date.now(); c.line = 0; c.said = ""; clearInterval(c.clock); c.clock = setInterval(tick, 1000); drawStage(); hint(""); },
  leave: () => { finish("over"); drawStage(); hint("Consulta encerrada. A câmera foi desligada."); }, again: () => { c.step = "lobby"; drawStage(); hint(""); },
  cam: () => { c.cam = !c.cam; drawStage(); }, mic: () => { c.mic = !c.mic; drawStage(); hint(c.mic ? "Microfone ligado." : "Microfone desligado."); }, words: () => { c.words = !c.words; drawStage(); }, light: () => { c.light = !c.light; drawStage(); hint(c.light ? "Só áudio. Gasta menos internet e a consulta continua." : ""); },
  full: () => document.fullscreenElement ? document.exitFullscreen() : $("stage").requestFullscreen?.().catch(() => hint("Este navegador não abriu a tela cheia.")),
  test: async () => { if (c.real) stopCamera(); else { try { c.real = await navigator.mediaDevices.getUserMedia({ video: { width: 640 } }); hint("Câmera ligada só neste computador. Nada é gravado nem enviado."); } catch { hint("A câmera não abriu. Você pode entrar mesmo assim, só com áudio."); } } drawStage(); },
  confirm: (id) => { VISITS[id].state = "Confirmada"; drawVisits(); hint(`Presença confirmada em ${VISITS[id].what}.`); },
  inperson: (id) => { const x = VISITS[id]; if (!+id && c.step === "call") finish("over"); x.video = false; x.state = "Presencial pedida"; drawVisits(); drawStage(); hint(`Pedido enviado (simulado). A recepção marca a consulta presencial de ${x.what}.`); },
  month: (n) => { c.month = new Date(c.month.getFullYear(), c.month.getMonth() + +n, 1); drawSide(); }, day: (d) => { c.day = c.day === +d ? null : +d; drawVisits(); drawSide(); },
  person: () => { c.person = !c.person; drawSide(); }, sign: () => { c.signed = true; if (c.person) { VISITS[1].video = false; VISITS[1].state = "Presencial pedida"; } drawVisits(); drawSide(); hint("Registro assinado no prontuário, como telemedicina. O resumo foi liberado ao paciente (simulado)."); },
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("#screen [data-do], #views [data-do]"); if (!b) return;
  const [action, value] = b.dataset.do.split(":"); await DO[action](value);
  if (!b.isConnected) (document.querySelector(`#screen [data-do="${b.dataset.do}"], #views [data-do="${b.dataset.do}"]`) ?? document.querySelector("#stage button:not(:disabled)"))?.focus({ preventScroll: true });
});
addEventListener("pagehide", stopCamera);
shell.onUser((u) => { finish("lobby"); if (["doctor", "patient"].includes(u.role)) c.view = u.role; c.said = ""; render(); });
render();
