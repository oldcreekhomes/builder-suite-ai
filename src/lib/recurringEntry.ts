// Builds one separate posting payload per memorized transaction; never merges items.
type Line = { line_type: "job_cost" | "expense"; account_id?: string | null; cost_code_id?: string | null; project_id?: string | null; lot_id?: string | null; amount: number; memo?: string | null; line_number?: number };
type Template = { transaction_type: string; next_date: string; project_id?: string | null; template_data: Record<string, any>; recurring_transaction_lines?: Line[] };

const cents = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function buildRecurringLines(rt: Template) {
  return [...(rt.recurring_transaction_lines || [])]
    .sort((a, b) => (a.line_number ?? 0) - (b.line_number ?? 0))
    .filter((l) => cents(l.amount) > 0)
    .map((l) => ({
      line_type: l.line_type,
      account_id: l.line_type === "expense" ? l.account_id || undefined : undefined,
      cost_code_id: l.line_type === "job_cost" ? l.cost_code_id || undefined : undefined,
      project_id: l.project_id || rt.project_id || rt.template_data?.project_id || undefined,
      lot_id: l.line_type === "job_cost" ? l.lot_id || undefined : undefined,
      amount: cents(l.amount),
      memo: l.memo || undefined,
    }));
}

export function recurringTotal(lines: { amount: number }[]) {
  return lines.reduce((s, l) => s + Math.round(l.amount * 100), 0) / 100;
}
