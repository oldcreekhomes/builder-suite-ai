// @ts-ignore - bun's built-in test runner
import { describe, expect, it } from "bun:test";
import { getTransactionDescription } from "./transactionDescription";

describe("transaction description display", () => {
  it("shows Gas without attribution or previous descriptions", () => {
    expect(getTransactionDescription("Matt Gray | 12/18/2026: Gas\n\nFALCON FUEL FORT WASHINGTON MD")).toBe("Gas");
  });
  it("shows the newest edit after reopening", () => {
    expect(getTransactionDescription("Matt Gray | 12/19/2026: Fuel\n\nMatt Gray | 12/18/2026: Gas\n\nFALCON FUEL")).toBe("Fuel");
  });
  it("preserves plain descriptions including colons and multiline text", () => {
    expect(getTransactionDescription("CC: US Bank - 7423\n\nGas purchase")).toBe("CC: US Bank - 7423\n\nGas purchase");
    expect(getTransactionDescription(null)).toBe("");
  });
});