/* The money room: the month, the bills of the stays, the costs of the hospital and the cost of the software. Every amount is invented. */
const DAY = { icu: 1900, ward: 620, watch: 380 };
const freshBills = () => [
  { id: "1041", payer: "Plano Exemplo Saúde", kind: "plan", state: "open", missing: "Falta a assinatura do médico no relatório de alta", items: [["Diárias de enfermaria", 4, DAY.ward], ["Exames", 3, 95], ["Materiais", 1, 410]] },
  { id: "1038", payer: "Plano Exemplo Vida", kind: "plan", state: "denied", denied: 1240, why: "Diárias de enfermaria sem justificativa de permanência", items: [["Diárias de UTI", 3, DAY.icu], ["Diárias de enfermaria", 2, DAY.ward], ["Materiais", 1, 780]] },
  { id: "1035", payer: "SUS", kind: "sus", state: "open", items: [["Procedimento autorizado, valor da tabela", 1, 1180]] },
  { id: "1029", payer: "Particular", kind: "own", state: "paid", items: [["Diária de observação", 1, DAY.watch], ["Exames", 2, 95]] },
];
/* area, days with a patient, cost, budget, price of the day */
const AREAS = [["UTI", 230, 391000, 380000, DAY.icu], ["Enfermaria A", 610, 286700, 300000, DAY.ward], ["Enfermaria B", 540, 264600, 270000, DAY.ward], ["Observação", 190, 55100, 60000, DAY.watch]];
const IDLE = { changes: 148, hours: 5.2, cost: 14 };
/* name, amount in the month, the model that turns it off */
const SOFTWARE = [["Leitos e mapa", 310], ["Avisos", 45], ["AIDA", 120, "aida"], ["Leitura de embalagem", 60, "box"], ["Previsão de falta", 38, "absence"]];
const BILL_STATE = { open: ["clock", "Em conferência", "awaiting_cleaning"], sent: ["clock", "Enviada", "cleaning"], denied: ["warn", "Com glosa", "blocked"], contested: ["clock", "Contestada", "reserved"], paid: ["check", "Paga", "available"] };
const TABS = { month: "Mês", bills: "Contas", costs: "Custos", software: "Tecnologia" };
const freshMoney = () => ({ tab: "month", bill: "1041", bills: freshBills(), contest: "", less: 1 });
const total = (b) => b.items.reduce((t, [, n, price]) => t + n * price, 0), sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
const cents = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), percent = (n) => `${Math.round(n * 100)}%`;
const figures = (items) => `<div class="money">${items.map(([label, value]) => `<div><span>${label}</span><b>${value}</b></div>`).join("")}</div>`;
const table = (name, head, rows) => `<div class="scroll" tabindex="0" role="region" aria-label="${name}"><table class="sums"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th>${first}</th>${rest.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const moneyScreens = {
  month() {
    const month = s.months.at(-1)[1], due = sum(s.bills.filter((b) => !b[3]), (b) => b[1]), top = Math.max(1, ...s.months.map((m) => m[1]));
    return box(`Dezembro, ${names().clinic}`, `${figures([["Recebido", money(month)], ["A receber", money(due)], ["Contas pagas", money(s.costs)]])}<p class="soft" style="margin-top:12px">Valores simulados. O total a receber soma a lista abaixo.</p>`, true)
      + box("A receber", lines(s.bills.map(([name, value, when, paid], i) => `<span><b>${name}</b><small>${money(value)}. ${paid ? "Pago hoje" : when}</small></span>${paid ? badge("check", "Pago", "available") : button(`pay:${i}`, "Registrar", { second: true })}`)))
      + box("Recebido por mês", `<div class="months">${s.months.map(([m, v]) => `<div><small>${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</small><i style="height:${(v / top * 72).toFixed(1)}%"></i><small>${m}</small></div>`).join("")}</div><p class="soft" style="margin-top:8px">Em milhares de reais, simulado</p>`);
  },
  bills() {
    const m = s.money, now = m.bills.find((b) => b.id === m.bill), out = m.bills.filter((b) => b.state !== "open"), paid = m.bills.filter((b) => b.state === "paid"), stuck = m.bills.filter((b) => ["denied", "contested"].includes(b.state));
    return box(`Contas das internações, ${names().hospital}`, `${figures([["Enviado", money(sum(out, total))], ["Recebido", money(sum(paid, (b) => total(b) - (b.lost ?? 0)))], ["Em glosa", money(sum(stuck, (b) => b.denied))]])}<p class="soft" style="margin-top:12px">Glosa é o valor que o plano não aceitou pagar. As diárias vêm do histórico do leito. Valores simulados.</p>`, true)
      + box("Contas", `<div class="picks">${m.bills.map((b) => `<button type="button" data-do="bill:${b.id}" aria-pressed="${b === now}"><span><b>Conta ${b.id}</b><small>${b.payer}, ${money(total(b))}</small></span>${badge(...BILL_STATE[b.state])}</button>`).join("")}</div>`)
      + box(`Conta ${now.id}`, lines([...now.items.map(([name, n, price]) => `<span><b>${name}</b><small>${n} × ${money(price)}</small></span>${money(n * price)}`), `<b>Total</b><b>${money(total(now))}</b>`]) + `<div class="step3">${moneyScreens.next(now)}</div>`);
  },
  next(b) {
    if (b.state === "open" && b.missing) return `<p class="alert">${b.missing}. Sem isso, o plano pode recusar.</p>${button("fix", "Marcar como resolvido")}`;
    if (b.state === "open") return `<p>Nada falta nesta conta.</p>${button("send", b.kind === "sus" ? "Gerar o registro do SUS" : "Enviar ao plano")}`;
    if (b.state === "denied") return `<p class="alert"><b>Glosa de ${money(b.denied)}.</b> ${b.why}.</p><label class="field"><span>Por que a cobrança está certa</span><textarea data-field="contest" rows="3" maxlength="300">${safe(s.money.contest)}</textarea></label><div class="row3">${button("contest", "Contestar", { off: !s.money.contest.trim() })}${button("accept", "Aceitar a glosa", { second: true })}</div><p class="soft">O prazo para contestar está no contrato com o plano.</p>`;
    if (b.state === "paid") return `<p>${badge("check", b.lost ? `Paga, com perda de ${money(b.lost)}` : "Paga por inteiro", "available")}</p><p class="soft">Conta fechada não muda. Um erro vira um novo lançamento.</p>`;
    return `<p>${b.state === "contested" ? `Contestação enviada: “${safe(b.answer)}”` : "Aguardando o pagamento."}</p>${button("settle", "Registrar pagamento")}`;
  },
  costs() {
    const m = s.money, spent = sum(AREAS, (a) => a[2]), earned = sum(AREAS, (a) => a[1] * a[4]), idle = IDLE.changes * IDLE.hours * IDLE.cost, saved = IDLE.changes * m.less * IDLE.cost;
    return box(`Custos de dezembro, ${names().hospital}`, `${figures([["Receita das diárias", money(earned)], ["Custo", money(spent)], ["Diferença", money(earned - spent)]])}<p class="soft" style="margin-top:12px">Valores simulados. Custo serve para planejar. Ele nunca decide alta, internação nem quem é atendido primeiro.</p>`, true)
      + box("Por área", table("Custos por área", ["Área", "Diárias", "Custo por diária", "Custo", "Do orçamento"], AREAS.map(([name, days, cost, budget]) => [name, days, money(cost / days), money(cost), badge(cost > budget ? "warn" : "check", percent(cost / budget), cost > budget ? "awaiting_cleaning" : "available")])) + '<p class="soft" style="margin-top:12px">Acima de 100%, a área passou do orçamento do mês.</p>', true)
      + box("Leito parado entre dois pacientes", `${figures([["Trocas", IDLE.changes], ["Espera média", `${IDLE.hours.toLocaleString("pt-BR")} h`], ["Custo fixo parado", money(idle)]])}`, true)
      + box("E se a espera cair?", `<label class="field"><span>Horas a menos em cada troca</span><select data-do-change="less">${[0.5, 1, 1.5, 2].map((h) => `<option value="${h}" ${h === m.less ? "selected" : ""}>${h.toLocaleString("pt-BR")} h</option>`).join("")}</select></label><p>${money(saved)} de custo fixo deixariam de cobrir leito vazio.</p><p class="soft">É uma conta, não uma promessa: só vira resultado se houver paciente à espera. A limpeza nunca é encurtada.</p>`, true);
  },
  software() {
    const rows = SOFTWARE.map(([name, value, model]) => [name, model && !s.models[model] ? 0 : value]), all = sum(rows, (r) => r[1]), top = Math.max(...rows.map((r) => r[1]));
    return box(`Tecnologia em dezembro, ${names().hospital}`, `${figures([["Custo do sistema", money(all)], ["Internações", IDLE.changes], ["Por internação", cents(all / IDLE.changes)]])}<p class="soft" style="margin-top:12px">Valores simulados, repartidos pelo uso de cada módulo.</p>`, true)
      + box("Por módulo", `<div class="bars3">${rows.map(([name, value]) => `<div><span>${name}</span><i><u style="width:${(value / top * 100).toFixed(1)}%"></u></i><b>${value ? money(value) : "Desligado"}</b></div>`).join("")}</div>`, true)
      + box("O que dá para ajustar", `${lines(SOFTWARE.filter((r) => r[2]).map(([name, value, model]) => `<span><b>${name}</b><small>${s.models[model] ? `Desligar poupa ${money(value)} por mês` : `Ligar custa ${money(value)} por mês`}</small></span>${button(`model:${model}`, s.models[model] ? "Desligar" : "Ligar", { second: true })}`))}<p class="soft" style="margin-top:12px">É o mesmo botão da Central de IA. Leitos e avisos não se desligam por custo.</p>`, true);
  },
};
const financeRoom = () => `<div class="tabs3" role="group" aria-label="Partes do financeiro">${Object.entries(TABS).map(([id, name]) => `<button type="button" class="choice" data-do="tab:${id}" aria-pressed="${s.money.tab === id}">${name}</button>`).join("")}</div>${moneyScreens[s.money.tab]()}`;

const bill = () => s.money.bills.find((b) => b.id === s.money.bill);
const FINANCE_ACTIONS = {
  tab: (id) => { s.money.tab = id; s.said = ""; }, bill: (id) => { s.money.bill = id; s.money.contest = ""; s.said = ""; },
  fix: () => { delete bill().missing; s.said = "Pendência resolvida. A conta pode ser enviada."; },
  send: () => { bill().state = "sent"; s.said = `Conta ${bill().id} enviada. O envio é simulado.`; },
  contest: () => { Object.assign(bill(), { state: "contested", answer: s.money.contest.trim() }); s.money.contest = ""; s.said = "Contestação registrada, com o motivo."; },
  accept: () => { Object.assign(bill(), { state: "paid", lost: bill().denied }); s.said = "Glosa aceita. O valor perdido fica registrado."; },
  settle: () => { bill().state = "paid"; s.said = `Pagamento da conta ${bill().id} registrado.`; },
};
document.addEventListener("input", (e) => {
  if (e.target.dataset.field !== "contest") return;
  s.money.contest = e.target.value; document.querySelector('[data-do="contest"]').disabled = !e.target.value.trim();
});
document.addEventListener("change", (e) => { if (e.target.dataset.doChange === "less") { s.money.less = +e.target.value; render(); document.querySelector('[data-do-change="less"]').focus(); } });
