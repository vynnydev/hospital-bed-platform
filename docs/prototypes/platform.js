/* The page of who builds the software: cost of the cloud, deliveries and support. Every number, version and incident here is invented. */
const ICONS = { check: '<path d="M5 13l4 4L19 7"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.1"/>' };
// Stopping is not destroying: these keep charging until the demo is destroyed.
const STILL_CHARGED = ["Balanceador", "Outros"];
const TODAY = 14, DAYS = 30, LIMIT = 20;
const SPEND = { demo: ["Demonstração", [["Banco", 2.9], ["Gateway e serviços", 2.6], ["Balanceador", 1.5], ["Outros", 0.4]]], lab: ["Laboratórios", [["Modelos de IA", 1.2], ["Dados e consultas", 0.3], ["Outros", 0.6]]] };
const PLANNED = [["Demonstração de leitos, 6 horas", 1.8, 1.7], ["Laboratório de eventos", 0.5, 0.4], ["Teste de IA, 60 casos", 1, 1.2]];
const SERVICES = [["gateway", "1.4.0"], ["bed-service", "1.4.0"], ["Avisos", "1.4.0"], ["Banco", "PostgreSQL 18"]];
const WORK = [["Internar um paciente", "Em revisão", "clock", "awaiting_cleaning"], ["Imagens dos serviços", "Verificações passaram", "check", "available"], ["Atualizar o mapa ao vivo", "Um teste falhou", "warn", "blocked"]];
const state = {
  env: "demo", running: true, agent: true, said: "", log: [],
  cases: [
    { id: "queue", title: "A fila dos avisos parou", where: "Avisos", cause: "A versão 1.4.0 não reconhece um campo novo da mensagem.", proof: ["42 mensagens esperam há 12 minutos", "O erro começou junto com a versão 1.4.0", "A versão 1.3.2 lia a mesma mensagem"], fix: "Voltar os avisos para a versão 1.3.2", risk: "Nenhum leito é afetado. As mensagens esperam na fila e são entregues depois.", done: () => { SERVICES[2][1] = "1.3.2"; } },
    { id: "ai", title: "O gasto com IA subiu", where: "Laboratórios", cause: "Um teste repetiu as mesmas perguntas sem guardar a resposta.", proof: ["Três vezes a média da semana", "Todas as chamadas vêm do mesmo teste"], fix: "Abrir um PR que guarda as respostas repetidas", risk: "O PR passa pela revisão e pelos testes, como qualquer outro.", done: () => { WORK.push(["Guardar respostas repetidas", "Em revisão", "clock", "awaiting_cleaning"]); } },
  ],
};
const $ = (id) => document.getElementById(id), sum = (list, f) => list.reduce((t, x) => t + f(x), 0), dollars = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "USD" });
const ico = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`, badge = (icon, text, colour) => `<span class="state3" style="--c:var(--${colour})">${ico(icon)}${text}</span>`;
const button = (action, text, second = false) => `<button type="button" class="go ${second ? "second" : ""}" data-do="${action}">${text}</button>`;
const box = (title, body, wide = false, id = "") => `<section class="box ${wide ? "wide" : ""}" ${id ? `id="${id}"` : ""}><h2>${title}</h2>${body}</section>`;
const lines = (items) => `<ul class="lines">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const spent = (env) => sum(SPEND[env][1], (r) => r[1]), projected = (env) => spent(env) + sum(SPEND[env][1].filter(([name]) => env !== "demo" || state.running || STILL_CHARGED.includes(name)), (r) => r[1]) / TODAY * (DAYS - TODAY);

