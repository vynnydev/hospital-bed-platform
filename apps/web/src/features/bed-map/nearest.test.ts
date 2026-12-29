import { expect, test } from "vitest";

import { type ArrowKey, nearest } from "./nearest";

// 0 1 2
// 3 4
const boxes = [
  [0, 0],
  [100, 0],
  [200, 0],
  [0, 100],
  [100, 100],
].map(([x = 0, y = 0]) => ({ x, y, width: 80, height: 80 }));

test.each<[number, ArrowKey, number]>([
  [0, "ArrowRight", 1],
  [2, "ArrowLeft", 1],
  [1, "ArrowDown", 4],
  [3, "ArrowUp", 0],
  [2, "ArrowDown", 4],
  [0, "ArrowLeft", -1],
  [4, "ArrowDown", -1],
])("from bed %i, %s goes to %i", (from, key, to) => {
  expect(nearest(boxes, from, key)).toBe(to);
});
