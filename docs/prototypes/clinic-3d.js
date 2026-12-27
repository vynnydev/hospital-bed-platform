/* The clinic in 3D: one room for each module. Uses the camera of iso.js and the furniture of rooms.js. */
const DEVICE = ["#33475f", "#22344a", "#152334"], GLASS_SCREEN = "url(#r-screen)";
/* A circle that faces the reader, at depth y. */
const disc = (x, y, z, r) => Array.from({ length: 28 }, (_, i) => [x + r * Math.cos(i / 14 * Math.PI), y, z + r * Math.sin(i / 14 * Math.PI)]);
const wallScreen = (x, y, w, z, h, inside = "") => leftFace(x - 0.08, x + w + 0.08, y + 0.02, z - 0.08, z + h + 0.08, "var(--case-left)") + leftFace(x, x + w, y + 0.03, z, z + h, GLASS_SCREEN) + inside;
const on = (x, y, z) => (points, colour, width = 1.6) => line(points.map(([a, b]) => [x + a, y + 0.04, z + b]), colour, width);
const bars = (x, y, z, w, values, colour) => values.map((v, i) => leftFace(x + i * w, x + i * w + w * 0.62, y + 0.04, z, z + v, colour)).join("");

function drawDesk(x, y, w = 2.6, person) {
  return (person ? drawPerson(x + w * 0.45, y - 0.3, person) : "") + ground(x, y, x + w, y + 0.95) + block(x, y, x + 0.12, y + 0.95, 0, 1.1, WOOD) + block(x + w - 0.12, y, x + w, y + 0.95, 0, 1.1, WOOD) + block(x + 0.12, y + 0.1, x + w - 0.12, y + 0.2, 0.4, 1.1, WOOD)
    + block(x, y, x + w, y + 0.95, 1.1, 1.2, WOOD) + block(x + w * 0.58, y + 0.25, x + w * 0.58 + 0.85, y + 0.35, 1.25, 1.9, CASE) + top_(x + 0.25, y + 0.4, x + 0.8, y + 0.8, 1.21, "#f8fafc");
}
function drawScanner(x, y) { // a tomography ring, with the table coming out of it
  const cx = x + 1.7, ring = (depth, r, fill) => shape(disc(cx, y + depth, 1.75, r), fill);
  return ground(x, y, x + 3.4, y + 4) + block(x + 0.5, y, x + 2.9, y + 0.9, 0, 0.7, METAL) + ring(0, 1.68, "var(--case-right)") + ring(0.45, 1.68, "var(--case-right)") + ring(0.9, 1.68, "var(--case-left)") + ring(0.91, 1.5, "var(--case-top)")
    + ring(0.92, 0.98, "#22b8d3") + ring(0.93, 0.9, "#152334") + leftFace(x + 0.55, x + 1, y + 0.94, 2.75, 2.95, "#4ade80")
    + block(cx - 0.35, y + 1.6, cx + 0.35, y + 3.4, 0.1, 0.95, METAL) + block(cx - 0.6, y + 0.9, cx + 0.6, y + 4, 0.95, 1.15, SHEET) + block(cx - 0.4, y + 1, cx + 0.4, y + 1.6, 1.15, 1.3, material("chair"));
}
function drawLab(x, y, w) {
  const tubes = ["#fb7185", "#fbbf24", "#a78bfa", "#fb7185", "#34d399", "#fb7185"];
  return ground(x, y, x + w, y + 1.1) + block(x, y, x + w, y + 1.1, 0, 1.15, CASE) + Array.from({ length: 3 }, (_, i) => leftFace(x + 0.15 + i * w / 3, x + (i + 1) * w / 3 - 0.1, y + 1.11, 0.2, 0.95, "#0001")).join("") + block(x - 0.05, y, x + w + 0.05, y + 1.15, 1.15, 1.25, METAL)
    + block(x + 0.3, y + 0.35, x + 1.9, y + 0.7, 1.25, 1.42, WOOD) + tubes.map((c, i) => block(x + 0.38 + i * 0.25, y + 0.45, x + 0.5 + i * 0.25, y + 0.57, 1.42, 1.95, [c, c, c])).join("")
    + block(x + 2.4, y + 0.3, x + 3.1, y + 0.8, 1.25, 1.35, DEVICE) + line([[x + 2.95, y + 0.4, 1.35], [x + 2.95, y + 0.4, 2.2], [x + 2.55, y + 0.5, 2.35]], "var(--case-top)", 5) + line([[x + 2.7, y + 0.5, 2.15], [x + 2.65, y + 0.5, 1.7]], "var(--metal-left)", 5)
    + (w > 4.4 ? block(x + 3.5, y + 0.2, x + 4.5, y + 0.95, 1.25, 1.85, CASE) + leftFace(x + 3.6, x + 4.1, y + 0.96, 1.45, 1.75, GLASS_SCREEN) : "");
}
function drawShelves(x, y, w, seed) {
  const colours = ["#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#e2e8f0"]; let boxes = "";
  for (let s = 0; s < 3; s++) for (let i = 0; i * 0.42 + 0.5 < w; i++) { const k = (i * 7 + s * 5 + seed) % 11; if (k < 9) { const c = colours[k % 6], h = 0.32 + k % 3 * 0.1; boxes += leftFace(x + 0.15 + i * 0.42, x + 0.48 + i * 0.42, y + 0.62, 0.35 + s * 0.8, 0.35 + s * 0.8 + h, c) + leftFace(x + 0.2 + i * 0.42, x + 0.43 + i * 0.42, y + 0.63, 0.43 + s * 0.8, 0.5 + s * 0.8, "#fffb"); } }
  return ground(x, y, x + w, y + 0.7) + block(x, y, x + w, y + 0.6, 0, 2.75, CASE) + leftFace(x + 0.08, x + w - 0.08, y + 0.61, 0.15, 2.65, "#0b142040") + boxes + [0, 1, 2].map((s) => block(x + 0.05, y + 0.6, x + w - 0.05, y + 0.7, 0.25 + s * 0.8, 0.34 + s * 0.8, METAL)).join("");
}
const drawRack = (x, y) => ground(x, y, x + 1.1, y + 1) + block(x, y, x + 1.1, y + 1, 0, 2.7, DEVICE) + Array.from({ length: 6 }, (_, i) => leftFace(x + 0.12, x + 0.98, y + 1.01, 0.25 + i * 0.4, 0.52 + i * 0.4, "#0b1420") + ["#4ade80", "#38bdf8", i % 3 ? "#4ade80" : "#fbbf24"].map((c, n) => leftFace(x + 0.2 + n * 0.16, x + 0.28 + n * 0.16, y + 1.02, 0.35 + i * 0.4, 0.43 + i * 0.4, c)).join("")).join("");
const drawKiosk = (x, y) => ground(x, y, x + 0.8, y + 0.5) + block(x + 0.25, y + 0.1, x + 0.55, y + 0.4, 0, 1.1, METAL) + block(x, y + 0.1, x + 0.8, y + 0.3, 1.1, 2.5, CASE) + leftFace(x + 0.07, x + 0.73, y + 0.31, 1.2, 2.42, GLASS_SCREEN) + leftFace(x + 0.17, x + 0.63, y + 0.32, 2.05, 2.25, "#22d3ee") + [1.75, 1.5].map((z) => leftFace(x + 0.17, x + 0.63, y + 0.32, z, z + 0.13, "#e2e8f0aa")).join("");
const drawSafe = (x, y) => ground(x, y, x + 1.2, y + 1) + block(x, y, x + 1.2, y + 1, 0, 1.5, DEVICE) + leftFace(x + 0.12, x + 1.08, y + 1.01, 0.12, 1.38, "#3d5472") + shape(disc(x + 0.6, y + 1.02, 0.78, 0.28), "var(--metal-top)") + shape(disc(x + 0.6, y + 1.03, 0.78, 0.17), "#22344a");

