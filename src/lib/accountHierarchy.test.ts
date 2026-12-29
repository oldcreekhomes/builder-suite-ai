// @ts-ignore
import { describe, it, expect } from "bun:test";
import { collapseAccountHierarchy, flattenAccountHierarchy } from "./accountHierarchy";

const parent = { id: "p", code: "1710", name: "Investments", type: "asset", parent_id: null };
const child = { id: "c", code: "1710.18", name: "Longview", type: "asset", parent_id: "p" };

describe("flattenAccountHierarchy", () => {
  it("keeps an account visible when its parent is turned off", () => {
    expect(flattenAccountHierarchy([child]).map((a) => [a.id, a._depth])).toEqual([["c", 0]]);
  });
  it("nests an account under a parent that is on", () => {
    expect(flattenAccountHierarchy([parent, child]).map((a) => [a.id, a._depth])).toEqual([["p", 0], ["c", 1]]);
  });
});

describe("collapseAccountHierarchy", () => {
  it("shows only main accounts, with sub-account balances rolled in", () => {
    const rows = collapseAccountHierarchy([
      { ...parent, balance: 10.1 },
      { ...child, balance: 20.2 },
      { ...child, id: "c2", balance: -0.3 },
      { ...child, id: "solo", parent_id: "off", balance: 5 },
    ]);
    expect(rows.map((a) => [a.id, a.balance])).toEqual([["p", 30], ["solo", 5]]);
  });
});
