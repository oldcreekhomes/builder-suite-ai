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