function cost() {
  const now = spent("demo") + spent("lab"), end = projected("demo") + projected("lab"), over = end > LIMIT, rows = SPEND[state.env][1], top = Math.max(...rows.map((r) => r[1]));
  return box("Gasto do mês", `<p class="said" role="status" style="margin-bottom:14px">${state.said}</p><div class="money"><div><span>Até o dia ${TODAY}</span><b>${dollars(now)}</b></div><div><span>Previsto para o mês</span><b>${dollars(end)}</b></div><div><span>Alerta em</span><b>${dollars(LIMIT)}</b></div></div>
      <p class="${over ? "alert" : ""}" style="margin-top:14px">${over ? "Neste ritmo, o mês passa do valor do alerta. Desligar a demonstração reduz o gasto." : "O mês termina abaixo do valor do alerta."}</p><p class="soft">Valores simulados. Não são preços da AWS.</p>`, true)
    + box("Onde foi gasto", `<div class="tabs3" role="group" aria-label="Ambiente" style="margin-bottom:16px">${Object.entries(SPEND).map(([id, [name]]) => `<button type="button" class="choice" data-do="env:${id}" aria-pressed="${state.env === id}">${name}</button>`).join("")}</div><div class="bars3">${rows.map(([name, v]) => `<div><span>${name}</span><i><u style="width:${(v / top * 100).toFixed(1)}%"></u></i><b>${dollars(v)}</b></div>`).join("")}</div>`)
    + box("Demonstração", state.running ? `<p>${badge("check", "Ligada", "available")}</p><p>Desliga sozinha às 18h. Banco, serviços e balanceador cobram enquanto existem.</p>${button("stop", "Desligar agora")}` : `<p>${badge("clock", "Desligada", "blocked")}</p><p>Balanceador e disco ainda cobram até a demonstração ser destruída. Ligar de novo pede uma estimativa aprovada.</p>`)
    + box("Estimado e real", `<div class="scroll" tabindex="0" role="region" aria-label="Estimado e real"><table class="sums"><thead><tr><th>O que foi criado</th><th>Estimado</th><th>Real</th><th>Diferença</th></tr></thead><tbody>${PLANNED.map(([name, a, b]) => `<tr><th>${name}</th><td>${dollars(a)}</td><td>${dollars(b)}</td><td>${badge(b > a ? "warn" : "check", `${b > a ? "+" : "−"}${Math.round(Math.abs(b - a) / a * 100)}%`, b > a ? "awaiting_cleaning" : "available")}</td></tr>`).join("")}</tbody></table></div>`, true);
}
function support() {
  const list = state.cases.map((c) => `<article class="case3"><h3>${c.title}</h3><p class="soft">${c.where}</p><p>${c.cause}</p><ul class="plainlist">${c.proof.map((p) => `<li>${p}</li>`).join("")}</ul><p><b>Proposta:</b> ${c.fix}.</p><p class="soft">${c.risk}</p>${c.answer ? badge(c.answer === "yes" ? "check" : "clock", c.answer === "yes" ? "Aprovada por você" : "Recusada por você", c.answer === "yes" ? "available" : "blocked") : `<div class="row3">${button(`yes:${c.id}`, "Aprovar")}${button(`no:${c.id}`, "Recusar", true)}</div>`}</article>`).join("");
  return box("Suporte", `<button type="button" class="flip" role="switch" aria-checked="${state.agent}" data-do="agent"><span>Investigação automática<small>Lê registros e medidas, explica e propõe. Não vê dado de paciente e não muda nada sozinha.</small></span><i></i></button>${state.agent ? `<div class="cases3">${list}</div>` : '<p style="margin-top:14px">Desligada. Os alarmes continuam chegando, com o roteiro de cada problema.</p>'}`, true, "support");
}
function render(focus) {
  $("view").innerHTML = cost() + support()
    + box("Serviços", lines(SERVICES.map(([name, version]) => { const bad = name === "Avisos" && version === "1.4.0"; return `<span><b>${name}</b><small>${version}</small></span>${badge(bad ? "warn" : "check", bad ? "Com atraso" : "Funcionando", bad ? "awaiting_cleaning" : "available")}`; })))
    + box("Entregas", lines(WORK.map(([name, text, icon, colour]) => `<b>${name}</b>${badge(icon, text, colour)}`)))
    + box("O que foi decidido", state.log.length ? lines(state.log.map((l) => `<span>${l}</span>`)) : '<p class="soft">Cada aprovação, recusa e desligamento aparece aqui, com quem decidiu.</p>', true);
  if (focus) (document.querySelector(`[data-do="${focus}"]`) ?? document.querySelector("#support button")).focus({ preventScroll: true });
}
const decide = (id, answer) => { const c = state.cases.find((x) => x.id === id); c.answer = answer; if (answer === "yes") c.done(); state.said = answer === "yes" ? `Aprovado: ${c.fix}.` : "Proposta recusada. Nada mudou."; state.log.unshift(`${answer === "yes" ? "Aprovado" : "Recusado"} por ${shell.user.name}: ${c.fix}`); };
const ACTIONS = {
  env: (id) => { state.env = id; }, yes: (id) => decide(id, "yes"), no: (id) => decide(id, "no"),
  stop: () => { state.running = false; state.said = "Demonstração desligada. A previsão do mês diminuiu."; state.log.unshift(`Demonstração desligada por ${shell.user.name}`); },
  agent: () => { state.agent = !state.agent; state.said = `Investigação automática ${state.agent ? "ligada" : "desligada"}.`; },
};
$("view").addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (!b) return; const [action, value] = b.dataset.do.split(":"); ACTIONS[action](value); render(b.dataset.do); });
render();
