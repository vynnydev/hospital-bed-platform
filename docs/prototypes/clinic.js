/* The clinic prototype. Every name, amount and exam here is invented, and nothing leaves this page. */
const ICONS = {
  images: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 7v10M8.5 9.5c2 1 5 1 7 0M8.5 13c2 1 5 1 7 0"/>', lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>',
  office: '<path d="M6 3v5a4 4 0 0 0 8 0V3M10 12v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>', ai: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M6.6 7.3l3.8 3.4M6.6 16.7l3.8-3.4M14 12h3"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5z"/>', patient: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8"/>', pharmacy: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-40 12 12)"/><path d="M9.5 9l5 6"/>',
  finance: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', check: '<path d="M5 13l4 4L19 7"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.1"/>',
};
const ico = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const PROFILES = { doctor: "Médico", desk: "Recepção", pharmacist: "Farmácia", manager: "Administrador", patient: "Paciente" };
/* access: what each profile does in the room. Who is not in the list does not open it. */
const MODULES = {
  images: { name: "Imagem", kind: "Saúde", text: "Exames de imagem com as regiões que merecem atenção já marcadas.", does: ["Abrir a imagem e ligar as marcações", "Escrever o laudo", "Assinar e liberar ao paciente"], decides: "O médico escreve e assina o laudo. A IA só aponta onde olhar.", access: { doctor: "Assina" } },
  lab: { name: "Laboratório", kind: "Saúde", text: "Resultados lado a lado com a faixa de referência de cada marcador.", does: ["Ver o que saiu da faixa", "Conferir o que foi lido do PDF", "Liberar o resultado"], decides: "O resultado só chega ao paciente depois que o médico libera.", access: { doctor: "Assina" } },
  office: { name: "Consultório", kind: "Saúde", text: "Atendimento, pedido de exames e receita em uma tela só.", does: ["Ver alergias e remédios em uso", "Pedir exames", "Escrever e assinar a receita"], decides: "O médico escolhe o medicamento e a dose. O sistema confere a alergia registrada.", access: { doctor: "Assina" } },
  ai: { name: "Central de IA", kind: "IA", text: "Os modelos do sistema, o que cada um faz e quem confere.", does: ["Ver o risco de cada modelo", "Comparar com a regra simples", "Desligar um modelo"], decides: "Um modelo só entra se errar menos que a regra simples, no mesmo teste.", access: { manager: "Configura", doctor: "Vê" } },
  chat: { name: "WhatsApp", kind: "Gestão", text: "A conversa com o paciente, configurada em cada hospital ou clínica.", does: ["Escolher as mensagens automáticas", "Definir quem atende", "Passar a conversa para uma pessoa"], decides: "O robô cuida só de agenda e avisos. Pergunta de saúde vai para uma pessoa.", access: { manager: "Configura", desk: "Atende" } },
  patient: { name: "Paciente", kind: "Usuário", text: "O espaço do paciente: consultas, exames, receitas e privacidade.", does: ["Confirmar a consulta", "Ver exames e receitas liberados", "Autorizar ou recusar a IA"], decides: "O paciente decide sobre os próprios dados e sobre o uso de IA.", access: { patient: "Usa" } },
  pharmacy: { name: "Farmácia", kind: "Saúde", text: "Estoque, receitas assinadas e leitura da embalagem por foto.", does: ["Ler o nome e o lote pela foto", "Separar receitas assinadas", "Ver o que está acabando"], decides: "A foto preenche os campos. Uma pessoa confere antes de entrar no estoque.", access: { pharmacist: "Usa" } },
  finance: { name: "Financeiro", kind: "Gestão", text: "O que entrou, o que falta receber e as contas da unidade.", does: ["Acompanhar o mês", "Registrar um pagamento", "Ver o que está atrasado"], decides: "O administrador registra. O financeiro não abre exame nem receita.", access: { manager: "Usa" } },
  settings: { name: "Ajustes", kind: "Gestão", text: "Módulos ligados em cada unidade e o que cada perfil pode fazer.", does: ["Ligar e desligar módulos", "Ver as permissões", "Usar em hospital ou clínica"], decides: "O administrador liga módulos, mas não ganha acesso a dado de saúde.", access: { manager: "Configura" } },
};
let clinic = currentUnit("clinic");
const names = () => ({ clinic: clinic.name, hospital: unitById("modelo").name });
/* The amounts of the month change with the clinic. */
const FINANCE = { "clinica-modelo": [[21400, 23900, 22700, 26300, 27800, 24100], 15200], "clinica-jardim": [[14200, 13800, 15900, 16400, 15100, 13900], 9800], "clinica-porto": [[9700, 10400, 11800, 11200, 12900, 10600], 7100] };
const MEDICINES = ["Medicamento Exemplo A", "Medicamento Exemplo B", "Medicamento Exemplo C"], ALLERGY = MEDICINES[1];
const MODELS = [
  ["marks", "Marcar regiões na imagem", "Laudo de médicos, no mesmo conjunto", "alto", "Médico"], ["pdf", "Ler resultados em PDF", "Digitação conferida por duas pessoas", "médio", "Médico"], ["box", "Ler a embalagem por foto", "Código de barras", "médio", "Farmácia"],
  ["absence", "Prever falta na consulta", "Média de faltas do horário", "baixo", "Recepção"], ["aida", "AIDA, perguntas de agenda", "Menu de opções fixas", "baixo", "Recepção"],
];
const RESULTS = [["Marcador A", 92, 70, 99, "mg/dL"], ["Marcador B", 6.1, 3.5, 5.2, "mmol/L"], ["Marcador C", 14.1, 12, 16, "g/dL"], ["Marcador D", 210, 150, 400, "mil/mm³"]];
const defaults = (team) => ({ confirm: true, remind: true, ready: true, route: false, from: "08:00", to: "18:00", team });
const PROFILE_OF = () => shell.user.role in PROFILES ? shell.user.role : "desk";
const fresh = () => ({
  profile: PROFILE_OF(), unit: "clinic", room: null, chosen: clinic.modules[0], said: "", on: Object.fromEntries(Object.keys(MODULES).map((id) => [id, clinic.modules.includes(id)])), models: { marks: true, pdf: true, box: true, absence: false, aida: true },
  marks: true, spot: 0, report: "", reportSigned: false, labReleased: false, rx: [], reason: "", asked: [], rxSigned: false, handed: false,
  chat: { clinic: defaults([["Lia Moraes", "Recepção"], ["Davi Rocha", "Recepção"]]), hospital: defaults([["Nara Lopes", "Internação"], ["Igor Pires", "Central de vagas"]]) },
  confirmed: false, consent: true, boxRead: false, stock: { [MEDICINES[0]]: [42, 20], [MEDICINES[1]]: [8, 15], [MEDICINES[2]]: [31, 10] }, delivered: false,
  bills: [["Consulta de Bruno Sales", 280, "Vence hoje", false], ["Exame de imagem de Teresa Nunes", 460, "Venceu há 6 dias", false], ["Consulta de Caio Bastos", 280, "Vence em 9 dias", false]], months: ["jul", "ago", "set", "out", "nov", "dez"].map((m, i) => [m, (FINANCE[clinic.id] ?? [[0, 0, 0, 0, 0, 0]])[0][i]]), costs: FINANCE[clinic.id]?.[1] ?? 0,
});
/* Each clinic keeps its own state while the page is open. */
const opened = {}; let s = opened[clinic.id] = fresh();
/* The profile is the one of the user in the corner. */
const signIn = (profile) => { s.profile = profile; if (PROFILE_OF() !== profile) shell.useUser(shell.USERS.find((u) => u.role === profile && u.pages.includes("clinic")).id); };
const $ = (id) => document.getElementById(id), safe = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const opens = (id) => id in MODULES && s.profile in MODULES[id].access;
const badge = (icon, text, colour) => `<span class="state3" ${colour ? `style="--c:var(--${colour})"` : ""}>${ico(icon)}${text}</span>`;
const button = (action, text, { off = false, second = false } = {}) => `<button type="button" class="go ${second ? "second" : ""}" data-do="${action}" ${off ? "disabled" : ""}>${text}</button>`;
const flip = (action, text, small, value, off = false) => `<button type="button" class="flip" role="switch" aria-checked="${value}" data-do="${action}" ${off ? "disabled" : ""}><span>${text}<small>${small}</small></span><i></i></button>`;
const box = (title, body, wide = false) => `<section class="box ${wide ? "wide" : ""}"><h3>${title}</h3>${body}</section>`;
const lines = (items) => `<ul class="lines">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

/* An invented image: soft shapes that look like a chest scan, drawn here. It is not an exam. */
const SPOTS = [["Região 1", 176, 150, 34], ["Região 2", 326, 214, 28]];
function scan(marks) {
  const ribs = Array.from({ length: 7 }, (_, i) => [-1, 1].map((d) => `<path d="M${250 + d * 12} ${74 + i * 32}q${d * 70} ${-26 + i * 2} ${d * 128} ${34 + i * 3}" fill="none" stroke="#dbeafe" stroke-opacity=".2" stroke-width="9"/>`).join("")).join("");
  return `<svg viewBox="0 0 500 340" role="img" aria-label="Desenho inventado de um exame de imagem${marks ? ", com duas regiões marcadas" : ""}"><defs><radialGradient id="s-glow"><stop stop-color="#8fa6bd"/><stop offset="1" stop-color="#1a2836"/></radialGradient><filter id="s-blur"><feGaussianBlur stdDeviation="7"/></filter></defs>
    <rect width="500" height="340" fill="#0a121c"/><g filter="url(#s-blur)"><path d="M110 340c-24-150 6-270 90-296h100c84 26 114 146 90 296z" fill="url(#s-glow)" opacity=".75"/><path d="M226 66c-58 4-92 90-90 206 40 18 76 8 92-14z" fill="#0b1622"/><path d="M274 66c58 4 92 90 90 206-40 18-66 4-74-22-20-20-22-60-16-184z" fill="#0b1622"/><path d="M240 40h20v270h-20z" fill="#c4d3e2" opacity=".55"/><path d="M246 180c50-6 72 34 62 82h-66z" fill="#a9bccf" opacity=".6"/><circle cx="176" cy="150" r="15" fill="#b8c9da" opacity=".5"/><circle cx="326" cy="214" r="11" fill="#b8c9da" opacity=".5"/></g>${ribs}
    ${marks ? SPOTS.map(([, x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${i === s.spot ? "#22d3ee22" : "none"}" stroke="#22d3ee" stroke-width="${i === s.spot ? 3 : 1.6}" stroke-dasharray="${i === s.spot ? "0" : "5 5"}"/><text x="${x + r + 7}" y="${y + 5}" fill="#e6fbff" font-size="16">${i + 1}</text>`).join("") : ""}</svg>`;
}
const screens = {
  images() {
    const allowed = s.consent && s.models.marks, marks = allowed && s.marks;
    return box("Imagem de Bruno Sales", `<div class="scan">${scan(marks)}</div>${marks ? `<div class="spots">${SPOTS.map(([name], i) => `<button type="button" class="choice" data-do="spot:${i}" aria-pressed="${i === s.spot}">${name}</button>`).join("")}</div>` : ""}
      <p class="soft" style="margin-top:12px">Imagem inventada, desenhada para o protótipo. As marcações são simuladas.</p>`, true)
      + box("Apoio da IA", flip("toggle:marks", "Mostrar marcações", !s.consent ? "O paciente não autorizou o uso de IA" : !s.models.marks ? "Desligado na Central de IA" : "Aponta onde olhar, sem dar nome a doença", marks, !allowed) + `<p class="soft" style="margin-top:10px">O uso de IA fica registrado no laudo e o paciente é avisado.</p>`)
      + box("Laudo", s.reportSigned ? `<p>${safe(s.report)}</p><p>${badge("check", "Assinado e liberado", "available")}</p>` : `<label class="field"><span>Conclusão do médico</span><textarea data-field="report" placeholder="Escreva o que você viu">${safe(s.report)}</textarea></label>${button("report", "Assinar laudo", { off: !s.report.trim() })}`);
  },
  lab() {
    const out = RESULTS.filter(([, v, a, b]) => v < a || v > b).length;
    return box("Resultados de Bruno Sales", lines(RESULTS.map(([name, v, a, b, unit]) => `<span><b>${name}</b><small>Referência de ${a.toLocaleString("pt-BR")} a ${b.toLocaleString("pt-BR")} ${unit}</small></span><span class="row3">${v.toLocaleString("pt-BR")} ${unit} ${v > b ? badge("warn", "Acima da faixa", "awaiting_cleaning") : v < a ? badge("warn", "Abaixo da faixa", "awaiting_cleaning") : badge("check", "Na faixa", "available")}</span>`)) + `<p class="soft" style="margin-top:12px">Marcadores e faixas inventados. A comparação é uma conta simples, sem IA.</p>`, true)
      + box("Liberação", s.labReleased ? `<p>O paciente já pode ver este resultado.</p>${badge("check", "Liberado", "available")}` : `<p>${out} de ${RESULTS.length} marcadores fora da faixa. O paciente ainda não vê nada.</p>${button("lab", "Liberar resultado")}`)
      + box("Origem", `<p>${s.models.pdf ? "Lido do PDF do laboratório pela IA. Confira com o original antes de liberar." : "Leitura por IA desligada. Valores digitados pela equipe."}</p>`);
  },
  office() {
    const risky = s.rx.some((r) => r.name === ALLERGY), stop = !s.rx.length || (risky && !s.reason.trim());
    return box("Paciente", `<p><b>Bruno Sales</b>, 47 anos</p>${lines([`<span><b>Alergia registrada</b><small>${ALLERGY}</small></span>${badge("warn", "Atenção", "awaiting_cleaning")}`, `<span><b>Em uso</b><small>${MEDICINES[2]}, uma vez ao dia</small></span>`])}`)
      + box("Pedir exames", ["Exame de imagem", "Exame de sangue"].map((e, i) => flip(`ask:${i}`, e, s.asked.includes(i) ? "Pedido feito" : "Sem pedido", s.asked.includes(i))).join(""))
      + box("Receita", s.rxSigned ? lines(s.rx.map((r) => `<span><b>${r.name}</b><small>${safe(r.how)}</small></span>`)) + `<p style="margin-top:12px">${badge("check", "Assinada e enviada para a farmácia", "available")}</p>`
        : `<form class="row3" data-form="rx"><label class="field"><span>Medicamento</span><select name="name">${MEDICINES.map((m) => `<option>${m}</option>`).join("")}</select></label><label class="field"><span>Como usar</span><input name="how" required placeholder="Escrito pelo médico"></label><button class="go second">Adicionar</button></form>
          ${s.rx.length ? `<div style="margin-top:12px">${lines(s.rx.map((r, i) => `<span><b>${r.name}</b><small>${safe(r.how)}</small></span>${button(`drop:${i}`, "Remover", { second: true })}`))}</div>` : `<p class="soft" style="margin-top:12px">A receita está vazia. Escolha o medicamento e escreva como usar.</p>`}
          ${risky ? `<div class="alert" role="alert" style="margin:12px 0"><p>${ALLERGY} está nas alergias deste paciente. Remova da receita ou escreva o motivo para manter.</p><label class="field" style="margin:0"><span>Motivo</span><input data-field="reason" value="${safe(s.reason)}"></label></div>` : ""}
          <p style="margin-top:12px">${button("sign", "Assinar receita", { off: stop })}</p>`, true)
      + `<p class="soft" style="grid-column:1/-1;margin:0">Medicamentos inventados. O sistema não sugere remédio nem dose. Assinatura simulada: no produto, ela é digital, com certificado do médico.</p>`;
  },
  ai() {
    const edit = s.profile === "manager";
    return box("Modelos", MODELS.map(([id, name, rule, risk, who]) => flip(`model:${id}`, name, `Compara com: ${rule.toLowerCase()}. Quem confere: ${who.toLowerCase()}. Risco ${risk} (proposta).`, s.models[id], !edit)).join("") + (edit ? "" : `<p class="soft" style="margin-top:10px">O médico vê os modelos. Quem liga e desliga é o administrador.</p>`), true)
      + box("Resultado dos testes", `<p>Nenhum modelo foi treinado ou medido: os ligados aqui são só demonstração. Os acertos aparecem aqui quando houver teste, ao lado da regra simples.</p>${badge("clock", "Sem medida")}`)
      + box("Indicar tratamento", `<p>A IA não sugere remédio, dose nem diagnóstico. Quem indica é o médico, no consultório.</p>${badge("lock", "Fora do sistema")}`);
  },
  chat() {
    const c = s.chat[s.unit], edit = s.profile === "manager", say = (t, mine) => `<p class="bubble ${mine ? "mine" : ""}">${t}</p>`;
    return box("Exemplo de conversa", `<div class="phone"><div class="head">${ico("chat")}<span><b>${names()[s.unit]}</b><small>${s.handed ? `${safe(c.team[0]?.[0] ?? "Equipe")} está atendendo` : `Robô, atendentes das ${c.from} às ${c.to}`}</small></span></div>
        ${c.remind ? say("Olá, Bruno. Sua consulta é amanhã, às 14h.") : ""}${c.confirm ? say("Responda 1 para confirmar ou 2 para remarcar.") + say("1", true) + say("Consulta confirmada.") : ""}${c.route ? say("Entrada pela recepção principal, no térreo.") : ""}${c.ready ? say("Você tem um exame liberado. Entre na área do paciente para ver.") : ""}
        ${say("O que significa o meu exame?", true)}${say("Isso é com a equipe de saúde. Vou chamar uma pessoa. Este canal não atende urgência: em emergência, ligue 192.")}${s.handed ? say(`Oi, aqui é ${safe(c.team[0]?.[0] ?? "a equipe")}. Vou falar com o seu médico.`) : ""}</div>
        <p style="margin-top:14px;text-align:center">${s.handed ? badge("check", "Com uma pessoa", "available") : button("hand", "Assumir a conversa", { off: !c.team.length })}</p>`)
      + `<div style="display:grid;gap:16px;align-content:start">` + box("Unidade", `<div class="row3">${Object.entries(names()).map(([id, name]) => `<button type="button" class="choice" data-do="unit:${id}" aria-pressed="${s.unit === id}">${name}</button>`).join("")}</div><p class="soft" style="margin-top:10px">Cada unidade tem as próprias mensagens e pessoas.</p>`)
      + box("Mensagens automáticas", [["remind", "Lembrete", "Um dia antes da consulta"], ["confirm", "Confirmar ou remarcar", "O paciente responde com um número"], ["ready", "Exame liberado", "Só avisa, sem mostrar o resultado"], ["route", "Como chegar", "Entrada e andar"]].map(([k, a, b]) => flip(`chat:${k}`, a, b, c[k], !edit)).join("")) + `</div>`
      + box("Quem atende", lines(c.team.map(([name, role], i) => `<span><b>${safe(name)}</b><small>${safe(role)}</small></span>${edit ? button(`remove:${i}`, `Remover<span hidden> ${safe(name)}</span>`, { second: true }) : ""}`)) + (c.team.length ? "" : `<p class="alert">Sem ninguém para atender, a conversa fica parada. Adicione uma pessoa.</p>`)
        + (edit ? `<form class="row3" data-form="team" style="margin-top:14px"><label class="field"><span>Nome</span><input name="name" required></label><label class="field"><span>Setor</span><input name="role" required></label><button class="go second">Adicionar</button></form><div class="row3" style="margin-top:14px"><label class="field"><span>Atende das</span><input type="time" data-field="from" value="${c.from}"></label><label class="field"><span>até</span><input type="time" data-field="to" value="${c.to}"></label></div>` : `<p class="soft" style="margin-top:12px">A recepção atende. Quem muda as mensagens é o administrador.</p>`), true);
  },
  patient() {
    return box("Próxima consulta", `<p>Amanhã, às 14h, na ${names().clinic}</p>${s.confirmed ? badge("check", "Confirmada", "available") : button("confirm", "Confirmar presença")}`)
      + box("Privacidade", flip("toggle:consent", "Autorizar apoio de IA", s.consent ? "A IA pode marcar regiões nos seus exames" : "Seus exames são vistos só por pessoas", s.consent) + `<p class="soft" style="margin-top:10px">Recusar não muda o seu atendimento.</p>`)
      + box("Exames", lines([["Exame de imagem", s.reportSigned, safe(s.report)], ["Exame de sangue", s.labReleased, "Resultado conferido pelo médico"]].map(([name, done, text]) => `<span><b>${name}</b><small>${done ? text : "Aparece aqui quando o médico liberar"}</small></span>${done ? badge("check", "Liberado", "available") : badge("clock", "Com o médico", "awaiting_cleaning")}`)))
      + box("Receitas", s.rxSigned ? lines(s.rx.map((r) => `<span><b>${r.name}</b><small>${safe(r.how)}</small></span>${badge(s.delivered ? "check" : "clock", s.delivered ? "Pronta para retirar" : "Na farmácia", s.delivered ? "available" : "awaiting_cleaning")}`)) : `<p class="soft">Nenhuma receita ainda. Ela aparece aqui depois que o médico assinar.</p>`);
  },
  pharmacy() {
    return box("Ler embalagem por foto", `<div class="scan"><svg viewBox="0 0 420 210" role="img" aria-label="Desenho inventado de uma caixa de medicamento"><rect width="420" height="210" fill="#101a26"/><path d="M90 60l220-14 24 18v96l-220 16-24-20z" fill="#dbe6f0"/><path d="M90 60l220-14 24 18-220 14z" fill="#fff"/><path d="M90 60l24 18v98l-24-20z" fill="#a9bccf"/><path d="M114 128l220-15v16l-220 15z" fill="#22b8d3"/><g transform="rotate(-3.7 130 110)" fill="#12202f"><text x="130" y="106" font-size="17">Medicamento Exemplo A</text><text x="130" y="168" font-size="13">Lote SIM-01</text>${s.models.box ? '<path d="M123 87h190v27H123zM123 153h88v21h-88z" fill="none" stroke="#0e7f95" stroke-width="2" stroke-dasharray="6 5"/>' : ""}</g></svg></div>
        ${s.models.box ? `<div style="margin-top:8px">${lines([`<span><small>Nome lido</small><b>${MEDICINES[0]}</b></span>`, "<span><small>Lote lido</small><b>SIM-01</b></span>"])}</div><p style="margin-top:10px">${s.boxRead ? badge("check", "Conferido e no estoque", "available") : button("read", "Conferi, dar entrada")}</p>` : `<p style="margin-top:12px">A leitura por foto está desligada na Central de IA. Digite os dados da caixa.</p>`}<p class="soft">Foto e leitura simuladas.</p>`)
      + `<div style="display:grid;gap:16px;align-content:start">` + box("Estoque", lines(Object.entries(s.stock).map(([name, [n, min]]) => `<span><b>${name}</b><small>Mínimo de ${min}</small></span><span class="row3">${n} ${n < min ? badge("warn", "Repor", "awaiting_cleaning") : badge("check", "Suficiente", "available")}</span>`)))
      + box("Receitas assinadas", s.rxSigned ? `<p>Bruno Sales, ${s.rx.length} ${s.rx.length === 1 ? "item" : "itens"}</p>${s.delivered ? badge("check", "Separada", "available") : button("deliver", "Separar receita")}` : `<p class="soft">Nenhuma receita para separar. Só chegam aqui as assinadas pelo médico.</p>`) + `</div>`;
  },
  finance() {
    const month = s.months.at(-1)[1], due = s.bills.filter((b) => !b[3]).reduce((t, b) => t + b[1], 0), top = Math.max(1, ...s.months.map((m) => m[1]));
    return box("Dezembro", `<div class="money"><div><span>Recebido</span><b>${money(month)}</b></div><div><span>A receber</span><b>${money(due)}</b></div><div><span>Contas pagas</span><b>${money(s.costs)}</b></div></div><p class="soft" style="margin-top:12px">Valores simulados. O total a receber soma a lista abaixo.</p>`, true)
      + box("A receber", lines(s.bills.map(([name, value, when, paid], i) => `<span><b>${name}</b><small>${money(value)}. ${paid ? "Pago hoje" : when}</small></span>${paid ? badge("check", "Pago", "available") : button(`pay:${i}`, "Registrar", { second: true })}`)))
      + box("Recebido por mês", `<div class="months">${s.months.map(([m, v]) => `<div><small>${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</small><i style="height:${(v / top * 72).toFixed(1)}%"></i><small>${m}</small></div>`).join("")}</div><p class="soft" style="margin-top:8px">Em milhares de reais, simulado</p>`);
  },
  settings() {
    return box("Módulos ligados", Object.entries(MODULES).filter(([id]) => id !== "settings").map(([id, m]) => flip(`module:${id}`, m.name, m.kind, s.on[id])).join(""))
      + box("Hospital e clínica", `<p>Os mesmos módulos servem aos dois. O hospital acrescenta leitos e internação.</p>${lines([`<span><b>${names().clinic}</b><small>Este andar</small></span>`, `<span><b>${names().hospital}</b><small>Leitos em três andares</small></span><a href="bed-map.html">Abrir o mapa</a>`])}`)
      + box("O que cada perfil faz", `<div class="scroll" tabindex="0" role="region" aria-label="Tabela de permissões"><table><thead><tr><th>Sala</th>${Object.values(PROFILES).map((p) => `<th>${p}</th>`).join("")}</tr></thead><tbody>${Object.values(MODULES).map((m) => `<tr><th>${m.name}</th>${Object.keys(PROFILES).map((p) => `<td class="${m.access[p] ? "" : "none"}">${m.access[p] ?? "Não abre"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`, true);
  },
};
const enterAs = (id) => opens(id) ? s.profile : Object.keys(MODULES[id].access)[0];

function renderProfiles() {
  $("unit").textContent = `${clinic.name}, uma unidade fictícia`;
  $("clinics").innerHTML = `<legend>Clínica</legend>${UNITS.filter((u) => u.type === "clinic").map((u) => `<button type="button" class="choice" data-do="clinic:${u.id}" aria-pressed="${u === clinic}">${u.name}</button>`).join("")}`;
  $("profiles").innerHTML = `<legend>Ver como</legend>${Object.entries(PROFILES).map(([id, name]) => `<button type="button" class="choice" data-do="profile:${id}" aria-pressed="${s.profile === id}">${name}</button>`).join("")}`;
}
function renderClinic() {
  const { svg, box: size, places } = drawClinic(s.chosen), m = MODULES[s.chosen], as = enterAs(s.chosen);
  const pos = ([x, y]) => `left:${((x - size[0]) / size[2] * 100).toFixed(2)}%;top:${((y - size[1]) / size[3] * 100).toFixed(2)}%`;
  const pick = (id, cls, extra = "") => `<button type="button" class="${cls}" ${extra} data-do="choose:${id}" aria-pressed="${s.chosen === id}" aria-label="${MODULES[id].name}${s.on[id] ? "" : ", desligado"}" title="${MODULES[id].name}">${ico(s.on[id] ? id : "lock")}<span>${MODULES[id].name}</span></button>`;
  $("view").innerHTML = `<div class="map"><div><p class="soft" style="margin:0 0 14px">Cada sala é uma parte do sistema. Escolha uma para ver o que ela faz e entrar.</p><div class="ward"><div class="stage3"><svg viewBox="${size.join(" ")}" aria-hidden="true">${svg}</svg>${places.map((p) => pick(p.id, "tag3", `style="${pos(p.at)}"`)).join("")}</div></div>
    <div class="rooms">${Object.keys(MODULES).map((id) => pick(id, "")).join("")}</div></div>
    <aside aria-live="polite"><h2>${m.name}</h2><p>${m.text}</p><ul class="plainlist">${m.does.map((d) => `<li>${d}</li>`).join("")}</ul><dl><dt>Quem decide</dt><dd>${m.decides}</dd></dl>
    ${s.on[s.chosen] ? `<button type="button" class="look" data-do="enter:${s.chosen}">${as === s.profile ? "Entrar na sala" : `Entrar como ${PROFILES[as]}`}</button>` : `<p class="alert">Módulo desligado nesta unidade. Ligue em Ajustes.</p>`}</aside></div>`;
  $("view").querySelectorAll(".unit3, .enter").forEach((g) => { g.classList.toggle("off", !s.on[g.dataset.room]); g.onclick = () => act(`choose:${g.dataset.room}`); });
}
function renderRoom() {
  const id = s.room, m = MODULES[id], { svg, box: size } = drawModule(id);
  const body = opens(id) ? screens[id]() : `<div class="box wide locked">${ico("lock")}<h3 style="margin-top:10px">${PROFILES[s.profile]} não abre esta sala</h3><p>${m.decides}</p><div class="row3">${Object.keys(m.access).map((p) => button(`profile:${p}`, `Ver como ${PROFILES[p]}`, { second: true })).join("")}</div></div>`;
  $("view").innerHTML = `<div class="inside3"><div class="ward"><div class="tour"><button type="button" data-do="leave">Voltar à clínica</button><div><button type="button" data-do="step:-1">Anterior</button><button type="button" data-do="step:1">Próxima</button></div></div>
    <div class="stage3"><svg viewBox="${size.join(" ")}" aria-hidden="true">${svg}</svg></div><div class="about"><h2>${m.name}</h2><p>${m.text}</p></div></div><div class="work"><p class="said" role="status">${s.said}</p>${body}</div></div>`;
}
function render(focus) {
  renderProfiles(); s.room ? renderRoom() : renderClinic();
  if (focus) (document.querySelector(`[data-do="${focus}"]:not(:disabled)`) ?? document.querySelector("#view button:not(:disabled)"))?.focus({ preventScroll: true });
}
const go = (id) => { s.room = id; s.said = ""; history.replaceState(null, "", id ? `?unidade=${clinic.id}#${id}` : `?unidade=${clinic.id}`); };
const ACTIONS = {
  profile: (id) => { signIn(id); s.said = ""; }, clinic: (id) => { const room = s.room; clinic = unitById(id); stored.set("last-clinic", id); s = opened[id] ??= fresh(); s.profile = PROFILE_OF(); s.said = ""; if (!s.on[s.chosen]) s.chosen = clinic.modules[0]; go(room && s.on[room] ? room : null); }, choose: (id) => { s.chosen = id; }, enter: (id) => { signIn(enterAs(id)); go(id); scrollTo(0, 0); }, leave: () => { s.chosen = s.room; go(null); },
  step: (n) => { const all = Object.keys(MODULES).filter((id) => s.on[id]), now = all.indexOf(s.room); go(all[(now + +n + all.length) % all.length]); },
  toggle: (key) => { s[key] = !s[key]; }, spot: (i) => { s.spot = +i; }, model: (id) => { s.models[id] = !s.models[id]; }, module: (id) => { s.on[id] = !s.on[id]; clinic.modules = Object.keys(MODULES).filter((m) => s.on[m]); saveNetwork(); s.said = `${MODULES[id].name} ${s.on[id] ? "ligado" : "desligado"}.`; },
  report: () => { s.reportSigned = true; s.said = "Laudo assinado. O paciente já pode ver."; }, lab: () => { s.labReleased = true; s.said = "Resultado liberado. O paciente já pode ver."; },
  ask: (i) => { s.asked = s.asked.includes(+i) ? s.asked.filter((x) => x !== +i) : [...s.asked, +i]; }, drop: (i) => { s.rx.splice(+i, 1); s.reason = ""; }, sign: () => { s.rxSigned = true; s.said = "Receita assinada. Ela já está na farmácia e na área do paciente."; },
  remove: (i) => { s.chat[s.unit].team.splice(+i, 1); }, unit: (id) => { s.unit = id; s.handed = false; }, chat: (key) => { s.chat[s.unit][key] = !s.chat[s.unit][key]; }, hand: () => { s.handed = true; s.said = "A conversa agora está com uma pessoa. O robô parou de responder."; },
  confirm: () => { s.confirmed = true; s.said = "Presença confirmada."; }, read: () => { s.boxRead = true; s.stock[MEDICINES[0]][0]++; s.said = "Uma caixa entrou no estoque."; }, deliver: () => { s.delivered = true; s.rx.forEach((r) => s.stock[r.name][0]--); s.said = "Receita separada. O paciente foi avisado."; },
  pay: (i) => { const b = s.bills[+i]; b[3] = true; s.months.at(-1)[1] += b[1]; s.said = `${b[0]}: pagamento registrado.`; },
};
function act(name) {
  const [action, value] = name.split(":");
  ACTIONS[action](value);
  render(action === "leave" ? `choose:${s.chosen}` : action === "enter" ? "leave" : name);
}
document.addEventListener("click", (e) => { const b = e.target.closest("header [data-do], main [data-do]"); if (b && !b.disabled) act(b.dataset.do); });
document.addEventListener("submit", (e) => {
  const kind = e.target.dataset.form; if (!kind) return; e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target)), first = kind === "rx" ? "how" : "name";
  if (Object.values(data).some((v) => !v.trim())) return;
  if (kind === "rx") s.rx.push(data); else s.chat[s.unit].team.push([data.name.trim(), data.role.trim()]);
  render(); document.querySelector(`[data-form=${kind}] [name=${first}]`).focus();
});
/* Typing keeps the page as it is; only the button that depends on the text changes. */
document.addEventListener("input", (e) => {
  const key = e.target.dataset.field; if (!key) return;
  if (key === "from" || key === "to") s.chat[s.unit][key] = e.target.value; else s[key] = e.target.value;
  const next = document.querySelector(key === "report" ? '[data-do="report"]' : key === "reason" ? '[data-do="sign"]' : "#none"); if (next) next.disabled = !e.target.value.trim();
});
document.addEventListener("change", (e) => { if (["from", "to"].includes(e.target.dataset.field)) document.querySelector(".phone small").textContent = `Robô, atendentes das ${s.chat[s.unit].from} às ${s.chat[s.unit].to}`; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && s.room && !e.target.closest(".menu, dialog, .me")) act("leave"); });
const openAddress = () => { const id = location.hash.slice(1); if (id in MODULES && s.on[id]) s.room = s.chosen = id; render(); };
shell.onUser(() => { if (s.profile !== PROFILE_OF()) { s.profile = PROFILE_OF(); s.said = ""; render(); } });
addEventListener("hashchange", openAddress); openAddress();
