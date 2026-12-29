// @ts-ignore - bun's built-in test runner
import { describe, expect, it } from "bun:test";
import { compareCostCodes, compareCostCodeStrings } from "./costCodeSort";

describe("account and cost code sorting", () => {
  it("places a parent code before its dotted subaccounts", () => {
    expect(compareCostCodeStrings("1015", "1015.1")).toBeLessThan(0);
    expect(compareCostCodeStrings("2150", "2150.01")).toBeLessThan(0);
    expect(compareCostCodeStrings("2905.2", "2905")).toBeGreaterThan(0);
  });

  it("keeps parent groups together in numeric order", () => {
    const accounts = [
      { code: "1020.1" },
      { code: "1015.2" },
      { code: "1020" },
      { code: "1015" },
      { code: "1015.1" },
    ];

    expect(accounts.sort(compareCostCodes).map((account) => account.code)).toEqual([
      "1015",
      "1015.1",
      "1015.2",
      "1020",
      "1020.1",
    ]);
  });
});
