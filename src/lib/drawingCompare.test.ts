// @ts-ignore
import { expect, test } from "bun:test";
import { diffInk, isSameDrawing, classifyDrawing, sameShape, REMOVED_RGB, ADDED_RGB } from "./drawingCompare";

const W = 40, H = 30;
/** White page with black horizontal lines at the given rows (optionally only part of the width). */
function page(lines: { y: number; from?: number; to?: number }[]) {
  const px = new Uint8ClampedArray(W * H * 4).fill(255);
  for (const { y, from = 0, to = W } of lines) for (let x = from; x < to; x++) {
    const j = (y * W + x) * 4; px[j] = 0; px[j + 1] = 0; px[j + 2] = 0;
  }
  return px;
}
const at = (o: Uint8ClampedArray, x: number, y: number) => [o[(y * W + x) * 4], o[(y * W + x) * 4 + 1], o[(y * W + x) * 4 + 2]];

test("re-uploading the same drawing is detected as unchanged", () => {
  const d = diffInk(page([{ y: 5 }, { y: 20 }]), page([{ y: 5 }, { y: 20 }]), W, H);
  expect(d.changed).toBe(0);
  expect(isSameDrawing(d)).toBe(true);
});

test("a one-pixel shift from re-saving is not reported as a change", () => {
  const d = diffInk(page([{ y: 5 }]), page([{ y: 6 }]), W, H);
  expect(isSameDrawing(d)).toBe(true);
});

test("added linework is a change and is painted in the added colour", () => {
  const d = diffInk(page([{ y: 5 }]), page([{ y: 5 }, { y: 20 }]), W, H);
  expect(d.changed).toBe(W);
  expect(isSameDrawing(d)).toBe(false);
  expect(at(d.overlay, 10, 20)).toEqual(ADDED_RGB);
});

test("removed linework is painted in the removed colour", () => {
  const d = diffInk(page([{ y: 5 }, { y: 20 }]), page([{ y: 5 }]), W, H);
  expect(isSameDrawing(d)).toBe(false);
  expect(at(d.overlay, 10, 20)).toEqual(REMOVED_RGB);
});

test("a small revision is never treated as a duplicate", () => {
  const d = diffInk(page([{ y: 5 }]), page([{ y: 5 }, { y: 20, from: 3, to: 17 }]), W, H);
  expect(d.changed).toBe(14);
  expect(isSameDrawing(d)).toBe(false);
});

test("a revision is a change, an unrelated drawing is a different drawing", () => {
  const sheet = page([{ y: 3 }, { y: 8 }, { y: 13 }, { y: 18 }, { y: 23 }]);
  expect(classifyDrawing(diffInk(sheet, sheet, W, H))).toBe("same");
  expect(classifyDrawing(diffInk(sheet, page([{ y: 3 }, { y: 8 }, { y: 13 }, { y: 18 }, { y: 23 }, { y: 27 }]), W, H))).toBe("changed");
  expect(classifyDrawing(diffInk(sheet, page([{ y: 5 }, { y: 11 }, { y: 16 }, { y: 21 }, { y: 26 }]), W, H))).toBe("different");
});

test("pages with a different shape are different drawings", () => {
  expect(sameShape(1600, 1200, 1600, 1195)).toBe(true);
  expect(sameShape(1600, 1200, 1600, 1035)).toBe(false);
});
