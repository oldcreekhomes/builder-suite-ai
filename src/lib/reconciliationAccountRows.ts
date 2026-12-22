type AccountLine = {
  id: string;
  journal_entry_id: string;
  debit: number;
  credit: number;
  project_id: string | null;
  reconciled: boolean;
  reconciliation_id: string | null;
  journal_entries: { id: string; entry_date: string; description: string; source_type: string; source_id: string };
};

// Rows are split by ledger side: credits (card charges, bank checks) and
// debits (card payments/refunds, bank deposits).
export function buildAccountReconciliationRows(lines: AccountLine[], options: {
  projectId: string | null;
  cutoffDate: string | null;
  validReconciliationIds: Set<string>;
  existingCheckIds: Set<string>;
  existingDepositIds: Set<string>;
  cardHeaders: { id: string; vendor: string; reconciled: boolean; reconciliation_id: string | null }[];
  // Checks written to pay this account (e.g. a card payment from checking): shows who it was paid to.
  checkHeaders?: { id: string; pay_to: string | null }[];
}) {
  const checkPayees = new Map((options.checkHeaders || []).map(c => [c.id, c.pay_to]));
  const headers = new Map(options.cardHeaders.map(h => [h.id, h]));
  const grouped = new Map<string, AccountLine[]>();
  for (const line of lines) {
    const je = line.journal_entries;
    if (!je || line.project_id !== options.projectId) continue;
    if (options.cutoffDate && je.entry_date <= options.cutoffDate) continue;
    if (line.reconciled && line.reconciliation_id && options.validReconciliationIds.has(line.reconciliation_id)) continue;
    if (je.source_type === 'check' && options.existingCheckIds.has(je.source_id)) continue;
    if (je.source_type === 'deposit' && options.existingDepositIds.has(je.source_id)) continue;
    if (!['credit_card', 'check', 'deposit'].includes(je.source_type)) continue;
    const header = headers.get(je.source_id);
    if (je.source_type === 'credit_card' && header?.reconciled && header.reconciliation_id &&
      options.validReconciliationIds.has(header.reconciliation_id)) continue;
    const group = grouped.get(je.id) || [];
    group.push(line);
    grouped.set(je.id, group);
  }
  const checks = [], deposits = [];
  for (const group of grouped.values()) {
    const je = group[0].journal_entries;
    const cents = group.reduce((sum, l) => sum + Math.round(Number(l.credit) * 100) - Math.round(Number(l.debit) * 100), 0);
    if (!cents) continue;
    const isCard = je.source_type === 'credit_card';
    const header = headers.get(je.source_id);
    // Payee is the name only; the section headings already say charge, payment or refund.
    const label = isCard ? header?.vendor || je.description || 'Credit card'
      : je.source_type === 'check' ? checkPayees.get(je.source_id) || je.description || 'Check'
      : je.description || 'Transfer';
    const row = {
      id: isCard ? je.source_id : group[0].id,
      date: je.entry_date,
      type: isCard ? 'credit_card' as const : 'journal_entry' as const,
      journal_entry_line_ids: group.map(l => l.id),
      sourceType: je.source_type, sourceId: je.source_id,
      payee: label, source: label, amount: Math.abs(cents) / 100,
      reconciled: false,
    };
    (cents > 0 ? checks : deposits).push(row);
  }
  return { checks, deposits };
}

// Bank accounts: beginning + deposits - checks.
// Credit cards (amountOwed): balances are the positive amount owed, exactly as
// the statement prints them, so beginning + charges - payments/refunds.
export function calculateReconciledBalance(beginning: number, selected: Set<string>,
  credits: { id: string; amount: number }[], debits: { id: string; amount: number }[],
  amountOwed = false) {
  const sum = (rows: { id: string; amount: number }[]) => rows.reduce((cents, r) =>
    cents + (selected.has(r.id) ? Math.round(Number(r.amount) * 100) : 0), 0);
  const net = sum(debits) - sum(credits);
  return (Math.round(beginning * 100) + (amountOwed ? -net : net)) / 100;
}

const DATE_EDIT_TABLES = {
  credit_card: { lineTable: 'credit_card_lines', parentColumn: 'credit_card_id' },
  check: { lineTable: 'check_lines', parentColumn: 'check_id' },
  deposit: { lineTable: 'deposit_lines', parentColumn: 'deposit_id' },
  manual: { lineTable: 'journal_entry_lines', parentColumn: 'journal_entry_id' },
} as const;

export type DateEditSourceType = keyof typeof DATE_EDIT_TABLES;

// Resolves a reconciliation row to the source record accepted by update_register_field.
export function resolveReconciliationDateTarget(tx: {
  id: string;
  type: string;
  sourceType?: string;
  sourceId?: string;
}): { sourceType: DateEditSourceType; sourceId: string; lineTable: string; parentColumn: string } | null {
  if (tx.type === 'check') return { sourceType: 'check', sourceId: tx.id, ...DATE_EDIT_TABLES.check };
  if (tx.type === 'deposit') return { sourceType: 'deposit', sourceId: tx.id, ...DATE_EDIT_TABLES.deposit };
  if (tx.type === 'credit_card') return { sourceType: 'credit_card', sourceId: tx.sourceId || tx.id, ...DATE_EDIT_TABLES.credit_card };
  if (tx.type === 'journal_entry' && tx.sourceType && tx.sourceId && tx.sourceType in DATE_EDIT_TABLES) {
    const sourceType = tx.sourceType as DateEditSourceType;
    return { sourceType, sourceId: tx.sourceId, ...DATE_EDIT_TABLES[sourceType] };
  }
  return null;
}