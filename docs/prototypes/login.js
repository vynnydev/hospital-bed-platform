/* The sign-in is simulated: the password is only checked for being empty, and it is never stored or sent. */
const field = (id) => document.getElementById(id), form = field("sign"), mail = (u) => `${u.id}@cognihealth.example`;
const back = new URLSearchParams(location.search).get("volta"); // only a page of this prototype, never another address
function enter(user, keep) {
  stored.set("user", user.id);
  try { session.open(keep ? 30 : 0); sessionStorage.removeItem("guide-seen"); } catch { /* storage blocked: the pages stay open */ }
  const page = /^([a-z-]+)\.html([?#].*)?$/.exec(back ?? ""), allowed = page && page[1] !== "login" && user.pages.includes(page[1]);
  location.href = allowed ? back : `${user.pages.includes("city") && user.role !== "patient" ? "city" : user.pages[0]}.html`;
}
function wrong(name, text) { for (const input of [form.email, form.password]) input.setAttribute("aria-invalid", input.name === name); field("wrong").textContent = text; if (name) form[name].focus(); }
form.onsubmit = (e) => {
  e.preventDefault();
  const user = people.USERS.find((u) => mail(u) === form.email.value.trim().toLowerCase());
  if (!user) return wrong("email", "Não encontramos esse e-mail. Escolha uma conta de demonstração abaixo.");
  if (!form.password.value) return wrong("password", "Digite a senha. No protótipo, qualquer texto serve.");
  wrong(null, ""); enter(user, form.keep.checked);
};
const mark = () => document.querySelectorAll("#accounts button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mail === form.email.value.trim().toLowerCase()));
field("accounts").innerHTML = people.USERS.map((u) => `<button type="button" data-mail="${mail(u)}" aria-label="${u.name}, ${u.title}" title="${u.name}, ${u.title}">${people.picture(u)}</button>`).join("");
field("accounts").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; form.email.value = b.dataset.mail; form.password.value ||= "demonstracao"; wrong(null, ""); mark(); field("said").textContent = `Conta escolhida: ${b.title}.`; };
form.email.oninput = mark; mark();
field("peek").onclick = (e) => { const show = form.password.type === "password"; form.password.type = show ? "text" : "password"; e.target.textContent = show ? "Esconder" : "Mostrar"; e.target.setAttribute("aria-pressed", show); };
field("forgot").onclick = () => { field("said").textContent = "No produto, você receberia um link por e-mail. No protótipo, qualquer senha serve."; };
field("badge").onclick = () => { field("said").textContent = "Leitura do crachá simulada. Entrando com a conta escolhida."; const user = people.USERS.find((u) => mail(u) === form.email.value.trim().toLowerCase()) ?? people.USERS[0]; setTimeout(() => enter(user, form.keep.checked), 500); };

/* The banner shows the real city drawing of the prototype, not a picture of it. */
const town = drawCityMap("beds", "modelo"), [tx, ty, tw, th] = town.box, view = [tx + tw * 0.16, ty + th * 0.1, tw * 0.62, tw * 0.62 * 508 / 728];
field("glass").innerHTML = `<svg viewBox="${view.map((n) => n.toFixed(1)).join(" ")}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">${town.svg}</svg>${town.tags.map((t) => [t, (t.at[0] - view[0]) / view[2] * 100, (t.at[1] - view[1]) / view[3] * 100]).filter(([, x, y]) => x > 8 && x < 92 && y > 8 && y < 96).map(([t, x, y]) => `<span class="pin3" style="--c:var(${t.s.colour});left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"><i></i><b>${escapeText(t.unit.name)}</b><small>${t.s.label}</small></span>`).join("")}`;
