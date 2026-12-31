/* The people who use the prototype, their drawn faces and the pages each one opens. Shared by the sign-in and by every page. */
const people = (() => {
  const PAGES = { "bed-map": "Mapa de leitos", dashboard: "Painel", city: "Cidade", clinic: "Clínica", hospitals: "Hospitais", queue: "Filas do SUS", telemedicine: "Telemedicina", "bed-details": "Ficha do leito", cleaning: "Limpeza", transfers: "Transferências", history: "Histórico", movements: "Movimentos do dia", platform: "Central da plataforma" };
  /* The platform page is for who builds the software. No hospital profile opens it. */
  const ALL = Object.keys(PAGES).filter((p) => p !== "platform");

  /* ---------- Users ---------- */
  const face = ({ skin, hair, style, wear }) => {
    const back = style === "long" ? `<path d="M15 26c0-13 6-18 17-18s17 5 17 18v20H15z" fill="${hair}"/>` : style === "curly" ? `<g fill="${hair}"><circle cx="20" cy="22" r="9"/><circle cx="44" cy="22" r="9"/><circle cx="32" cy="14" r="10"/><circle cx="17" cy="32" r="6"/><circle cx="47" cy="32" r="6"/></g>` : "";
    const top = style === "cap" ? `<path d="M18 25c0-10 6-15 14-15s14 5 14 15z" fill="${hair}"/><path d="M16 25h32" stroke="${hair}" stroke-width="3" stroke-linecap="round"/>` : style === "bald" ? "" : style === "coily" ? `<path d="M19.2 28.5c-2-12.5 3.8-19.5 12.8-19.5s14.8 7 12.8 19.5c-1.7-1.6-2.9-4.2-3.5-7.2-2.5-2-5.5-2.8-9.3-2.8s-6.8.8-9.3 2.8c-.6 3-1.8 5.6-3.5 7.2z" fill="${hair}"/>` : `<path d="M19 28c-1-12 5-17 13-17s14 5 13 17c-3-6-7-8-12-8-6 0-10 2-14 8z" fill="${hair}"/>`;
    return `${back}<path d="M12 64c1-13 9-18 20-18s19 5 20 18z" fill="${wear}"/><path d="M27 40h10v9c-3 4-7 4-10 0z" fill="${skin}"/><ellipse cx="32" cy="30" rx="12" ry="14" fill="${skin}"/>${top}${style === "coily" ? '<g fill="#efe4dc"><ellipse cx="27.5" cy="31" rx="2.3" ry="1.5"/><ellipse cx="36.5" cy="31" rx="2.3" ry="1.5"/></g><path d="M24.5 27.5q3-1.7 5.5-.3M34 27.2q2.5-1.4 5.5.3" fill="none" stroke="#120e0d" stroke-width="1.3" stroke-linecap="round"/>' : ""}<g fill="#2b2320"><circle cx="27.5" cy="31" r="1.4"/><circle cx="36.5" cy="31" r="1.4"/></g><path d="M28 37.5c2.5 2 5.5 2 8 0" fill="none" stroke="${style === "coily" ? "#2a120a" : "#2b2320"}" stroke-width="1.4" stroke-linecap="round"/>${style === "bald" ? '<path d="M23 31h7M34 31h7" stroke="#2b2320" stroke-width="1.2" fill="none"/>' : ""}`;
  };
  const picture = (u) => `<svg class="face" viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="f-${u.id}"><circle cx="32" cy="32" r="32"/></clipPath></defs><g clip-path="url(#f-${u.id})"><rect width="64" height="64" fill="${u.back}"/>${u.faces.length > 1 ? u.faces.map((f, i) => `<g transform="translate(${[17, -7, 41][i] - 8} ${[4, 17, 17][i]}) scale(.72)">${face(f)}</g>`).join("") : face(u.faces[0])}</g></svg>`;
  /* role: the profile used by the clinic. pages: what this user opens. */
  const USERS = [
    { id: "vinicius", name: "Vinicius Prudencio", title: "Administrador", role: "manager", pages: [...ALL, "platform"], back: "#b9e6f2", faces: [{ skin: "#6b4128", hair: "#120e0d", style: "coily", wear: "#16325c" }] },
    { id: "renata", name: "Renata Vidal", title: "Administradora", role: "manager", pages: ALL, back: "#bcd7f5", faces: [{ skin: "#e0b08c", hair: "#3b2a25", style: "long", wear: "#2f5d95" }] },
    { id: "paulo", name: "Paulo Serra", title: "Gestor de leitos", role: "desk", pages: ALL, back: "#c9e8df", faces: [{ skin: "#8d5a3c", hair: "#1f1917", style: "short", wear: "#167a6b" }] },
    { id: "sofia", name: "Sofia Lins", title: "Médica", role: "doctor", pages: ["bed-map", "bed-details", "clinic", "city", "queue", "telemedicine"], back: "#ddd5f7", faces: [{ skin: "#f0c8a8", hair: "#8a4b2a", style: "curly", wear: "#f4f7fb" }] },
    { id: "nursing", name: "Equipe de enfermagem", title: "Grupo, 3 pessoas", role: "desk", group: true, pages: ["bed-map", "bed-details", "transfers", "movements", "dashboard", "city", "queue"], back: "#bfe9ee", faces: [{ skin: "#f0c8a8", hair: "#2b2320", style: "short", wear: "#19a393" }, { skin: "#a56b47", hair: "#1f1917", style: "curly", wear: "#19a393" }, { skin: "#e0b08c", hair: "#c58a3d", style: "long", wear: "#19a393" }] },
    { id: "cleaning", name: "Equipe de limpeza", title: "Grupo, 2 pessoas", role: "", group: true, pages: ["bed-map", "bed-details", "cleaning"], back: "#fbe3b3", faces: [{ skin: "#a56b47", hair: "#1c6fb0", style: "cap", wear: "#1c6fb0" }, { skin: "#e8bc98", hair: "#1c6fb0", style: "cap", wear: "#1c6fb0" }] },
    { id: "julia", name: "Júlia Andrade", title: "Farmacêutica", role: "pharmacist", pages: ["clinic", "city"], back: "#f9d3dc", faces: [{ skin: "#c98f68", hair: "#241a17", style: "long", wear: "#f4f7fb" }] },
    { id: "bruno", name: "Bruno Sales", title: "Usuário comum, paciente", role: "patient", pages: ["queue", "telemedicine", "clinic", "city"], back: "#d8e0ea", faces: [{ skin: "#e8bc98", hair: "#4a3a33", style: "bald", wear: "#7c5cc4" }] },
  ];
  return { PAGES, USERS, picture };
})();