/* What stands in each room: [middle, drawing]. x and y are the back left corner; w is the width. */
const FURNITURE = {
  images: (x, y, w) => [[x + 2.6, drawScanner(x + 0.9, y + 0.35)], [x + w - 1.2, wallScreen(x + w - 2.3, y, 1.8, 1.25, 0.95, [0, 0.16, 0.32, 0.48].map((h) => on(x + w - 2.3, y, 1.25)([[0.35, 0.2 + h], [0.85, 0.28 + h], [0.9, 0.12 + h], [0.95, 0.28 + h], [1.45, 0.2 + h]], "#cbd5e1", 1.2)).join("")) + drawDesk(x + w - 2.5, y + 1.6, 2, "var(--coat)")]],
  lab: (x, y, w) => [[x + 2.9, drawLab(x + 0.6, y + 0.15, 4.8)], [x + w - 1.6, drawPerson(x + 3.2, y + 2.2, "var(--coat)") + block(x + w - 1.4, y + 0.2, x + w - 0.4, y + 1.1, 0, 2.4, CASE) + leftFace(x + w - 1.3, x + w - 0.5, y + 1.11, 0.9, 2.25, "#7dd3fc88")], [x + 2, drawDesk(x + 0.6, y + 3.3, 2.2)]],
  office: (x, y, w) => [[x + 1.4, block(x + 0.6, y + 0.4, x + 2.2, y + 3.6, 0.1, 0.8, WOOD) + ground(x + 0.6, y + 0.4, x + 2.2, y + 3.6) + block(x + 0.55, y + 0.35, x + 2.25, y + 3.65, 0.8, 1, material("chair")) + block(x + 0.75, y + 0.45, x + 2.05, y + 1.05, 1, 1.18, SHEET)], [x + 4.4, drawDesk(x + 3.2, y + 1.7, 2.7, "var(--coat)")], [x + 4.2, drawChair(x + 3.8, y + 3.4, 1)], [x + w - 0.7, drawPlant(x + w - 0.8, y + 0.8, 0.8)]],
  ai: (x, y, w) => { const nodes = [[0.3, 0.3], [0.3, 0.75], [0.3, 1.2], [1.2, 0.5], [1.2, 1], [2.1, 0.75]], wall = on(x + 0.8, y, 0.95);
    return [[x + 1, wallScreen(x + 0.8, y, 2.5, 0.9, 1.5, nodes.slice(0, 3).flatMap((a) => nodes.slice(3, 5).map((b) => wall([a, b], "#38bdf899", 1))).join("") + nodes.slice(3, 5).map((a) => wall([a, nodes[5]], "#38bdf899", 1)).join("") + nodes.map(([a, b]) => shape(disc(x + 0.8 + a, y + 0.05, 0.95 + b, 0.11), "#5eead4")).join(""))], [x + w - 0.9, drawRack(x + w - 1.5, y + 0.2)], [x + w - 2.1, drawRack(x + w - 2.7, y + 0.2)], [x + 2.2, drawDesk(x + 1, y + 2.4, 2.8, "var(--scrub)")]]; },
  chat: (x, y, w) => [[x + w / 2, wallScreen(x + 0.6, y, 1.9, 0.3, 0.95, leftFace(x + 0.75, x + 1.65, y + 0.04, 0.9, 1.1, "#5eead4") + leftFace(x + 1.35, x + 2.35, y + 0.04, 0.62, 0.82, "#e2e8f0") + leftFace(x + 0.75, x + 1.45, y + 0.04, 0.38, 0.54, "#5eead4")) + drawStation(x + 0.65, y + 1.9)], [x + w - 0.5, drawPlant(x + 0.5, y + 4.4, 0.7)]],
  patient: (x, y, w) => [[x + 1.6, drawBench(x + 0.5, y + 0.4)], [x + w - 1, drawKiosk(x + w - 1.4, y + 0.5)], [x + 1.5, drawBench(x + 0.5, y + 2.7)], [x + 3.5, drawPerson(x + 3.5, y + 2.3, "#c084fc")], [x + w - 0.8, drawPlant(x + w - 0.7, y + 3.9, 0.8)]],
  pharmacy: (x, y, w) => [[x + 1.5, drawShelves(x + 0.4, y + 0.1, 2.2, 3)], [x + w - 1.4, drawShelves(x + 2.8, y + 0.1, w - 3.2, 6)], [x + w / 2, drawDesk(x + 1.1, y + 2.8, 3, "var(--coat)")]],
  finance: (x, y, w) => [[x + 1.3, wallScreen(x + 0.6, y, 2, 0.3, 0.95, bars(x + 0.75, y, 0.4, 0.35, [0.25, 0.45, 0.35, 0.6, 0.72], "#38bdf8"))], [x + w - 0.9, drawSafe(x + w - 1.6, y + 0.3)], [x + 2.4, drawDesk(x + 1.2, y + 2, 2.6, "#7c93b5")]],
  settings: (x, y, w) => [[x + 1.3, wallScreen(x + 0.6, y, 2, 0.3, 0.95, [0.85, 0.55, 0.25].map((z, i) => leftFace(x + 0.75, x + 1.6, y + 0.04, 0.3 + z - 0.05, 0.3 + z + 0.05, "#e2e8f099") + leftFace(x + 1.95, x + 2.4, y + 0.04, 0.3 + z - 0.09, 0.3 + z + 0.09, i === 1 ? "#64748b" : "#5eead4")).join(""))], [x + w - 0.8, block(x + w - 1.5, y + 0.15, x + w - 0.4, y + 0.9, 0, 2.2, WOOD) + [0.7, 1.4].map((z) => leftFace(x + w - 1.45, x + w - 0.45, y + 0.91, z, z + 0.05, "#0004")).join("")], [x + 2.4, drawDesk(x + 1.2, y + 2, 2.6, "var(--scrub)")]],
};
const byDepth = (things, middle) => things.sort((a, b) => Math.abs(b[0] - middle) - Math.abs(a[0] - middle)).map(([, svg]) => svg).join("");
const CLINIC = [["images", "lab", "office", "ai"], ["chat", "patient", "pharmacy", "finance", "settings"]];

