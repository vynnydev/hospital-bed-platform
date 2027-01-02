/* Every page: menu, the user in the right corner and AIDA. The sign-in is simulated and AIDA answers by fixed rules, with no AI behind it. */
const shell = (() => {
  const { PAGES, USERS, picture } = people;
  const make = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
  const svg = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), page = location.pathname.split("/").pop().replace(".html", "") || "bed-map";

  let user = USERS.find((u) => u.id === stored.get("user")) ?? USERS[0];
  const settings = { motion: true, large: false, ...stored.get("settings") }, listeners = [];
  function applySettings() { document.documentElement.style.fontSize = settings.large ? "100%" : ""; orb.allow(settings.motion); stored.set("settings", settings); }

  const me = make(`<div class="me"><button type="button" aria-expanded="false" aria-haspopup="true"></button><div class="who-menu" hidden></div></div>`), [meButton, meMenu] = me.children;
  const person = (u) => `${picture(u)}<span><b>${u.name}</b><small>${u.title}</small></span>`;
  function openMe(value) { meMenu.hidden = !value; meButton.setAttribute("aria-expanded", value); }
  function renderMe() {
    meButton.innerHTML = picture(user); meButton.setAttribute("aria-label", `${user.name}, ${user.title}. Abrir menu do usuário`);
    meMenu.innerHTML = `<div class="person">${person(user)}</div><button type="button" class="go second" data-settings>Minhas configurações</button>${user.pages.includes("platform") ? `<a class="go second" href="platform.html">${PAGES.platform}</a>` : ""}<h2>Trocar de usuário</h2>${USERS.map((u) => `<button type="button" class="person" data-user="${u.id}" aria-pressed="${u === user}">${person(u)}</button>`).join("")}<p>Login simulado. Cada perfil abre só as telas de que precisa.</p><button type="button" class="go second" data-leave>Sair</button>`;
  }
  function useUser(id) {
    user = USERS.find((u) => u.id === id); stored.set("user", id); renderMe(); guard(); listeners.forEach((f) => f(user)); renderCards();
  }
  me.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-user]");
    if (pick) { useUser(pick.dataset.user); openMe(false); meButton.focus(); } else if (e.target.closest("[data-leave]")) { session.close(); location.href = "login.html"; } else if (e.target.closest("[data-settings]")) { openMe(false); openSettings(); } else if (e.target.closest("button") === meButton) openMe(meMenu.hidden);
  });
  me.addEventListener("keydown", (e) => { if (e.key === "Escape" && !meMenu.hidden) { e.stopPropagation(); openMe(false); meButton.focus(); } });
  document.addEventListener("click", (e) => { if (!me.contains(e.target)) openMe(false); });
  me.addEventListener("focusout", (e) => { if (e.relatedTarget && !me.contains(e.relatedTarget)) openMe(false); });

  /* A page that is not for this user stays closed. */
  let shut = null;
  function guard() {
    const main = document.querySelector("main"), allowed = user.pages.includes(page);
    shut?.remove(); shut = null; main.hidden = !allowed; main.style.display = allowed ? "" : "none";
    document.querySelectorAll(".menu a.page").forEach((a) => a.hidden = !user.pages.includes(a.getAttribute("href").split(".")[0]));
    if (allowed) return;
    shut = make(`<section class="wrap"><div class="shut">${svg('<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')}<h2>${user.name} não abre esta tela</h2><p>${PAGES[page]} é de outros perfis.</p><div class="row3"><a class="go" href="${user.pages[0]}.html">Ir para ${PAGES[user.pages[0]]}</a><button type="button" class="go second">Trocar de usuário</button></div></div></section>`);
    shut.querySelector("button").onclick = (e) => { e.stopPropagation(); openMe(true); meMenu.querySelector("[data-user]").focus(); };
    main.after(shut);
  }

  /* ---------- Dialogs ---------- */
  const CLOSE = `<button type="button" class="close" data-close aria-label="Fechar">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>`;
  /* A native dialog keeps the keyboard inside and closes with Esc. */
  function dialog(name, html) {
    const d = make(`<dialog aria-label="${name}">${html}</dialog>`);
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    document.body.append(d); return d;
  }
  let box = null;
  function openSettings() {
    box ??= dialog("Minhas configurações", '<div class="pad"></div>');
    const draw = () => { box.firstChild.innerHTML = `<div class="bar-top"><h2>Minhas configurações</h2>${CLOSE}</div><div class="person" style="margin:14px 0 6px;padding:0">${person(user)}</div>
      ${[["light", "Tema claro", "Vale para todas as telas", document.documentElement.dataset.theme === "light"], ["large", "Letras maiores", "Aumenta todos os textos", settings.large], ["motion", "Movimento da AIDA", "Desligue para a esfera ficar parada", settings.motion]].map(([k, a, b, on]) => `<button type="button" class="flip" role="switch" aria-checked="${on}" data-set="${k}"><span>${a}<small>${b}</small></span><i></i></button>`).join("")}
      <button type="button" class="flip" role="switch" aria-checked="${guide.wanted}" data-set="guide"><span>Instruções ao entrar<small>Mostra o passo a passo depois do login</small></span><i></i></button>
      <button type="button" class="go second" style="margin-top:12px" data-guide>Ver as instruções desta tela</button>
      <h3>O que este perfil abre</h3><p class="soft" style="margin:0">${user.pages.map((p) => PAGES[p]).join(", ")}</p>`; };
    draw();
    box.onclick = (e) => { if (e.target.closest("[data-guide]")) { box.close(); guide.open(); return; } const k = e.target.closest("[data-set]")?.dataset.set; if (!k) return; if (k === "light") document.querySelector(".theme").click(); else if (k === "guide") guide.wanted = !guide.wanted; else { settings[k] = !settings[k]; applySettings(); } draw(); box.querySelector(`[data-set=${k}]`).focus(); };
    box.showModal();
  }

  /* ---------- AIDA ---------- */
  const staff = () => user.role !== "patient", hospitals = () => UNITS.filter((u) => u.type === "hospital");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const CARDS = {
    free: ["Achar leito livre", "Por setor ou hospital", "Onde tem leito livre?", '<path d="M3 18V7M3 14h18v4M21 14v-1a4 4 0 0 0-4-4H9v5"/><circle cx="6" cy="11" r="1.5"/>'],
    queue: ["Fila da limpeza", "O que está parado agora", "Quais leitos aguardam limpeza?", '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>'],
    shift: ["Resumo do plantão", "A rede em poucas linhas", "Faça um resumo do plantão", '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>'],
    arrive: ["Simular chegada", "Quantas pessoas cabem", "E se chegarem 20 pacientes?", '<path d="M4 19V9M10 19V5M16 19v-7M3 19h18"/>'],
    write: ["Escrever um texto", "Aviso, recado ou plantão", "Quero escrever um texto", '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>'],
    trip: ["Viajar pelos setores", "Andar por andar, em 3D", "Quero viajar pelos setores", '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>'],
    visit: ["Minha consulta", "Data e confirmação", "Quando é a minha consulta?", '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
    exams: ["Meus exames", "O que o médico liberou", "Quero ver meus exames", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>'],
    line: ["Minha posição na fila", "Consulta, exame ou cirurgia", "Qual é a minha posição na fila?", '<circle cx="6" cy="8" r="2.5"/><circle cx="13" cy="8" r="2.5"/><path d="M2.5 18c0-3 1.5-5 3.5-5s3.5 2 3.5 5M9.5 18c0-3 1.5-5 3.5-5s3.5 2 3.5 5M20 6v12"/>'],
    find: ["Achar uma unidade", "Hospitais e clínicas", "Quais clínicas têm laboratório?", '<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'],
  };
  const cardsOf = () => staff() ? ["free", "queue", "shift", "arrive", "write", "trip"] : ["line", "visit", "exams", "find"];
  const aida = dialog("AIDA, assistente", `<div class="bar-top"><span><canvas></canvas>AIDA</span>${CLOSE}</div><div class="talk"><div class="hello"><canvas></canvas><h2></h2><div class="cards"></div></div><div class="log"></div></div><p class="hear" role="status"></p><div class="chips3" role="group" aria-label="Sugestões"></div>
    <form class="ask"><input name="q" autocomplete="off" maxlength="200" placeholder="Escreva para a AIDA" aria-label="Escreva para a AIDA"><button class="go" aria-label="Enviar">${svg('<path d="M12 19V5M6 11l6-6 6 6"/>')}</button></form><p class="fine">Respostas simuladas por regras, sem IA ligada. A AIDA não responde pergunta de saúde.</p>`);
  aida.classList.add("aida");
  const part = (s) => aida.querySelector(s), log = part(".log"), hear = part(".hear");

  /* The typewriter effect. Screen readers get the whole text at once, and a click shows the rest. */
  let typing = null;
  function type(target, text, done) {
    typing?.(); 
    if (calm.matches || !settings.motion) { target.textContent = text; done?.(); return; }
    let n = 0; target.classList.add("caret"); target.setAttribute("aria-hidden", "true"); orb.excite(true);
    const finish = () => { clearInterval(timer); typing = null; target.textContent = text; target.classList.remove("caret"); target.removeAttribute("aria-hidden"); orb.excite(false); done?.(); };
    const step = Math.max(1, Math.round(text.length / 130)), timer = setInterval(() => { n += step; if (n >= text.length) return finish(); target.textContent = text.slice(0, n); const talk = part(".talk"); if (aida.classList.contains("talking")) talk.scrollTop = talk.scrollHeight; }, 20);
    typing = finish;
  }
  part(".talk").addEventListener("click", (e) => { if (!e.target.closest("button, a")) typing?.(); });

  const TEXTS = {
    notice: ["Aviso de limpeza", () => { const q = queue(); return [`${plural(q.length, "leito aguarda", "leitos aguardam")} limpeza. Comecem pelos que esperam há mais tempo.`, `Olá, equipe.\n\n${plural(q.length, "leito aguarda", "leitos aguardam")} limpeza agora: ${q.slice(0, 6).map((x) => `${x.bed.id} (${x.unit.name})`).join(", ")}${q.length > 6 ? " e outros" : ""}.\n\nAvisem a enfermagem ao terminar cada um, para a conferência e a liberação.`]; }],
    patient: ["Recado ao paciente", () => ["Olá! Sua consulta é amanhã, às 14h. Responda 1 para confirmar ou 2 para remarcar.", "Olá! Lembramos que a sua consulta é amanhã, às 14h.\n\nChegue 15 minutos antes, com um documento com foto. Responda 1 para confirmar ou 2 para remarcar.\n\nEste canal não atende urgência. Em emergência, ligue 192."]],
    shift: ["Passagem de plantão", () => { const s = summary(); return [`${s.free} livres, ${s.busy} ocupados e ${s.queue} na fila da limpeza.`, `Passagem de plantão\n\nLeitos livres: ${s.free}\nOcupados: ${s.busy}\nAguardando limpeza: ${s.queue}\nAguardando liberação: ${s.release}\nBloqueados: ${s.blocked}\n\nPendências:\n\nQuem assume:`]; }],
  };
  const everyBed = () => hospitals().flatMap((unit) => areasOf(unit).flatMap(({ area }) => bedsOf(area).map((bed) => ({ unit, bed }))));
  const queue = () => everyBed().filter((x) => x.bed.state === "awaiting_cleaning");
  const summary = () => { const beds = everyBed().map((x) => x.bed); return { total: beds.length, free: countOf(beds, "available"), busy: countOf(beds, "occupied"), queue: countOf(beds, "awaiting_cleaning"), release: countOf(beds, "awaiting_release"), blocked: countOf(beds, "blocked") }; };
  const link = (label, href) => ({ label, href }), say = (label, ask) => ({ label, ask });
  const toUnit = (u) => user.pages.includes(u.type === "clinic" ? "clinic" : "bed-map") ? link(u.name, pageOf(u)) : link(`${u.name} na cidade`, `city.html?unidade=${u.id}`);

  function answer(question) {
    const t = plain(question), where = findUnits(question);
    if (where.health) return ["Isso é com a equipe de saúde. Eu cuido só de agenda, leitos e avisos. Em emergência, ligue 192."];
    if (/ajuda|instruc|como (eu )?us|tutorial|passo a passo/.test(t)) return ["Eu mostro a tela passo a passo. Você também acha as instruções em Minhas configurações.", [{ label: "Ver as instruções", run: () => { aida.close(); guide.open(); } }]];
    if (/posicao|lista de espera|fila d[eoa]s? (espera|sus|consulta|exame|cirurgia)/.test(t) && user.pages.includes("queue")) return [staff() ? "A tela de filas mostra a ordem, os prazos e as vagas que voltaram." : "Você vê a sua posição com o número do pedido.", [link("Abrir as filas", "queue.html")]];
    if (/teleconsulta|telemedicina|videochamada|consulta (por|de) video/.test(t) && user.pages.includes("telemedicine")) return ["A sala fica na tela de telemedicina. Você autoriza antes de entrar e pode pedir consulta presencial.", [link("Abrir a telemedicina", "telemedicine.html")]];
    const text = Object.keys(TEXTS).find((k) => t.includes(plain(TEXTS[k][0])));
    if (text && staff()) return [TEXTS[text][1]()[/complet/.test(t) ? 1 : 0], [/complet/.test(t) ? say("Deixar curto", `${TEXTS[text][0]}, curto`) : say("Deixar completo", `${TEXTS[text][0]}, completo`)], true];
    if (/escrev|texto|redigi|mensagem/.test(t) && staff()) return ["O que você quer escrever?", Object.values(TEXTS).map(([name]) => say(name, name))];
    if (/viaj|viagem|passear/.test(t) && staff()) return ["Escolha por onde começar. A viagem passa por um setor de cada vez.", UNITS.slice(0, 6).map((u) => link(u.name, `city.html?unidade=${u.id}#viagem`))];
    const people = /(\d{1,3})\s*(paciente|pessoa)/.exec(t) ?? (/cheg/.test(t) ? /(\d{1,3})/.exec(t) : null);
    if (people && staff()) {
      let left = +people[1]; const plan = hospitals().filter((u) => u.accepts).map((u) => [u, countOf(bedsIn(u), "available")]).sort((a, b) => b[1] - a[1]).map(([u, n]) => { const take = Math.min(n, left); left -= take; return [u, take]; }).filter(([, n]) => n);
      return [`${left ? `Cabem ${+people[1] - left} de ${people[1]}. Faltam ${plural(left, "leito", "leitos")}.` : `Cabem todos nos leitos livres de agora.`}\n\n${plan.map(([u, n]) => `${u.name}: ${n}`).join("\n")}\n\nÉ só uma conta de vagas. Não considera setor, isolamento nem o estado de cada pessoa.`, plan.slice(0, 3).map(([u]) => toUnit(u))];
    }
    if (/consulta|agenda/.test(t) && !staff()) return ["Sua consulta é amanhã, às 14h, na Clínica Modelo.", [link("Confirmar presença", "clinic.html?unidade=clinica-modelo#patient")]];
    if (/exame|receita/.test(t) && !staff()) return ["Eu não mostro resultados aqui. O que o médico liberou está na sua área.", [link("Abrir minha área", "clinic.html?unidade=clinica-modelo#patient")]];
    if (/resumo|plantao/.test(t) && staff()) { const s = summary(), tight = hospitals().filter((u) => ["tight", "full"].includes(situation(u).key)); return [`${s.free} de ${s.total} leitos estão livres na rede e ${s.busy} estão ocupados.\n${plural(s.queue, "aguarda", "aguardam")} limpeza e ${s.release} ${s.release === 1 ? "aguarda" : "aguardam"} liberação.\n${tight.length ? `Com poucas vagas: ${tight.map((u) => u.name).join(", ")}.` : "Nenhum hospital está com poucas vagas."}`, [say("Escrever a passagem de plantão", "Passagem de plantão, completo"), ...(user.pages.includes("dashboard") ? [link("Abrir o painel", "dashboard.html")] : [])]]; }
    if (/limpeza/.test(t) && staff()) { const q = queue().filter((x) => !where.units.length || where.units.includes(x.unit)); return [q.length ? `${plural(q.length, "leito aguarda", "leitos aguardam")} limpeza.` : "Nenhum leito aguarda limpeza aqui.", q.slice(0, 6).map((x) => link(`${x.bed.id}, ${x.unit.name}`, pageOf(x.unit, x.bed.id)))]; }
    if (/livre|vaga|leito/.test(t) && staff()) {
      const list = everyBed().filter((x) => x.bed.state === "available" && x.unit.accepts && (!where.sector || x.bed.area === where.sector) && (!where.found.some((f) => f !== "com leito livre" && !f.startsWith("setor")) || where.units.includes(x.unit)));
      return [list.length ? `${plural(list.length, "leito livre", "leitos livres")}${where.sector ? ` no setor ${where.sector}` : ""}, em ${plural(new Set(list.map((x) => x.unit)).size, "hospital", "hospitais")}.` : `Nenhum leito livre${where.sector ? ` no setor ${where.sector}` : ""} agora. Veja o que está em limpeza.`, list.length ? list.slice(0, 6).map((x) => link(`${x.bed.id}, ${x.unit.name}`, pageOf(x.unit, x.bed.id))) : [say("Ver a fila da limpeza", "Quais leitos aguardam limpeza?")]];
    }
    if (where.units.length) return [`Encontrei ${plural(where.units.length, "unidade", "unidades")}: ${where.found.join(", ")}.`, where.units.slice(0, 6).map(toUnit)];
    if (where.found.length) return ["Nenhuma unidade combina com isso. Tente outro bairro ou setor."];
    const target = user.pages.find((p) => t.includes(plain(PAGES[p]).split(" ")[0])); if (target) return [`${PAGES[target]} fica aqui.`, [link(`Abrir ${PAGES[target]}`, `${target}.html`)]];
    if (/^(oi|ola|bom dia|boa tarde|boa noite)\b/.test(t)) return ["Oi! Escolha uma sugestão ou escreva o que você procura."];
    return ["Ainda não sei responder isso. Tente uma destas:", cardsOf().slice(0, 4).map((c) => say(CARDS[c][0], CARDS[c][2]))];
  }
  function ask(question) {
    if (!question.trim()) return;
    typing?.(); aida.classList.add("talking"); orb.redraw();
    const mine = make('<p class="msg mine"></p>'); mine.textContent = question; log.append(mine);
    const [text, links = [], copy] = answer(question), reply = make('<div class="msg"><span></span></div>'); log.append(reply); hear.textContent = text;
    const end = () => {
      const row = make('<div class="links"></div>');
      for (const l of links) { const b = l.href ? make('<a class="go second"></a>') : make('<button type="button" class="go second"></button>'); b.textContent = l.label; if (l.href) b.href = l.href; else b.onclick = l.run ?? (() => ask(l.ask)); row.append(b); }
      if (copy) { const b = make('<button type="button" class="go">Copiar</button>'); b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = "Copiado"; } catch { b.textContent = "Selecione e copie"; } }; row.prepend(b); }
      if (row.children.length) reply.append(row); const talk = part(".talk"); talk.scrollTop = talk.scrollHeight;
    };
    type(reply.firstChild, text, end);
  }
  function renderCards() {
    const set = cardsOf();
    part(".cards").innerHTML = set.map((c) => `<button type="button" data-ask="${CARDS[c][2]}">${svg(CARDS[c][3])}<b>${CARDS[c][0]}</b><small>${CARDS[c][1]}</small></button>`).join("");
    part(".chips3").innerHTML = (staff() ? ["UTI com leito livre", "Hospitais no Norte", "Aviso de limpeza", "Clínicas com farmácia"] : ["Clínicas no Centro", "Hospitais no Lago"]).map((q) => `<button type="button" data-ask="${q}">${q}</button>`).join("");
    log.replaceChildren(); aida.classList.remove("talking");
  }
  aida.addEventListener("click", (e) => { const b = e.target.closest("[data-ask]"); if (b) { ask(b.dataset.ask); part("input").focus(); } });
  part("form").onsubmit = (e) => { e.preventDefault(); const input = part("input"); ask(input.value); input.value = ""; };
  aida.addEventListener("close", () => typing?.());
  function openAida(question) {
    openMe(false); if (!aida.open) aida.showModal(); orb.redraw(); part("input").focus();
    if (question) ask(question); else if (!aida.classList.contains("talking")) { const text = user.group ? "Olá, equipe. O que vamos resolver?" : `Olá, ${user.name.split(" ")[0]}. O que vamos resolver?`; type(part(".hello h2"), text); }
  }

  /* ---------- Start ---------- */
  const menu = document.getElementById("menu"), toggle = document.getElementById("toggle");
  const openMenu = (value) => { menu.classList.toggle("open", value); toggle.setAttribute("aria-expanded", value); toggle.setAttribute("aria-label", value ? "Menos páginas" : "Mais páginas"); };
  /* The first version of the product has two pages. The choice is of the prototype and stays while the tab is open: ?menu=curto */
  const tab = { get() { try { return sessionStorage.getItem("short-menu") === "1"; } catch { return false; } }, set(value) { try { sessionStorage.setItem("short-menu", value ? "1" : ""); } catch { /* not saved */ } } };
  if (new URLSearchParams(location.search).get("menu") === "curto") tab.set(true);
  if (["bed-map", "cleaning"].includes(page)) {
    document.querySelector("main").append(make(`<label class="trial menu-lab">Só no protótipo. Menu: <select><option value="">todas as telas</option><option value="1" ${tab.get() ? "selected" : ""}>primeira versão: Mapa e Limpeza</option></select></label>`));
    document.querySelector(".menu-lab select").onchange = (e) => { tab.set(e.target.value); location.assign(location.pathname); };
    if (tab.get()) { menu.classList.add("short"); menu.querySelector(".pages").innerHTML = [["bed-map", "Mapa"], ["cleaning", "Limpeza"]].map(([id, name]) => `<a class="page" href="${id}.html" ${id === page ? 'aria-current="page"' : ""}>${name}</a>`).join(""); }
  }
  /* The page in use is always visible, also when it lives in the closed part of the menu. */
  const here = menu.querySelector(".more [aria-current]"); if (here) here.closest(".more").before(here);
  /* A page outside the menu, such as the platform page: on a narrow screen its name fills the closed menu. */
  const file = location.pathname.split("/").pop().replace(".html", "");
  if (!menu.querySelector("[aria-current]") && PAGES[file]) menu.querySelector(".pages").insertAdjacentHTML("afterbegin", `<a class="page outside" href="${file}.html" aria-current="page">${PAGES[file]}</a>`);
  toggle.onclick = () => openMenu(!menu.classList.contains("open"));
  menu.onkeydown = (e) => { if (e.key === "Escape" && menu.classList.contains("open")) { openMenu(false); toggle.focus(); } };
  menu.querySelectorAll("button.page").forEach((b) => b.onclick = () => { document.getElementById("notice").textContent = `A tela ${b.textContent} ainda não foi desenhada.`; });
  const ball = make('<button type="button" class="orb" aria-label="Abrir a AIDA, assistente" title="AIDA"><canvas></canvas></button>'); ball.onclick = () => openAida(); document.body.append(ball);
  document.addEventListener("DOMContentLoaded", () => document.querySelector(".tools").append(me));
  renderMe(); renderCards(); applySettings();
  orb.add(ball.firstChild, 76); orb.add(part(".bar-top canvas"), 40); orb.add(part(".hello canvas"), 156);
  guard();
  return { get user() { return user; }, useUser, onUser: (f) => listeners.push(f), dialog, CLOSE, openAida, USERS };
})();
