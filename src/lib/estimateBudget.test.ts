// @ts-ignore
import { expect, test } from "bun:test";
import { calculateBudgetItemTotal } from "../utils/budgetUtils";
import { estimateBudgetAmounts } from "./estimateBudget";

const line = { budget_source: "estimate", quantity: 1, unit_price: 352.1, cost_codes: { has_subcategories: false } };

test("applying a $0 estimate replaces the old budget amount", () => {
  expect(calculateBudgetItemTotal({ ...line, ...estimateBudgetAmounts(0) })).toBe(0);
});

test("applying an estimate saves its total to the cent", () => {
  expect(calculateBudgetItemTotal({ ...line, ...estimateBudgetAmounts(1250.499) })).toBe(1250.5);
});

test("a $0 amount from the chosen source is never replaced by the subcategory total", () => {
  for (const budget_source of ["vendor-bid", "purchase-orders", "historical", "manual"]) {
    const zero = { budget_source, quantity: 1, unit_price: 0, cost_codes: { has_subcategories: true } };
    expect(calculateBudgetItemTotal(zero, 200)).toBe(0);
  }
});