function drawClinic(chosen) {
  const L = 27.2, END = BLOCK, middle = L / 2, places = [], paint = ["var(--cap)", "url(#r-back)", "var(--part-right)"];
  look({ x: middle, y: END / 2, tilt: 50, far: L * 4.2 });
  shadows = [];
  const floors = [top_(0, ROOM, L, ROOM + HALL, 0.006, "var(--hall)"), tiles(0, ROOM, L, ROOM + HALL, 1.85), top_(0, ROOM + HALL / 2 - 0.07, L, ROOM + HALL / 2 + 0.07, 0.01, "var(--guide)")], glow = [];
  const drawRow = (ids, back) => { const y = back ? 0 : ROOM + HALL, w = L / ids.length; let walls = "", hall = ""; const things = [];
    ids.forEach((id, i) => { const x = i * w, x1 = x + w, door = x1 - 1.4, at_ = back ? ROOM : y;
      floors.push(`<g class="enter" data-room="${id}">${top_(x, y, x1, y + ROOM, 0.005, "var(--floor-top)")}${tiles(x, y, x1, y + ROOM, 1.3)}${top_(x + 0.12, y + 0.12, x1 - 0.12, y + ROOM - 0.12, 0.008, "var(--accent)", `class="ring ${chosen === id ? "shown" : ""}"`)}</g>`);
      if (back) walls += leftFace(x + 0.02, x1 - 0.02, 0.01, 0.72, 0.8, "var(--band)");
      things.push([x + w / 2, `<g class="unit3" data-room="${id}">${byDepth(FURNITURE[id](x, y, w), middle)}</g>`]);
      if (i < ids.length - 1) things.push([x1, block(x1 - 0.09, y, x1 + 0.09, y + ROOM, 0, LOW, paint)]);
      hall += block(x, at_ - 0.09, door - 0.65, at_ + 0.09, 0, LOW, paint) + block(door + 0.65, at_ - 0.09, x1, at_ + 0.09, 0, LOW, paint);
      glow.push(top_(x + 0.1, back ? at_ + 0.05 : at_ - 0.5, x1 - 0.1, back ? at_ + 0.5 : at_ - 0.05, 0.01, "var(--warm)"));
      places.push({ id, at: at(x + w / 2, y + 4.15, 0.3) }); });
    return walls + (back ? "" : hall) + byDepth(things, middle) + (back ? hall : ""); };
  const back = drawRow(CLINIC[0], true);
  const corridor = drawPlant(0.7, ROOM + 0.6, 0.85) + drawPlant(L - 0.7, ROOM + 0.6, 0.85) + drawPerson(L * 0.16, ROOM + 1.5, "#c084fc") + drawBench(L * 0.33, ROOM + 0.35) + drawPerson(L * 0.55, ROOM + 1.3, "var(--coat)") + drawPerson(L * 0.6, ROOM + 2.2, "var(--scrub)") + drawBench(L * 0.77, ROOM + 0.35);
  const front = drawRow(CLINIC[1], false), shell = outside(L, END), dark = shadows.join(""); shadows = null;
  return { places, box: shell.box, svg: `${shell.base}${floors.join("")}<g filter="url(#r-soft)">${glow.join("")}</g><g filter="url(#r-near)">${dark}</g>${shell.walls}${leftFace(0, L, 0, 0, BACK, "url(#r-back)")}${leftFace(0, L, 0.01, 0, 0.16, "var(--skirt)")}${back}${corridor}${front}${shell.front}` };
}

