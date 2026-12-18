// @ts-ignore - bun's built-in test runner
import { describe, it, expect } from "bun:test";
import { parseCompleteFilterDate, isWithinAccountDateRange, isBeforeAccountDateRange } from "./accountDateFilter";

describe("live account date filters", () => {
  it("commits complete valid dates only", () => {
    expect(parseCompleteFilterDate("11/23/2026")?.getDate()).toBe(23);
    expect(parseCompleteFilterDate("1-2-2026")?.getMonth()).toBe(0);
    for (const value of ["", "11/23/202", "11/", "02/30/2026", "13/01/2026"]) {
      expect(parseCompleteFilterDate(value)).toBeUndefined();
    }
  });
  it("includes both chosen boundary dates without timezone shifts", () => {
    const from = new Date(2026, 10, 1);
    const to = new Date(2026, 10, 23);
    expect(isWithinAccountDateRange("2026-11-01", from, to)).toBe(true);
    expect(isWithinAccountDateRange("2026-11-23", from, to)).toBe(true);
    expect(isWithinAccountDateRange("2026-10-31", from, to)).toBe(false);
    expect(isWithinAccountDateRange("2026-11-24", from, to)).toBe(false);
  });
  it("clearing a boundary removes that restriction", () => {
    expect(isWithinAccountDateRange("2026-12-18", undefined, undefined)).toBe(true);
    expect(isWithinAccountDateRange("2026-11-01", undefined, new Date(2026, 10, 23))).toBe(true);
  });
  it("carries forward only dates strictly before From", () => {
    const from = new Date(2026, 10, 1);
    expect(isBeforeAccountDateRange("2026-10-31", from)).toBe(true);
    expect(isBeforeAccountDateRange("2026-11-01", from)).toBe(false);
  });
});