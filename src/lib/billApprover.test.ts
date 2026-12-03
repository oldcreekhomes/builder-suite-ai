// @ts-ignore
import { describe, it, expect } from "bun:test";
import { billApproverId } from "./billApprover";

const p = { accounting_manager: "am", construction_manager: "cm" };
describe("billApproverId", () => {
  it("review shows the job reviewer, falling back to construction manager", () => {
    expect(billApproverId({ status: "draft", approved_by: "x", projects: p })).toBe("am");
    expect(billApproverId({ status: "draft", projects: { construction_manager: "cm" } })).toBe("cm");
  });
  it("rejected shows who rejected it", () => {
    expect(billApproverId({ status: "void", approved_by: "a", rejected_by: "r", projects: p })).toBe("r");
  });
  it("approved and paid show who approved it", () => {
    expect(billApproverId({ status: "posted", approved_by: "a", rejected_by: "r" })).toBe("a");
    expect(billApproverId({ status: "paid", approved_by: "a" })).toBe("a");
    expect(billApproverId({ status: "paid" })).toBeNull();
  });
});
