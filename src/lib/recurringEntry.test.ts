// @ts-ignore
import { expect, test } from "bun:test";
import { buildRecurringLines, recurringTotal } from "./recurringEntry";

const rt = (lines: any[]) => ({ transaction_type: "credit_card", next_date: "2026-12-01", project_id: "p1", template_data: {}, recurring_transaction_lines: lines });

test("each memorized transaction keeps only its own lines and total", () => {
  const a = buildRecurringLines(rt([{ line_type: "expense", account_id: "a", amount: 108.25, line_number: 1 }]));
  const b = buildRecurringLines(rt([{ line_type: "expense", account_id: "a", amount: 20.44, line_number: 1 }]));
  expect(recurringTotal(a)).toBe(108.25);
  expect(recurringTotal(b)).toBe(20.44);
});

test("zero-amount lines are skipped and lines inherit the job", () => {
  const l = buildRecurringLines(rt([{ line_type: "expense", account_id: "a", amount: 0, line_number: 1 }, { line_type: "job_cost", cost_code_id: "c", amount: 10.1, line_number: 2 }]));
  expect(l.length).toBe(1);
  expect(l[0].project_id).toBe("p1");
  expect(l[0].cost_code_id).toBe("c");
});

test("totals are cent exact", () => {
  expect(recurringTotal([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
});
