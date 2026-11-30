/**
 * Balance sheet accounts have no address (lot). Older entries were saved as one
 * line per address, so a single $1,000 bill showed as two $500 rows. Combine lines
 * from the same journal entry with the same description into one row, summing in cents.
 */
export interface GroupableDetailLine {
  journal_entry_id: string;
  memo: string | null;
  debit: number;
  credit: number;
}

export function groupBalanceSheetDetailLines<T extends GroupableDetailLine>(lines: T[]): T[] {
  const groups = new Map<string, { row: T; debitCents: number; creditCents: number }>();
  const order: string[] = [];
  for (const line of lines) {
    const key = line.journal_entry_id.startsWith("consolidated:")
      ? `${line.journal_entry_id}|${order.length}`
      : `${line.journal_entry_id}|${(line.memo ?? "").trim()}`;
    const debitCents = Math.round((Number(line.debit) || 0) * 100);
    const creditCents = Math.round((Number(line.credit) || 0) * 100);
    const existing = groups.get(key);
    if (existing) {
      existing.debitCents += debitCents;
      existing.creditCents += creditCents;
    } else {
      groups.set(key, { row: { ...line }, debitCents, creditCents });
      order.push(key);
    }
  }
  return order.map((key) => {
    const g = groups.get(key)!;
    return { ...g.row, debit: g.debitCents / 100, credit: g.creditCents / 100 };
  });
}
