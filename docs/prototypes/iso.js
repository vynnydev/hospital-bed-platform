/* Isometric drawing with plain SVG, shared by the hospital and the rooms. z goes up; one unit is 18 px.
   The sun is on the left, so left walls are lit and shadows fall to the right. */
const U = 18;
/* The camera. Without one, the view is isometric, as in the hospital. look() gives a real perspective, seen from the front and from above. */
let camera = null;
function look({ x, y, tilt, far }) { const a = tilt * Math.PI / 180; camera = { x, y, far, sin: Math.sin(a), cos: Math.cos(a) }; }
const at = (x, y, z = 0) => {
  if (!camera) return [+((x - y) * 0.866 * U).toFixed(1), +((x + y) * 0.5 * U - z * U).toFixed(1)];
  const dx = x - camera.x, dy = y - camera.y, zoom = U * camera.far / (camera.far - dy * camera.cos - z * camera.sin);
  return [+(dx * zoom).toFixed(1), +((dy * camera.sin - z * camera.cos) * zoom).toFixed(1)];
};
const shape = (points, fill, extra = "") => `<polygon points="${points.map((p) => at(...p).join()).join(" ")}" fill="${fill}" ${extra}/>`;
const top_ = (x0, y0, x1, y1, z, fill, extra) => shape([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], fill, extra);
const leftFace = (x0, x1, y, z0, z1, fill, extra) => shape([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], fill, extra);
const rightFace = (y0, y1, x, z0, z1, fill, extra) => shape([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], fill, extra);
/* The side the camera can see: always the right one in the isometric view; the one that faces the middle in perspective. */
const sideFace = (x0, x1, y0, y1, z0, z1, fill, extra) => !camera || x1 < camera.x ? rightFace(y0, y1, x1, z0, z1, fill, extra) : x0 > camera.x ? rightFace(y0, y1, x0, z0, z1, fill, extra) : "";
const block = (x0, y0, x1, y1, z0, z1, [a, b, c]) => sideFace(x0, x1, y0, y1, z0, z1, c) + leftFace(x0, x1, y1, z0, z1, b) + top_(x0, y0, x1, y1, z1, a);
const material = (name) => [`var(--${name}-top)`, `var(--${name}-left)`, `var(--${name}-right)`];
const shadow = (x0, y0, x1, y1, height) => { const dx = height * 0.32, dy = height * -0.12;
  return shape([[x0, y0], [x0, y1], [x1, y1], [x1 + dx, y1 + dy], [x1 + dx, y0 + dy], [x0 + dx, y0 + dy]], "var(--shade)"); };
