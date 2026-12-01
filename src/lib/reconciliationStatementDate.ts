import { addMonths, endOfMonth } from "date-fns";

const parseLocal = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Next statement date = end of the month after the last completed reconciliation. */
export function nextStatementDate(lastCompletedDate: string): Date {
  return endOfMonth(addMonths(parseLocal(lastCompletedDate), 1));
}

/**
 * Statement date to show for an in-progress reconciliation. A saved date that
 * skips past the next month-end is replaced with the next month-end.
 */
export function resolveInProgressStatementDate(saved: string | null | undefined, lastCompletedDate: string | null | undefined): Date | null {
  if (lastCompletedDate) {
    const next = nextStatementDate(lastCompletedDate);
    if (!saved) return next;
    const s = parseLocal(saved);
    return s.getTime() === next.getTime() ? s : next;
  }
  return saved ? parseLocal(saved) : null;
}