/* One room, close to the reader. */
function drawModule(id) {
  const back = CLINIC[0].includes(id), W = back ? 6.8 : 5.44, D = 5.4, H = 3.1;
  look({ x: W / 2, y: D / 2, tilt: 38, far: 24 });
  shadows = [];
  const things = byDepth(FURNITURE[id](0, 0, W), W / 2), dark = shadows.join(""); shadows = null;
  const svg = `<g filter="url(#r-soft)">${top_(-0.6, -0.3, W + 0.6, D + 0.6, -0.3, "var(--shade)")}</g>` + block(-0.18, -0.18, W + 0.18, D + 0.15, -0.3, 0, ["var(--floor-top)", "url(#r-front)", "none"]) + tiles(0, 0, W, D, 0.9) + `<g filter="url(#r-soft)">${top_(0.1, 0.05, W - 0.1, 0.6, 0.01, "var(--warm)")}</g><g filter="url(#r-near)">${dark}</g>`
    + leftFace(0, W, 0, 0, H, "url(#r-back)") + rightFace(0, D + 0.15, 0, 0, H, "url(#r-side)") + rightFace(0, D + 0.15, W, 0, H, "url(#r-side)") + leftFace(0, W, 0.01, 0, 0.16, "var(--skirt)")
    + top_(-0.18, -0.18, W + 0.18, 0, H, "var(--cap)") + top_(-0.18, 0, 0, D + 0.15, H, "var(--cap)") + top_(W, 0, W + 0.18, D + 0.15, H, "var(--cap)") + things
    + leftFace(-0.18, 0, D + 0.15, -0.3, H, "url(#r-front)") + leftFace(W, W + 0.18, D + 0.15, -0.3, H, "url(#r-front)");
  const a = at(-0.18, D + 0.15, H), b = at(W + 0.18, D + 0.15, H), top = Math.min(a[1], at(0, -0.18, H)[1]) - 6, low = at(0, D + 0.6, -0.3)[1] + 4;
  return { svg, box: [a[0] - 6, top, b[0] - a[0] + 12, low - top] };
}
