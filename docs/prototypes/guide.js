/* The instructor: it lights one part of the screen at a time. It opens after the sign-in, until the person says it is not needed, and it stays in the settings. */
const guide = (() => {
  const name = location.pathname.split("/").pop().replace(".html", ""), AIDA_STEP = [".orb", "Peça ajuda à AIDA", "Escreva o que procura. Ela acha leitos, unidades e filas. Pergunta de saúde fica com a equipe."];
  const STEPS = {
    "bed-map": [[".places", "Escolha o hospital e o andar", "O mapa e os números mudam junto."], [".states", "Filtre pela situação", "Escolha um cartão, como Livre. Os outros leitos ficam apagados."], ["#map, .plan", "Escolha um leito", "A ficha mostra a situação e o próximo passo. Em 3D você entra no quarto."]],
    dashboard: [[".summary", "Veja como está o hospital", "Seis números do hospital ou da área escolhida. Cada um diz se é de agora ou do período."], [".flow", "Veja onde o tempo para", "O painel mede cada etapa, da alta até o leito livre."]],
    city: [["#seek", "Busque na cidade", "Escreva um setor, um bairro ou o tipo de unidade."], [".sky", "Escolha um prédio", "A cor mostra as vagas. Arraste para andar e use + e − para aproximar."], ["#mode", "Viaje pelos setores", "A câmera passa por cada setor da unidade escolhida."]],
    clinic: [[".places", "Escolha a clínica e o perfil", "Cada perfil abre só as salas de que precisa."], ["main .switch, main > *", "Entre em uma sala", "Cada sala da clínica é uma parte do sistema."]],
    hospitals: [[".scene, main > *", "Abra um andar", "Escolha um andar para ver os leitos dentro do prédio."]],
    queue: [["#services", "Escolha a fila", "Consulta, exame ou cirurgia. As filas do SUS só existem nos hospitais públicos."], ["#screen > *:first-child", "Aproveite a vaga que voltou", "Quando alguém avisa que não vai, a vaga é oferecida à próxima pessoa da ordem."], ["#mode", "Veja como o cidadão", "Ele acompanha a posição dele com o número do pedido."]],
    telemedicine: [[".stage3", "Entre na sala", "Autorize o atendimento, teste a câmera e entre. A imagem não sai do seu computador."], ["#visits", "Acompanhe as consultas", "Confirme a presença ou troque por uma consulta presencial."]],
    platform: [[".money", "Acompanhe o gasto", "Compare o que foi gasto com o limite do mês."], ["#support", "Decida o que o suporte propõe", "Ele investiga e explica. Nada muda sem a sua aprovação."]],
    "bed-details": [["main > *", "Siga o próximo passo", "A ficha mostra só o que o seu perfil pode fazer agora."]],
  };
  const off = () => stored.get("guide-off") ?? {}, seen = { get() { try { return sessionStorage.getItem("guide-seen"); } catch { return true; } }, set() { try { sessionStorage.setItem("guide-seen", 1); } catch { /* not saved */ } } };
  let box = null, steps = [], now = 0;
  const visible = (selector) => selector && selector.split(",").map((s) => document.querySelector(s.trim())).find((el) => el?.getClientRects().length);
  function list() {
    const user = shell.user, page = STEPS[name] ?? [], open = !document.querySelector("main").hidden;
    return [[null, user.group ? "Boas-vindas, equipe" : `Boas-vindas, ${user.name.split(" ")[0]}`, "Em menos de um minuto você conhece esta tela. Avance no seu ritmo ou feche quando quiser."], [".menu", "Mude de tela aqui", "A seta mostra mais opções. Você vê só o que o seu perfil abre."], ...(open ? page : []), AIDA_STEP, [".me", "Sua conta", "Em Minhas configurações ficam o tema, o tamanho das letras e estas instruções."]].filter(([s]) => !s || visible(s));
  }
  function place() {
    if (!box?.open) return;
    const target = visible(steps[now][0]), hole = box.querySelector(".hole"), card = box.querySelector(".tip"), w = innerWidth, h = innerHeight, gap = 14;
    const cw = card.offsetWidth, ch = card.offsetHeight; let x = (w - cw) / 2, y = (h - ch) / 2;
    hole.classList.toggle("none", !target);
    if (target) {
      const r = target.getBoundingClientRect(), a = { l: Math.max(6, r.left - 8), t: Math.max(6, r.top - 8), r: Math.min(w - 6, r.right + 8), b: Math.min(h - 6, r.bottom + 8) };
      Object.assign(hole.style, { left: `${a.l}px`, top: `${a.t}px`, width: `${a.r - a.l}px`, height: `${a.b - a.t}px`, borderRadius: `${Math.min(32, (a.b - a.t) / 2)}px` });
      x = Math.min(w - cw - 12, Math.max(12, (a.l + a.r - cw) / 2));
      if (a.b + gap + ch < h - 8) y = a.b + gap; else if (a.t - gap - ch > 8) y = a.t - gap - ch; else { y = h - ch - 16; if (a.r + gap + cw < w) x = a.r + gap; else if (a.l - gap - cw > 0) x = a.l - gap - cw; }
    }
    card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  function show(i) {
    now = i; const [selector, title, text] = steps[i], last = i === steps.length - 1, target = visible(selector);
    target?.scrollIntoView({ block: target.offsetHeight > innerHeight * 0.6 ? "start" : "center" });
    box.querySelector("h2").textContent = title; box.querySelector(".words").textContent = text; box.querySelector(".count").textContent = `${i + 1} de ${steps.length}`;
    box.querySelector("[data-go='-1']").disabled = !i; const next = box.querySelector("[data-go='1']"); next.textContent = last ? "Concluir" : "Próximo"; place(); next.focus({ preventScroll: true });
  }
  function open() {
    if (!box) {
      box = shell.dialog("Instruções", `<div class="veil"></div><div class="hole"></div><section class="tip"><div class="bar-top"><span class="count soft" role="status"></span>${shell.CLOSE}</div><div aria-live="polite"><h2></h2><p class="words"></p></div><label class="keep3"><input type="checkbox"> Não mostrar mais ao entrar</label><div class="row3"><button type="button" class="go second" data-go="-1">Anterior</button><button type="button" class="go" data-go="1">Próximo</button></div></section>`);
      box.classList.add("guide");
      box.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (!b) return; const to = now + +b.dataset.go; to >= steps.length ? box.close() : show(to); });
      box.addEventListener("keydown", (e) => { if (e.target.type !== "checkbox" && ["ArrowRight", "ArrowLeft"].includes(e.key)) { const to = now + (e.key === "ArrowRight" ? 1 : -1); if (steps[to]) show(to); } });
      box.querySelector("input").onchange = (e) => { api.wanted = !e.target.checked; };
      box.addEventListener("close", () => { seen.set(); scrollTo(0, 0); });
      addEventListener("resize", place); addEventListener("scroll", place, { passive: true });
    }
    steps = list(); box.querySelector("input").checked = !api.wanted; box.showModal(); show(0);
  }
  const api = { open, get wanted() { return !off()[shell.user.id]; }, set wanted(on) { const all = off(); if (on) delete all[shell.user.id]; else all[shell.user.id] = true; stored.set("guide-off", all); } };
  /* After the page has drawn itself. A dialog opened by the address, such as the settings of a unit, goes first. */
  addEventListener("load", () => { if (session.active && api.wanted && !seen.get() && !document.querySelector("dialog[open]")) open(); });
  return api;
})();
