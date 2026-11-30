// @ts-ignore
import { describe, it, expect } from "bun:test";
import { groupBalanceSheetDetailLines } from "./groupBalanceSheetDetailLines";

describe("groupBalanceSheetDetailLines", () => {
  it("combines split lines of one entry into a single cent-exact row", () => {
    const out = groupBalanceSheetDetailLines([
      { journal_entry_id: "a", memo: "Erosion bond", debit: 2694.51, credit: 0 },
      { journal_entry_id: "a", memo: "Erosion bond", debit: 2694.5, credit: 0 },
      { journal_entry_id: "b", memo: "Oil tank", debit: 500, credit: 0 },
      { journal_entry_id: "b", memo: "Oil tank", debit: 500, credit: 0 },
    ]);
    expect(out.map((r) => r.debit)).toEqual([5389.01, 1000]);
  });
  it("keeps different descriptions and entries separate", () => {
    const out = groupBalanceSheetDetailLines([
      { journal_entry_id: "a", memo: "Bond", debit: 100, credit: 0 },
      { journal_entry_id: "a", memo: "Fee", debit: 5, credit: 0 },
      { journal_entry_id: "c", memo: "Bond", debit: 100, credit: 0 },
    ]);
    expect(out).toHaveLength(3);
  });
});
