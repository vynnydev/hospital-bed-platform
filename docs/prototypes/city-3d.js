/* The city in 3D: quiet blocks, and the units of the network in the colour of their situation. Own drawing, no map service. */
const CITY = { cols: 7, rows: 5, lot: 2.7, street: 1.5, spots: [[0, 3], [6, 0], [2, 4], [4, 0], [5, 4], [1, 1], [3, 4], [6, 2]] };
CITY.step = CITY.lot * 2 + CITY.street; CITY.w = CITY.cols * CITY.step - CITY.street; CITY.h = CITY.rows * CITY.step - CITY.street;
function drawCityMap(layer, chosen) {
  const { cols, rows, lot, street, step, w, h } = CITY, middle = w / 2, things = [], ground2 = [], tags = [];
  look({ x: middle, y: h / 2, tilt: 47, far: 118 });
  shadows = [];
  let seed = 41; const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const tree = (x, y, s = 1) => { const [cx, cy] = at(x, y, 1.1 * s); spot(x + 0.2, y, 7 * s); return line([[x, y, 0], [x, y, 0.9 * s]], "var(--wood-right)", 2) + `<circle cx="${cx}" cy="${cy}" r="${9 * s}" fill="var(--plant)"/><circle cx="${cx - 2.5 * s}" cy="${cy - 2.5 * s}" r="${5.5 * s}" fill="var(--plant-lit)"/>`; };
  const cast3 = (x0, y0, x1, y1, height) => cast(shape([[x0, y0, 0], [x1, y0, 0], [x1 + height * 0.42, y0 + height * 0.16, 0], [x1 + height * 0.42, y1 + height * 0.16, 0], [x1, y1, 0], [x0, y1, 0]], "var(--shade)"));
  const units = Object.fromEntries(UNITS.map((u) => [u.block.join(), u]));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * step, y = r * step, unit = units[`${c},${r}`], lake = (c === 6 && r === 1), park = (c === 1 && r === 2) || (c === 5 && r === 3) || (c === 4 && r === 1 && !unit);
    ground2.push(top_(x - 0.25, y - 0.25, x + lot * 2 + 0.25, y + lot * 2 + 0.25, 0, lake && !unit ? "var(--water)" : park && !unit ? "var(--green)" : "var(--plot)"));
    const dice = Array.from({ length: 16 }, random); // the same city, whatever stands in the block
    if (unit) {
      const s = situation(unit, layer), colour = `var(${s.colour})`, clinic = unit.type === "clinic", floors = clinic ? 2 : unit.floors.length, height = clinic ? 2.4 : 2.2 + floors * 1.25;
      const [x0, y0, x1, y1] = clinic ? [x + 0.7, y + 0.8, x + 4.7, y + 4.4] : [x + 0.35, y + 0.35, x + 5.05, y + 4.9];
      const paint = [`color-mix(in srgb, ${colour} 78%, #fff)`, `color-mix(in srgb, ${colour} 92%, #0b1420)`, `color-mix(in srgb, ${colour} 66%, #0b1420)`];
      cast3(x0, y0, x1, y1, height);
      let art = `<g class="ring3">${top_(x - 0.6, y - 0.6, x + lot * 2 + 0.6, y + lot * 2 + 0.6, 0.02, "var(--accent)")}${top_(x - 0.25, y - 0.25, x + lot * 2 + 0.25, y + lot * 2 + 0.25, 0.03, "var(--plot)")}</g>` + block(x0, y0, x1, y1, 0, height, paint);
      const cells = clinic ? 5 : 7, gap = (x1 - x0 - 0.5) / cells;
      for (let f = 0; f < floors; f++) for (let i = 0; i < cells; i++) if (!(f === 0 && i === Math.floor(cells / 2))) art += leftFace(x0 + 0.3 + i * gap, x0 + 0.3 + (i + 0.62) * gap, y1 + 0.01, 0.6 + f * (height - 0.5) / floors, 0.6 + f * (height - 0.5) / floors + 0.55, "#ffffff8c");
      const door = x0 + 0.3 + Math.floor(cells / 2) * gap; art += leftFace(door - 0.05, door + gap * 0.7, y1 + 0.02, 0, 1, "#ffffffe0");
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, z = height + 0.02; // a cross on the roof, so the kind does not depend on colour
      art += clinic ? top_(cx - 0.9, cy - 0.28, cx + 0.9, cy + 0.28, z, "#fff") + top_(cx - 0.28, cy - 0.9, cx + 0.28, cy + 0.9, z, "#fff") : block(cx - 1.6, cy - 1.5, cx + 1.6, cy + 1.5, height, height + 0.5, ["#ffffff", "#dfe8f1", "#b5c4d4"]) + top_(cx - 1, cy - 0.3, cx + 1, cy + 0.3, height + 0.52, colour) + top_(cx - 0.3, cy - 1, cx + 0.3, cy + 1, height + 0.52, colour);
      things.push([y1, Math.abs(cx - middle), `<g class="place ${chosen === unit.id ? "on" : ""}" data-unit="${unit.id}">${art}</g>`]);
      tags.push({ unit, s, at: at(cx, cy, height + 1.5), base: at(cx, cy, 0) });
      continue;
    }
    if (lake) continue;
    if (park) { for (let i = 0; i < 7; i++) { const tx = x + 0.5 + dice[i] * 4.4, ty = y + 0.5 + dice[i + 7] * 4.4; things.push([ty, Math.abs(tx - middle), tree(tx, ty, 0.9 + dice[i] * 0.5)]); } continue; }
    for (let i = 0; i < 4; i++) {
      if (dice[i] < 0.1) continue;
      const bx = x + (i % 2) * lot + 0.22 + dice[i + 4] * 0.4, by = y + (i >> 1) * lot + 0.22 + dice[i + 8] * 0.4, bw = 1.5 + dice[i + 8] * 0.5, bd = 1.5 + dice[i + 4] * 0.5, height = 0.8 + dice[i + 12] ** 2 * 4.2;
      cast3(bx, by, bx + bw, by + bd, height);
      things.push([by + bd, Math.abs(bx + bw / 2 - middle), block(bx, by, bx + bw, by + bd, 0, height, ["var(--home-top)", "var(--home-left)", "var(--home-right)"]) + (dice[i] > 0.6 ? block(bx + 0.4, by + 0.4, bx + 0.9, by + 0.9, height, height + 0.3, ["var(--home-top)", "var(--home-left)", "var(--home-right)"]) : "")]);
    }
    if (dice[3] > 0.55) things.push([y + lot * 2 + 0.5, Math.abs(x - middle), tree(x + 0.6, y + lot * 2 + 0.5, 0.7) + tree(x + 3.4, y + lot * 2 + 0.5, 0.75)]);
  }
  const dashes = []; for (let r = 1; r < rows; r++) dashes.push(line([[0, r * step - street / 2, 0.01], [w, r * step - street / 2, 0.01]], "var(--lane)", 1.2)); for (let c = 1; c < cols; c++) dashes.push(line([[c * step - street / 2, 0, 0.01], [c * step - street / 2, h, 0.01]], "var(--lane)", 1.2));
  const dark = shadows.join(""); shadows = null;
  /* Row by row from the back, and in each row from the sides to the middle. */
  things.sort((a, b) => Math.round(a[0] / 0.9) - Math.round(b[0] / 0.9) || b[1] - a[1]);
  const p = at(-1, -1), q = at(w + 1, h + 1), l = at(-1, h + 1), box = [l[0], p[1] - 92, q[0] - l[0], q[1] - p[1] + 100];
  return { box, tags, svg: `${top_(-8, -14, w + 8, h + 8, -0.02, "var(--road)")}<g class="lanes">${dashes.join("")}</g>${ground2.join("")}<g filter="url(#r-near)">${dark}</g>${things.map((t) => t[2]).join("")}` };
}
