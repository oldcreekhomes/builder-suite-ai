// @ts-ignore
import { describe, it, expect } from "bun:test";
import {
  collapseAccountHierarchy,
  flattenAccountHierarchy,
  flattenAccountHierarchyWithTotals,
} from "./accountHierarchy";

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

describe("flattenAccountHierarchyWithTotals", () => {
  it("rolls sub-account balances into parent rows while keeping sub-accounts visible", () => {
    const rows = flattenAccountHierarchyWithTotals([
      { ...parent, balance: 0 },
      { ...child, id: "c1", balance: 400000.1 },
      { ...child, id: "c2", balance: 85123.25 },
      { ...child, id: "solo", parent_id: "off", balance: 700 },
    ]);
    expect(rows.map((a) => [a.id, a._depth, a.balance])).toEqual([
      ["p", 0, 485123.35],
      ["c1", 1, 400000.1],
      ["c2", 1, 85123.25],
      ["solo", 0, 700],
    ]);
  });

  it("includes any direct balance on a parent row in its group total", () => {
    const rows = flattenAccountHierarchyWithTotals([
      { ...parent, balance: 2724.89 },
      { ...child, id: "c1", balance: 7674.22 },
      { ...child, id: "c2", balance: 69062.91 },
    ]);
    expect(rows.map((a) => [a.id, a._depth, a.balance])).toEqual([
      ["p", 0, 79462.02],
      ["c1", 1, 7674.22],
      ["c2", 1, 69062.91],
    ]);
  });
});
