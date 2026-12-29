// @ts-ignore - bun's built-in test runner
import { describe, expect, it } from "bun:test";
import { formatUsdCurrency } from "./currency";

describe("USD report formatting", () => {
  it("never displays negative zero", () => {
    expect(formatUsdCurrency(-0)).toBe("$0.00");
    expect(formatUsdCurrency(-0.0001)).toBe("$0.00");
  });

  it("preserves genuine negative balances and cents", () => {
    expect(formatUsdCurrency(-31.68)).toBe("-$31.68");
    expect(formatUsdCurrency(120248.33)).toBe("$120,248.33");
  });
});
