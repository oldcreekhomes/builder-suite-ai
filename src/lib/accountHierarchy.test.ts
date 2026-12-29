// @ts-ignore
import { describe, it, expect } from "bun:test";
import { flattenAccountHierarchy } from "./accountHierarchy";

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
