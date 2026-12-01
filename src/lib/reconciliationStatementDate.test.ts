// @ts-ignore - bun's built-in test runner
import { describe, it, expect } from "bun:test";
import { nextStatementDate, resolveInProgressStatementDate } from "./reconciliationStatementDate";

const ymd = (d: Date | null) => d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

describe("reconciliation statement date", () => {
  it("defaults to end of the month after last completed", () => {
    expect(ymd(nextStatementDate("2026-09-30"))).toBe("2026-10-31");
  });
  it("replaces an in-progress date that skips a month", () => {
    expect(ymd(resolveInProgressStatementDate("2026-11-30", "2026-09-30"))).toBe("2026-10-31");
  });
  it("keeps a correct in-progress date", () => {
    expect(ymd(resolveInProgressStatementDate("2026-10-31", "2026-09-30"))).toBe("2026-10-31");
  });
  it("keeps saved date when nothing completed yet", () => {
    expect(ymd(resolveInProgressStatementDate("2026-03-31", null))).toBe("2026-3-31");
  });
});
