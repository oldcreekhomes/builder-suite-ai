// @ts-ignore
import { expect, test } from "bun:test";
import { bidLineAmounts, resolveBidAllocationMode } from "./bidAllocation";

test("the saved choice wins even when the amount no longer matches the bid", () => {
  expect(resolveBidAllocationMode("per-lot", 34600, 34600, 19)).toBe("per-lot");
  expect(resolveBidAllocationMode("full", 1821.05, 34600, 19)).toBe("full");
});

test("a line with no saved choice opens on the closest option", () => {
  expect(resolveBidAllocationMode(null, 1189.54, 34600, 19)).toBe("per-lot");
  expect(resolveBidAllocationMode(null, 1775, 1725, 19)).toBe("full");
});

test("one saved lot gets the per-lot amount shown in the window", () => {
  expect(bidLineAmounts(34600, 19, 1)).toEqual([1821.05]);
});

test("when every lot has a line, they add up to the bid", () => {
  expect(bidLineAmounts(100, 3, 3)).toEqual([33.33, 33.33, 33.34]);
});
