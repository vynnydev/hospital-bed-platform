export const DIRECTIONS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
} as const;

export type ArrowKey = keyof typeof DIRECTIONS;

export type Box = Pick<DOMRect, "x" | "y" | "width" | "height">;

/**
 * Index of the closest box in the direction of the arrow, or -1 at the edge.
 * It uses the position on the screen because rooms move to another line on small screens.
 */
export function nearest(boxes: Box[], from: number, key: ArrowKey): number {
  const origin = boxes[from];
  if (!origin) return -1;
  const [dx, dy] = DIRECTIONS[key];
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((box, index) => {
    const x = box.x + box.width / 2 - (origin.x + origin.width / 2);
    const y = box.y + box.height / 2 - (origin.y + origin.height / 2);
    const ahead = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    // Being out of line weighs more than being far.
    const score = ahead + aside * 3;
    if (index !== from && ahead > 1 && score < bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}
