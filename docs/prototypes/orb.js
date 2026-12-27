/* The AIDA sphere: bands of light that bend and drift inside a dark glass ball. Own drawing, computed point by point.
   One small image is computed for the whole page and copied to every canvas on the screen, so there is no library and no graphics card involved. */
const orb = (() => {
  const R = 0.8, canvases = new Set(), still = matchMedia("(prefers-reduced-motion: reduce)");
  /* [position across, width, light, how much of the length it covers, place along, tint] */
  const BANDS = [[-0.62, 0.1, 0.62, 0.5, -0.05, [0.05, 0.3, 1.15]], [-0.3, 0.075, 0.75, 0.42, -0.28, [0.75, 0.85, 1]], [-0.08, 0.055, 1.25, 0.42, -0.02, [1, 0.97, 0.9]], [0.12, 0.05, 0.4, 0.5, 0.05, [0.05, 0.15, 1]], [0.36, 0.15, 1.3, 0.66, 0.24, [1, 1, 0.98], 1.7], [0.58, 0.05, 0.75, 0.5, 0.3, [1.2, 0.85, 0.1]], [0.75, 0.13, 1.2, 0.5, 0.22, [1, 0.9, 0.98], 2.1], [-0.42, 0.2, 0.7, 0.2, 0.86, [1.2, 0.5, 0.12]], [0.3, 0.2, 0.6, 0.2, 0.82, [1.1, 0.45, 0.95]]];
  const SPLIT = [0.035, 0, -0.045]; // red, green and blue leave the glass at slightly different places
  /* Two sizes: a small image for the button, and a larger one only while a large sphere is on the screen.
     What does not change with time is computed once for each. */
  function sheet(size) {
    const source = document.createElement("canvas"), points = []; source.width = source.height = size;
    const ctx = source.getContext("2d"), image = ctx.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size * 2 - 1, y = (j + 0.5) / size * 2 - 1, d = Math.hypot(x, y) / R;
      if (d < 1.25) points.push({ at: (j * size + i) * 4, d, lens: 1.02 / Math.sqrt(1.25 - Math.min(d, 1) ** 2 * 0.55), across: (x * 0.94 + y * 0.34) / R, along: (y * 0.94 - x * 0.34) / R, x: x / R, y: y / R });
    }
    return { source, points, ctx, image, px: image.data };
  }
  const SMALL = sheet(68), LARGE = sheet(112);
  const TABLE = Float32Array.from({ length: 1025 }, (_, i) => i === 1024 ? 0 : Math.exp(-i / 128)), bell = (v) => TABLE[v >= 8 ? 1024 : (v * 128) | 0];
  const seen = (c) => c.isConnected && c.getClientRects().length > 0;
  function paint(time, energy) {
    const shown = [...canvases].filter(seen); if (!shown.length) return;
    const { source, points, ctx, image, px } = shown.some((c) => c.dataset.large) ? LARGE : SMALL;
    for (const p of points) {
      const { d, at } = p; let r = 0, g = 0, b = 0;
      if (d < 1) {
        const wave = Math.sin(p.along * 2.6 + time) * 0.055 * energy + Math.sin(p.along * 5.1 - time * 1.4) * 0.022 * energy;
        const u = p.across * p.lens + wave;
        for (let n = 0; n < BANDS.length; n++) {
          const [place, width, light, length, middle, tint, split = 1] = BANDS[n], v = (p.along - middle - Math.sin(time * 0.7 + n * 1.9) * 0.07 * energy) / length, power = light * bell(v * v * v * v + v * v * 0.35);
          if (power < 0.01) continue;
          const move = u - place - Math.sin(time * 0.8 + n * 2.3) * 0.03 * energy;
          const a = (move - SPLIT[0] * split) / width, c = (move - SPLIT[1]) / width, e = (move - SPLIT[2] * split) / width;
          r += tint[0] * power * bell(a * a); g += tint[1] * power * bell(c * c); b += tint[2] * power * bell(e * e);
        }
        /* The rim: warm below, blue above. */
        const rim = bell((1 - d) * (1 - d) * 90), low = Math.max(0, p.y * 0.8 + p.x * 0.25), high = Math.max(0, -p.y * 0.6 - p.x * 0.5), side = Math.max(0, p.x * 0.9 - Math.abs(p.y - 0.15) * 0.7);
        r += rim * (low * 1.05 + high * 0.16 + side * 0.2); g += rim * (low * 0.6 + high * 0.34 + side * 0.75); b += rim * (low * 0.22 + high * 0.72 + side * 0.6 + 0.12);
        r += 0.012; g += 0.018; b += 0.035;
      }
      const halo = bell(Math.max(0, d - 0.99) * 13) * (0.66 + 0.2 * Math.sin(time + p.x * 2)), edge = Math.min(1, Math.max(0, (1.0 - d) * 24)), teal = Math.max(0, p.x) * 0.35;
      px[at] = 255 * Math.min(1, r * edge + 0.07 * (1 - edge)); px[at + 1] = 255 * Math.min(1, g * edge + (0.3 + teal) * (1 - edge)); px[at + 2] = 255 * Math.min(1, b * edge + (0.85 - teal * 0.5) * (1 - edge));
      px[at + 3] = 255 * Math.max(edge, halo);
    }
    ctx.putImageData(image, 0, 0);
    for (const c of shown) { const to = c.getContext("2d"); to.clearRect(0, 0, c.width, c.height); to.imageSmoothingQuality = "high"; to.drawImage(source, 0, 0, c.width, c.height); }
  }
  let clock = 1.2, energy = 1, wanted = 1, last = 0, timer = 0, allowed = true;
  const moves = () => allowed && !still.matches && !document.hidden;
  function tick(now) {
    timer = 0;
    if (now - last > 58) { const step = Math.min(120, now - last) / 1000; last = now; energy += (wanted - energy) * 0.12; clock += step * (0.55 + energy * 0.35); paint(clock, energy); }
    if (moves()) timer = requestAnimationFrame(tick);
  }
  const wake = () => { if (!timer && moves()) timer = requestAnimationFrame(tick); };
  document.addEventListener("visibilitychange", wake); still.addEventListener("change", wake);
  return { paint,
    add(canvas, size) { canvas.width = canvas.height = size * Math.min(2, devicePixelRatio || 1); if (size > 100) canvas.dataset.large = "yes"; canvases.add(canvas); paint(clock, energy); wake(); },
    excite(on) { wanted = on ? 2.1 : 1; }, allow(on) { allowed = on; paint(clock, energy); wake(); }, redraw() { paint(clock, energy); } };
})();
