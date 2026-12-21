// @ts-ignore
import { describe, it, expect } from "bun:test";
import { defaultReconcile, isReconcilable, listReconcilableAccounts } from "./reconcilableAccounts";

const checking = { id: "chk", subtype: "bank", is_active: true };
const card = { id: "cc", subtype: "credit_card", is_active: true };
const loan = { id: "loan", subtype: "loan", is_active: true };
const plain = { id: "plain", subtype: null, is_active: true };

describe("reconcilable accounts", () => {
  it("bank and credit card accounts reconcile automatically", () => {
    expect(defaultReconcile("bank")).toBe(true);
    expect(defaultReconcile("credit_card")).toBe(true);
    expect(defaultReconcile("loan")).toBe(false);
    expect(defaultReconcile(null)).toBe(false);
    expect(listReconcilableAccounts([checking, card, loan, plain], new Map()).map((a) => a.id)).toEqual(["chk", "cc"]);
  });

  it("checking Reconcile? on a job adds any account to the list", () => {
    const settings = new Map([["loan", true], ["plain", true]]);
    expect(listReconcilableAccounts([checking, card, loan, plain], settings).map((a) => a.id)).toEqual(["chk", "cc", "loan", "plain"]);
  });

  it("unchecking Reconcile? on a job removes a bank account from the list", () => {
    expect(isReconcilable(checking, new Map([["chk", false]]))).toBe(false);
  });

  it("accounts turned off for the job or inactive never appear", () => {
    const settings = new Map([["loan", true]]);
    const inactive = { id: "old", subtype: "bank", is_active: false };
    expect(listReconcilableAccounts([checking, loan, inactive], settings, new Set(["loan"])).map((a) => a.id)).toEqual(["chk"]);
  });
});
