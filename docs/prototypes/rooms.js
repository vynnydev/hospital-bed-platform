/* Floors and rooms in 3D, drawn in perspective with the helpers of iso.js.
   Everything drawn inside a room comes from roomItems(), the simulated registry of the room. */
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="r-back" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--room-back)"/><stop offset="1" stop-color="color-mix(in srgb, var(--room-back) 82%, #0b1420)"/></linearGradient>
  <linearGradient id="r-side" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--room-side)"/><stop offset="1" stop-color="color-mix(in srgb, var(--room-side) 82%, #0b1420)"/></linearGradient>
  <linearGradient id="r-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--sky-top)"/><stop offset="1" stop-color="var(--sky-low)"/></linearGradient>
  <linearGradient id="r-screen" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#12324a"/><stop offset="1" stop-color="#0a1826"/></linearGradient>
  <linearGradient id="r-front" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--front-top)"/><stop offset="1" stop-color="var(--slab-left)"/></linearGradient>
  <filter id="r-soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="7"/></filter><filter id="r-near" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>
</defs></svg>`);

const SHEET = ["#f8fafc", "#d9e2ec", "#b4c2d1"], METAL = material("metal"), WOOD = material("wood"), CASE = material("case");
const line = (points, colour, width = 1.4) => `<polyline points="${points.map((p) => at(...p).join()).join(" ")}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
/* Shadows on the floor. While a list is open they are collected, to be softened together under everything else. */
let shadows = null;
const cast = (svg) => { if (!shadows) return svg; shadows.push(svg); return ""; };
const spot = (x, y, rx) => { const [cx, cy] = at(x, y, 0.01); return cast(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx / 2}" fill="var(--shade)"/>`); };
const ground = (x0, y0, x1, y1) => cast(top_(x0 - 0.12, y0 - 0.05, x1 + 0.4, y1 + 0.28, 0.01, "var(--shade)"));

/* A bed. "flip" turns the head to the other side of the corridor. Occupied beds show a person under the blanket. */
function drawBed(x, y, w, l, bed, flip) {
  const colour = bed.state === "occupied" ? "var(--calm)" : `var(--${bed.state})`; // occupied is the common case: it stays quiet
  const box = (x0, t0, x1, t1, z0, z1, paint) => flip ? block(x0, y + l - t1, x1, y + l - t0, z0, z1, paint) : block(x0, y + t0, x1, y + t1, z0, z1, paint);
  const shades = (x0, t0, x1, t1, z0, z1) => { const [a, b] = flip ? [y + l - t1, y + l - t0] : [y + t0, y + t1]; return leftFace(x0, x1, b, z0, z1, "#0002") + sideFace(x0, x1, a, b, z0, z1, "#0005"); };
  const head = () => { const [cx, cy] = at(x + w / 2, flip ? y + l - 0.62 : y + 0.62, 1.32); return `<ellipse cx="${cx}" cy="${cy}" rx="${w * 3.6}" ry="${w * 3}" fill="var(--person)"/><path d="M${cx - w * 3.6} ${cy}a${w * 3.6} ${w * 3} 0 0 1 ${w * 7.2} 0q${-w * 3.6} ${-w * 2.2} ${-w * 7.2} 0z" fill="var(--hair)"/>`; };
  const panel = box(x - 0.05, 0, x + w + 0.05, 0.14, 0.3, 1.75, WOOD), foot = box(x - 0.05, l - 0.14, x + w + 0.05, l, 0.3, 1.25, WOOD);
  const middle = box(x + 0.05, 0.14, x + w - 0.05, l - 0.14, 0.45, 0.7, METAL) + box(x, 0.16, x + w, l - 0.16, 0.7, 1, SHEET)
    + box(x + w * 0.16, 0.24, x + w * 0.84, 0.95, 1, 1.16, SHEET) + (bed.state === "occupied" ? head() : "")
    + box(x - 0.03, 1.15, x + w + 0.03, l - 0.2, 0.86, 1.08, [colour, colour, colour]) + shades(x - 0.03, 1.15, x + w + 0.03, l - 0.2, 0.86, 1.08)
    + (bed.state === "occupied" ? box(x + w * 0.24, 1.2, x + w * 0.76, l - 0.6, 1.08, 1.27, [colour, colour, colour]) + shades(x + w * 0.24, 1.2, x + w * 0.76, l - 0.6, 1.08, 1.27) : "")
    + box(x - 0.03, 1.15, x + w + 0.03, 1.4, 1.08, 1.1, SHEET);
  const rails = [flip ? [y + l - 2.2, y + l - 1] : [y + 1, y + 2.2]].map(([a, b]) => { const s = camera && x > camera.x ? x - 0.08 : x + w + 0.08; return line([[s, a, 0.8], [s, a, 1.45], [s, b, 1.45], [s, b, 0.8]], "var(--metal-top)", 1.6); }).join("");
  return ground(x, y, x + w, y + l) + (flip ? foot + middle + rails + panel : panel + middle + rails + foot);
}
const drawNightstand = (x, y, s = 1) => ground(x, y, x + s, y + s) + block(x, y, x + s, y + s, 0.1, 1.15, WOOD) + leftFace(x + 0.1 * s, x + 0.9 * s, y + s, 0.62, 0.66, "#0004") + leftFace(x + 0.38 * s, x + 0.62 * s, y + s, 0.82, 0.88, "#fff9")
  + block(x + 0.3 * s, y + 0.3 * s, x + 0.55 * s, y + 0.55 * s, 1.15, 1.5, ["#c8f0ff", "#8fd3ee", "#5aa9c9"]);
const drawChair = (x, y, s = 1.5) => ground(x, y, x + s, y + s) + block(x, y, x + s, y + s * 0.24, 0.15, 1.75, material("chair")) + block(x, y + s * 0.24, x + s * 0.18, y + s, 0.15, 1.05, material("chair"))
  + block(x + s * 0.18, y + s * 0.24, x + s * 0.82, y + s, 0.15, 0.75, material("chair")) + top_(x + s * 0.22, y + s * 0.3, x + s * 0.78, y + s * 0.94, 0.76, "#fff2") + block(x + s * 0.82, y + s * 0.24, x + s, y + s, 0.15, 1.05, material("chair"));
const drawStand = (x, y, h = 3) => spot(x + 0.1, y, 10) + [[-0.45, 0], [0.45, 0], [0, -0.45], [0, 0.45]].map(([a, b]) => line([[x, y, 0.15], [x + a, y + b, 0.05]], "var(--metal-left)", 2)).join("")
  + line([[x, y, 0.1], [x, y, h]], "var(--metal-top)", 2) + line([[x - 0.35, y, h - 0.1], [x, y, h], [x + 0.35, y, h - 0.1]], "var(--metal-top)", 1.6)
  + leftFace(x + 0.15, x + 0.55, y, h - 0.95, h - 0.15, "#d7f1fbcc") + leftFace(x + 0.15, x + 0.55, y, h - 0.95, h - 0.6, "#7cc8e6cc") + line([[x + 0.35, y, h - 0.95], [x + 0.3, y, 1.3], [x - 0.5, y + 0.5, 1.15]], "#bfe3f2aa", 0.9);
const drawMonitor = (x, z, w = 1.3) => line([[x + w / 2, 0, z + 0.4], [x + w / 2, 0.3, z + 0.4]], "var(--metal-left)", 3) + block(x, 0.3, x + w, 0.45, z, z + 0.95, CASE) + leftFace(x + 0.08, x + w - 0.08, 0.46, z + 0.08, z + 0.87, "url(#r-screen)")
  + [["#4ade80", 0.66], ["#38bdf8", 0.42]].map(([c, h]) => line([[0, 0], [0.24, 0], [0.32, 0.13], [0.4, -0.08], [0.48, 0], [0.8, 0]].map(([a, b]) => [x + 0.14 + a * w * 0.95, 0.47, z + h + b]), c, 1)).join("") + leftFace(x + 0.14, x + w * 0.5, 0.47, z + 0.16, z + 0.22, "#facc15");
const drawVentilator = (x, y, arm = true) => ground(x, y, x + 0.95, y + 0.95) + block(x + 0.1, y + 0.1, x + 0.85, y + 0.85, 0.15, 1.35, METAL) + block(x, y, x + 0.95, y + 0.95, 1.35, 2.3, CASE) + leftFace(x + 0.08, x + 0.87, y + 0.96, 1.5, 2.2, "url(#r-screen)")
  + line([[0.14, 1.8], [0.3, 2.02], [0.42, 1.72], [0.58, 2.02], [0.7, 1.72], [0.82, 1.8]].map(([a, b]) => [x + a, y + 0.97, b]), "#facc15", 1) + (arm ? line([[x + 0.95, y + 0.5, 1.6], [x + 1.25, y + 0.3, 1.2], [x + 1.6, y - 0.4, 1.3]], "#cfe3f1", 2.4) : "");

/* ---------- The registry: simulated, the same rooms always get the same objects. ---------- */
const DEPTH = 7, WALL = 4.2, MODULE = 5.4;
const roomWidth = (beds) => beds === 1 ? 10.4 : 2.6 + beds * MODULE;
function roomItems(area, room) {
  const beds = bedsOf(area).filter((b) => b.room === room), width = roomWidth(beds.length), items = [];
  const intensive = area.name === "UTI", observation = area.name === "Observação";
  const add = (name, anchor, svg, bed) => items.push({ name, anchor, svg, bed,
    status: !bed ? "Em ordem" : name === "Cama hospitalar" && bed.code === "B" ? "Em manutenção" : bed.state === "occupied" ? "Em uso" : bed.state === "blocked" ? "Parado, leito bloqueado" : "Disponível" });
  if (!observation) add("Armário", [0.6, 5.7, 3.6], ground(0.05, 4.9, 1.2, 6.5) + block(0.05, 4.9, 1.2, 6.5, 0.1, 3.4, WOOD) + rightFace(5.68, 5.72, 1.21, 0.2, 3.3, "#0005") + rightFace(5.5, 5.55, 1.22, 1.5, 2, "#fffa") + rightFace(5.85, 5.9, 1.22, 1.5, 2, "#fffa"));
  beds.forEach((bed, i) => { const m = (beds.length === 1 ? 2.4 : 1) + i * MODULE;
    add("Régua de gases", [m + 1.2, 0, 2.7], block(m + 0.4, 0, m + 4.3, 0.12, 2.1, 2.5, CASE) + ["#4ade80", "#facc15", "#94a3b8"].map((c, n) => leftFace(m + 0.65 + n * 0.45, m + 0.87 + n * 0.45, 0.13, 2.19, 2.41, c)).join("") + leftFace(m + 2.4, m + 4, 0.13, 2.36, 2.42, "#fffc"), bed);
    add("Mesa de cabeceira", [m + 0.6, 0.7, 1.8], drawNightstand(m + 0.1, 0.25), bed);
    if (intensive) add("Monitor multiparamétrico", [m + 4.1, 0.4, 4], drawMonitor(m + 3.45, 2.75), bed);
    if (intensive) add("Ventilador pulmonar", [m + 0.4, 2.2, 2.7], drawVentilator(m - 0.05, 1.75), bed);
    add("Cama hospitalar", [m + 2.45, 1.6, 1.9], drawBed(m + 1.5, 0.35, 1.9, 4.3, bed), bed);
    if (!intensive) add("Mesa de refeição", [m + 2.3, 4, 2.2], block(m + 1.05, 3.65, m + 1.2, 4.25, 0.05, 0.2, METAL) + line([[m + 1.12, 3.95, 0.2], [m + 1.12, 3.95, 1.55]], "var(--metal-top)", 3) + top_(m + 1.1, 3.5, m + 3.5, 4.3, 1.12, "#0003") + block(m + 1, 3.45, m + 3.3, 4.2, 1.55, 1.66, WOOD) + block(m + 1.5, 3.65, m + 1.75, 3.9, 1.66, 1.98, SHEET), bed);
    add("Suporte de soro", [m + 4, 0.95, 3.4], drawStand(m + 4, 0.95), bed);
    if (intensive) add("Bomba de infusão", [m + 4.3, 1.1, 1.9], block(m + 3.8, 0.95, m + 4.35, 1.25, 1.1, 1.75, CASE) + leftFace(m + 3.87, m + 4.28, 1.26, 1.42, 1.67, "url(#r-screen)") + leftFace(m + 3.9, m + 4.08, 1.27, 1.5, 1.57, "#4ade80"), bed);
    if (!intensive && !observation) add("Poltrona do acompanhante", [m + 4.6, 3.1, 2.1], drawChair(m + 3.95, 2.4), bed);
    if (i < beds.length - 1) add("Cortina divisória", [m + 5.3, 1.6, 4], line([[m + 5.2, 0, 3.8], [m + 5.2, 5, 3.8]], "var(--metal-top)", 2) + Array.from({ length: 7 }, (_, n) => { const [a, b] = n % 2 ? [0.3, -0.3] : [-0.3, 0.3], y = 0.15 + n * 0.32; // folds, so the cloth is visible from the front
      return shape([[m + 5.2 + a, y, 0.5], [m + 5.2 + b, y + 0.32, 0.5], [m + 5.2 + b, y + 0.32, 3.75], [m + 5.2 + a, y, 3.75]], n % 2 ? "var(--cloth-right)" : "var(--cloth-left)", 'opacity=".92"'); }).join(""));
  });
  const s = width - 1.55;
  add("Pia com torneira", [s + 0.6, 0.5, 2.1], block(s + 0.15, 0, s + 1.05, 0.8, 0.1, 1.15, METAL) + block(s, 0, s + 1.2, 1, 1.15, 1.5, SHEET) + top_(s + 0.18, 0.28, s + 1.02, 0.85, 1.51, "#9fb3c6") + line([[s + 0.6, 0.1, 1.5], [s + 0.6, 0.1, 2.05], [s + 0.6, 0.5, 2.05], [s + 0.6, 0.5, 1.9]], "var(--metal-top)", 2.4));
  add("Dispensador de álcool em gel", [s + 0.6, 0.1, 3.4], block(s + 0.4, 0, s + 0.8, 0.25, 2.55, 3.2, CASE) + leftFace(s + 0.48, s + 0.72, 0.26, 2.7, 3, "#38bdf8aa"));
  add("Lixeira com pedal", [s + 0.7, 2.1, 1.5], ground(s + 0.35, 1.75, s + 1.05, 2.45) + block(s + 0.35, 1.75, s + 1.05, 2.45, 0.05, 1, CASE) + block(s + 0.3, 1.7, s + 1.1, 2.5, 1, 1.12, METAL));
  /* Real inventories need an asset number; here it is simulated. */
  return { width, beds, items: items.map((item, i) => ({ ...item, id: i, code: `SIM-${room}-${String(i + 1).padStart(2, "0")}`, checked: (parseInt(room) * 7 + i * 5) % 28 + 1 })) };
}

const tiles = (x0, y0, x1, y1, step) => { let d = ""; const go = (a, b) => { d += `M${at(...a).join()}L${at(...b).join()}`; };
  for (let x = x0 + step; x < x1 - 0.1; x += step) go([x, y0], [x, y1]); for (let y = y0 + step; y < y1 - 0.1; y += step) go([x0, y], [x1, y]);
  return `<path d="${d}" stroke="var(--tile)" stroke-width=".7" fill="none"/>`; };

function drawRoom(area, room) {
  const D = DEPTH, beds = bedsOf(area).filter((b) => b.room === room).length, W = roomWidth(beds);
  look({ x: W / 2, y: D / 2, tilt: 40, far: W * 3 });
  shadows = [];
  const { items } = roomItems(area, room), dark = shadows.join(""); shadows = null;
  const pane = (y0, y1) => rightFace(y0, y1, 0.02, 1.5, 3.6, "url(#r-sky)") + rightFace(y0, y1, 0.03, 1.5, 3.6, "#fff1");
  const shell = `<g filter="url(#r-soft)">${top_(-0.8, -0.4, W + 0.8, D + 0.9, -0.4, "var(--shade)")}</g>` + block(-0.25, -0.25, W + 0.25, D + 0.25, -0.4, 0, ["var(--floor-top)", "url(#r-front)", "none"]) + tiles(0, 0, W, D, 1)
    + leftFace(0, W, 0, 0, WALL, "url(#r-back)") + rightFace(0, D + 0.25, 0, 0, WALL, "url(#r-side)") + rightFace(0, D + 0.25, W, 0, WALL, "url(#r-side)")
    + leftFace(0, W, 0.01, 0, 0.22, "var(--skirt)") + rightFace(0, D, 0.01, 0, 0.22, "var(--skirt)") + rightFace(0, D, W - 0.01, 0, 0.22, "var(--skirt)") + leftFace(0, W, 0.01, 1.5, 1.6, "var(--band)")
    + top_(-0.25, -0.25, W + 0.25, 0, WALL, "var(--cap)") + top_(-0.25, 0, 0, D + 0.25, WALL, "var(--cap)") + top_(W, 0, W + 0.25, D + 0.25, WALL, "var(--cap)")
    + rightFace(0.9, 4.5, 0.01, 1.4, 3.7, "var(--cap)") + pane(1, 2.65) + pane(2.75, 4.4) + block(0, 0.9, 0.2, 4.5, 1.3, 1.42, SHEET)
    + shape([[0.6, 1.2, 0.02], [0.6, 4.4, 0.02], [4.6, 5.6, 0.02], [4.6, 2.4, 0.02]], "var(--ray)")
    + `<g filter="url(#r-soft)">${top_(0.1, 0.05, W - 0.1, 0.6, 0.01, "var(--warm)")}</g><g filter="url(#r-near)">${dark}</g>`;
  /* The wall towards the corridor is cut low, with a gap for the door. */
  const door = W - 2.9, low = ["var(--cap)", "url(#r-front)", "none"];
  const front = block(0, D, door, D + 0.25, 0, 0.45, low) + block(door + 1.9, D, W, D + 0.25, 0, 0.45, low) + leftFace(-0.25, 0, D + 0.25, -0.4, WALL, "url(#r-front)") + leftFace(W, W + 0.25, D + 0.25, -0.4, WALL, "url(#r-front)");
  items.forEach((item) => { item.point = at(...item.anchor); });
  const corners = [at(-0.25, D + 0.25, WALL), at(W + 0.25, D + 0.25, WALL), at(0, -0.25, WALL), at(0, D + 0.9, -0.4)];
  const x0 = corners[0][0] - 8, x1 = corners[1][0] + 8, y0 = Math.min(corners[0][1], corners[2][1]) - 8, y1 = corners[3][1] + 6;
  return { items, box: [x0, y0, x1 - x0, y1 - y0], svg: shell + items.map((item) => `<g class="item" data-item="${item.id}">${item.svg}</g>`).join("") + front };
}

/* ---------- The floor seen from the front: one building, every area with its corridor. ---------- */
const ROOM = 5.2, HALL = 3.7, BLOCK = ROOM * 2 + HALL, BACK = 2.5, LOW = 1.35;
/* A person of the team, only as scenery: plain shapes, no face. */
function drawPerson(x, y, clothes) {
  const [cx, feet] = at(x, y), [, crown] = at(x, y, 3.3), h = feet - crown, w = h * 0.17;
  return spot(x, y, h * 0.2) + `<path d="M${cx - w * 0.55} ${feet}v${-h * 0.42}h${w * 1.1}v${h * 0.42}h${-w * 0.45}v${-h * 0.3}h${-w * 0.2}v${h * 0.3}z" fill="color-mix(in srgb, ${clothes} 70%, #0b1420)"/>
    <rect x="${cx - w}" y="${crown + h * 0.24}" width="${w * 2}" height="${h * 0.4}" rx="${w * 0.7}" fill="${clothes}"/><rect x="${cx - w * 0.3}" y="${crown + h * 0.25}" width="${w * 0.6}" height="${h * 0.36}" fill="#fff5"/>
    <circle cx="${cx}" cy="${crown + h * 0.13}" r="${h * 0.1}" fill="var(--person)"/><path d="M${cx - h * 0.1} ${crown + h * 0.13}a${h * 0.1} ${h * 0.1} 0 0 1 ${h * 0.2} 0q${-h * 0.1} ${-h * 0.07} ${-h * 0.2} 0z" fill="var(--hair)"/>`;
}
function drawPlant(x, y, size = 1) {
  const [cx, cy] = at(x, y, 0.8 * size), r = (cy - at(x, y, 2.6 * size)[1]);
  const leaf = (angle, length, fill) => { const a = angle * Math.PI / 180, tx = cx + Math.sin(a) * r * length, ty = cy - Math.cos(a) * r * length, nx = Math.cos(a) * r * 0.16, ny = Math.sin(a) * r * 0.16, mx = (cx + tx) / 2, my = (cy + ty) / 2;
    return `<path d="M${cx.toFixed(1)} ${cy.toFixed(1)}Q${(mx - nx).toFixed(1)} ${(my - ny).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}Q${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}z" fill="${fill}"/>`; };
  const s = 0.36 * size;
  return ground(x - s, y - s, x + s, y + s) + block(x - s, y - s, x + s, y + s, 0, 0.85 * size, CASE) + [[-78, 0.8], [78, 0.8], [-52, 1], [52, 1]].map(([a, l]) => leaf(a, l, "var(--plant)")).join("") + [[-28, 1.05], [28, 1.05], [0, 1.15], [-64, 0.6], [64, 0.6], [14, 0.75], [-14, 0.75]].map(([a, l]) => leaf(a, l, "var(--plant-lit)")).join("");
}
function drawStation(x, y) {
  const screen = (a) => block(a, y + 0.32, a + 0.75, y + 0.42, 1.25, 1.85, CASE) + leftFace(a + 0.05, a + 0.7, y + 0.43, 1.3, 1.8, "url(#r-screen)");
  return drawPerson(x + 1.2, y - 0.25, "var(--scrub)") + drawPerson(x + 2.9, y - 0.25, "var(--coat)") + ground(x, y, x + 4.2, y + 0.95) + block(x, y, x + 4.2, y + 0.95, 0, 1.2, CASE)
    + leftFace(x + 0.1, x + 4.1, y + 0.96, 0.18, 0.85, "var(--front)") + leftFace(x + 0.1, x + 4.1, y + 0.96, 0.06, 0.14, "var(--warm)") + top_(x + 0.08, y + 0.08, x + 4.12, y + 0.87, 1.21, "#fff3") + screen(x + 0.45) + screen(x + 2.1) + block(x + 3.4, y + 0.3, x + 3.7, y + 0.6, 1.2, 1.5, SHEET);
}
const drawBench = (x, y) => ground(x, y, x + 2.4, y + 0.8) + block(x, y, x + 2.4, y + 0.18, 0.2, 1.2, material("chair")) + block(x, y + 0.18, x + 2.4, y + 0.8, 0.25, 0.62, material("chair")) + [0.8, 1.6].map((p) => top_(x + p - 0.02, y + 0.18, x + p + 0.02, y + 0.8, 0.63, "#0003")).join("");

/* What is around every building: floor plate, side walls, the front with lit windows, and plants on the pavement. */
function outside(L, END) {
  const side = (x0, x1, inner) => top_(x0, -0.3, x1, END + 0.3, BACK, "var(--cap)") + shape([[inner, 0, 0], [inner, END, 0], [inner, END, BACK], [inner, 0, BACK]], "url(#r-side)");
  const windows = Array.from({ length: Math.floor((L - 2) / 3) }, (_, i) => { const x = 1 + i * ((L - 2) / Math.floor((L - 2) / 3)); return leftFace(x + 0.2, x + 2.5, END + 0.31, 0.3, 1.1, "var(--lit)") + leftFace(x + 1.32, x + 1.38, END + 0.32, 0.3, 1.1, "var(--cap)"); }).join("");
  const front = block(-0.3, END, L + 0.3, END + 0.3, -0.5, LOW, ["var(--cap)", "url(#r-front)", "none"]) + windows + leftFace(-0.3, 0, END + 0.3, LOW, BACK, "url(#r-front)") + leftFace(L, L + 0.3, END + 0.3, LOW, BACK, "url(#r-front)")
    + Array.from({ length: 6 }, (_, i) => drawPlant(0.6 + i * (L - 1.2) / 5, END + 1, 0.8)).join("");
  const corners = [at(-0.9, END + 1.5, -0.45), at(L + 0.9, END + 1.5, -0.45), at(-0.3, -0.3, BACK), at(L + 0.3, -0.3, BACK)];
  const x0 = Math.min(...corners.map((c) => c[0])) - 4, x1 = Math.max(...corners.map((c) => c[0])) + 4, y0 = corners[2][1] - 8, y1 = corners[0][1] + 8;
  return { front, box: [x0, y0, x1 - x0, y1 - y0], walls: top_(-0.3, -0.3, L + 0.3, 0, BACK, "var(--cap)") + side(-0.3, 0, 0) + side(L, L + 0.3, L),
    base: `<g filter="url(#r-soft)">${top_(-1.2, -0.6, L + 1.2, END + 1.7, -0.5, "var(--shade)")}</g>${top_(-0.9, -0.3, L + 0.9, END + 1.5, -0.45, "var(--pavement)")}${top_(0, 0, L, END, 0, "var(--floor-top)")}` };
}

function drawWard(areas, { selected, state }) {
  const beds = [], rooms = [], labels = [], size = (n) => n === 1 ? 4.6 : 6.8;
  const widths = (area, side) => Object.entries(area[side]).map(([room, codes]) => [room, size(codes.length)]);
  const total = (list) => list.reduce((n, [, w]) => n + w, 0);
  const L = Math.max(...areas.flatMap((a) => [total(widths(a, "left")), total(widths(a, "right"))])), END = areas.length * BLOCK, middle = L / 2;
  look({ x: middle, y: END / 2, tilt: 53, far: Math.max(L, END) * 4.6 });
  const paint = ["var(--cap)", "url(#r-back)", "var(--part-right)"], floors = [], glow = [];
  shadows = [];
  const warm = (x0, y0, x1, y1) => glow.push(top_(x0, y0, x1, y1, 0.01, "var(--warm)"));
  /* Everything that stands in one row of rooms is painted from the outside to the middle, because tall things lean outwards. */
  const row = (area, index, side, y) => {
    const list = widths(area, side), scale = L / total(list), back = side === "left", all = bedsOf(area), standing = []; let x = 0, walls = "", hall = "";
    list.forEach(([room, width], r) => {
      const w = width * scale, x1 = x + w, mine = all.filter((b) => b.room === room), step = (w - 0.6) / mine.length, door = back ? x + w / 2 : x1 - 1;
      floors.push(`<g class="enter" data-room="${room}">${top_(x, y, x1, y + ROOM, 0.005, "var(--floor-top)")}${tiles(x, y, x1, y + ROOM, 1.3)}</g>`);
      if (back && index === 0) { walls += leftFace(x + 0.6, x1 - 0.6, y + 0.01, 0.95, 2.2, "var(--cap)") + leftFace(x + 0.7, door - 0.05, y + 0.02, 1.05, 2.1, "url(#r-sky)") + leftFace(door + 0.05, x1 - 0.7, y + 0.02, 1.05, 2.1, "url(#r-sky)");
        floors.push(shape([[x + 0.8, y + 0.2, 0.02], [x1 - 0.8, y + 0.2, 0.02], [x1 - 0.3, y + 3.4, 0.02], [x + 1.3, y + 3.4, 0.02]], "var(--ray)")); }
      mine.forEach((bed, i) => { const bx = x + 1 + i * step, off = state && state !== bed.state, low = !back || index > 0;
        const extra = area.name === "UTI" ? [bx + 2.15, drawStand(bx + 2.15, y + 0.75, 2.5) + (bx + 3.3 < x1 - (back ? 0 : 1.7) ? drawVentilator(bx + 2.5, y + 1.1, false) : "")] : [bx + 2.1, bx + 3 < x1 - 0.2 ? drawChair(bx + 1.95, y + 2.6, 1) : ""];
        const stand = [[bx - 0.4, drawNightstand(bx - 0.75, y + 0.25, 0.62)], [bx + 0.8, drawBed(bx, y + 0.3, 1.6, 3.5, bed)], extra].sort((a, b) => Math.abs(b[0] - middle) - Math.abs(a[0] - middle)).map(([, s]) => s).join("");
        const head = leftFace(bx - 0.6, bx + 2.3, y + 0.03, low ? 0.95 : 0.8, low ? 1.2 : 0.92, "var(--front)");
        standing.push([bx + 0.8, `${head}<g class="ward-bed ${off ? "faded" : ""} ${selected === bed.id ? "chosen" : ""}" data-pick="${bed.id}">${top_(bx - 0.2, y + 0.2, bx + 1.8, y + 4.05, 0.02, "var(--accent)", 'class="ring"')}${stand}</g>`]);
        beds.push({ bed, order: x + i * step, lane: index * 2 + (back ? 0 : 1), at: at(bx + 0.8, y + 2.6, 1.3) }); });
      if (r < list.length - 1) standing.push([x1, block(x1 - 0.09, y, x1 + 0.09, y + ROOM, 0, LOW, paint)]);
      const wallAt = back ? y + ROOM : y; // the corridor side, with a gap for the door
      hall += block(x, wallAt - 0.09, door - 0.65, wallAt + 0.09, 0, LOW, paint) + (door + 0.65 < x1 ? block(door + 0.65, wallAt - 0.09, x1, wallAt + 0.09, 0, LOW, paint) : "");
      warm(x + 0.1, back ? wallAt + 0.05 : wallAt - 0.5, x1 - 0.1, back ? wallAt + 0.5 : wallAt - 0.05);
      const cleaning = mine.some((b) => b.state === "cleaning");
      rooms.push({ room, at: at(x + 0.95, y, back && index === 0 ? BACK : LOW) });
      if (cleaning) hall += back ? "" : trolley(door - 2.6, wallAt - 1);
      if (cleaning && back) later.push(trolley(door + 1, wallAt + 0.3));
      x = x1;
    });
    const things = standing.sort((a, b) => Math.abs(b[0] - middle) - Math.abs(a[0] - middle)).map(([, s]) => s).join("");
    return { walls, things, hall };
  };
  /* A trolley waits at the door of a room being cleaned. */
  const trolley = (x, y) => ground(x, y, x + 1.2, y + 0.6) + block(x, y, x + 1.2, y + 0.6, 0.2, 0.85, CASE) + block(x + 0.1, y + 0.1, x + 0.55, y + 0.5, 0.85, 1.2, ["#67e8f9", "#22b8d3", "#0e8ba8"]) + line([[x + 0.95, y + 0.3, 0.85], [x + 1.05, y + 0.3, 2.2]], "var(--wood-top)", 2);
  let later = [], building = "";
  areas.forEach((area, index) => {
    const y = index * BLOCK, h0 = y + ROOM, h1 = h0 + HALL, free = bedsOf(area).filter((b) => b.state === "available").length;
    later = [];
    floors.push(top_(0, h0, L, h1, 0.006, "var(--hall)") + tiles(0, h0, L, h1, 1.85) + top_(0, h0 + HALL / 2 - 0.07, L, h0 + HALL / 2 + 0.07, 0.01, "var(--guide)"));
    const a = row(area, index, "left", y);
    building += leftFace(0, L, y, 0, index ? LOW : BACK, "url(#r-back)") + a.walls + leftFace(0, L, y + 0.01, 0, 0.16, "var(--skirt)") + a.things + a.hall + later.join("");
    /* In the corridor, from the back to the front. */
    building += drawPlant(0.7, h0 + 0.6, 0.85) + drawPlant(L - 0.7, h0 + 0.6, 0.85) + drawPerson(L * 0.3, h0 + 1.25, index ? "var(--coat)" : "var(--scrub)") + drawBench(L * 0.79, h0 + 0.35)
      + drawStation(middle - 2.1, h0 + 1.3) + drawPerson(L * 0.72, h0 + 2.4, index ? "var(--scrub)" : "var(--coat)");
    labels.push({ area: area.name, free, total: bedsOf(area).length, at: at(L * 0.145, h0 + HALL / 2, 0.2) });
    const b = row(area, index, "right", h1);
    building += b.hall + b.walls + b.things;
  });
  const shell = outside(L, END), dark = shadows.join(""); shadows = null;
  return { beds, rooms, labels, box: shell.box, svg: `${shell.base}${floors.join("")}<g filter="url(#r-soft)">${glow.join("")}</g><g filter="url(#r-near)">${dark}</g>${shell.walls}${building}${shell.front}` };
}
