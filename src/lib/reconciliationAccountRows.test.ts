// @ts-ignore - matches the project's existing Bun tests
import { describe, expect, it } from 'bun:test';
import { buildAccountReconciliationRows, calculateReconciledBalance, resolveReconciliationDateTarget } from './reconciliationAccountRows';

const options = () => ({ projectId: 'och', cutoffDate: '2026-10-31', validReconciliationIds: new Set(['oct']),
  existingCheckIds: new Set<string>(), existingDepositIds: new Set<string>(), cardHeaders: [] });
const line = (id: string, credit: number, debit = 0, kind = 'credit_card', date = '2026-11-01') => ({
  id, journal_entry_id: `je-${id}`, debit, credit, project_id: 'och', reconciled: false, reconciliation_id: null,
  journal_entries: { id: `je-${id}`, entry_date: date, description: id, source_type: kind, source_id: `source-${id}` },
});

describe('selected-account reconciliation rows', () => {
  it('includes card charges in the credit side and refunds in the debit side', () => {
    const rows = buildAccountReconciliationRows([line('gas', 75), line('refund', 0, 29)], options());
    expect(rows.checks.map(r => [r.id, r.amount])).toEqual([['source-gas', 75]]);
    expect(rows.deposits.map(r => [r.id, r.amount])).toEqual([['source-refund', 29]]);
  });
  it('includes a check paid TO the card even though its bank header belongs to checking', () => {
    const rows = buildAccountReconciliationRows([line('autopay', 0, 67, 'check')], options());
    expect(rows.deposits[0].amount).toBe(67);
    expect(rows.deposits[0].type).toBe('journal_entry');
    expect(rows.deposits[0].journal_entry_line_ids).toEqual(['autopay']);
  });
  it('shows only the name: the card vendor, or who a payment check was written to', () => {
    const opts = { ...options(), cardHeaders: [{ id: 'source-gas', vendor: 'Falcon Fuel', reconciled: false, reconciliation_id: null }],
      checkHeaders: [{ id: 'source-autopay', pay_to: 'US Bank' }] };
    const rows = buildAccountReconciliationRows([line('gas', 75), line('autopay', 0, 67, 'check')], opts);
    expect(rows.checks[0].payee).toBe('Falcon Fuel');
    expect(rows.deposits[0].source).toBe('US Bank');
  });
  it('keeps split payments in one row with all selected-account ledger identifiers', () => {
    const a = line('payment', 0, 33.5, 'check');
    const b = { ...a, id: 'payment-split' };
    const rows = buildAccountReconciliationRows([a, b], options());
    expect(rows.deposits).toHaveLength(1);
    expect(rows.deposits[0].amount).toBe(67);
    expect(rows.deposits[0].journal_entry_line_ids).toEqual(['payment', 'payment-split']);
  });
  it('does not double count existing bank checks or deposits', () => {
    const opts = options(); opts.existingCheckIds.add('source-check'); opts.existingDepositIds.add('source-deposit');
    const rows = buildAccountReconciliationRows([line('check', 10, 0, 'check'), line('deposit', 0, 20, 'deposit')], opts);
    expect(rows.checks).toHaveLength(0); expect(rows.deposits).toHaveLength(0);
  });
  it('excludes other jobs, cutoff dates and correctly reconciled lines', () => {
    const rows = buildAccountReconciliationRows([
      { ...line('other', 1), project_id: 'other' }, line('old', 2, 0, 'credit_card', '2026-10-31'),
      { ...line('cleared', 3), reconciled: true, reconciliation_id: 'oct' },
    ], options());
    expect(rows.checks).toHaveLength(0);
  });
  it('honors card-header reconciliation and allows orphaned reconciliation references', () => {
    const opts = options(); opts.cardHeaders = [{ id: 'source-done', vendor: 'Gas', reconciled: true, reconciliation_id: 'oct' }];
    const rows = buildAccountReconciliationRows([line('done', 75),
      { ...line('orphan', 10), reconciled: true, reconciliation_id: 'deleted' }], opts);
    expect(rows.checks.map(r => r.id)).toEqual(['source-orphan']);
  });
  it('reconciles a credit card as the positive amount owed: beginning + charges - payments and refunds', () => {
    const rows = buildAccountReconciliationRows([line('charge', 100), line('refund', 0, 29), line('payment', 0, 67, 'check')], options());
    const selected = new Set([...rows.checks, ...rows.deposits].map(r => r.id));
    expect(calculateReconciledBalance(10017.65, selected, rows.checks, rows.deposits, true)).toBe(10021.65);
    expect(calculateReconciledBalance(10017.65, new Set(), rows.checks, rows.deposits, true)).toBe(10017.65);
  });
  it('matches the US Bank statement: 6,651.74 + 44,517.51 purchases - 6,718.74 payments - 416.40 credits = 44,034.11', () => {
    const charges = [{ id: 'purchases', amount: 44517.51 }];
    const credits = [{ id: 'payments', amount: 6718.74 }, { id: 'other-credits', amount: 416.4 }];
    expect(calculateReconciledBalance(6651.74, new Set(['purchases', 'payments', 'other-credits']), charges, credits, true)).toBe(44034.11);
  });
  it('keeps the bank-account formula unchanged', () => {
    expect(calculateReconciledBalance(100, new Set(['check', 'deposit']),
      [{ id: 'check', amount: 10.1 }], [{ id: 'deposit', amount: 20.2 }])).toBe(110.1);
  });

  it('resolves date-edit targets for credit cards, card-payment checks, bank items, and manual JEs', () => {
    expect(resolveReconciliationDateTarget({ id: 'cc1', type: 'credit_card', sourceType: 'credit_card', sourceId: 'cc1' })).toEqual({
      sourceType: 'credit_card', sourceId: 'cc1', lineTable: 'credit_card_lines', parentColumn: 'credit_card_id',
    });
    expect(resolveReconciliationDateTarget({ id: 'jl1', type: 'journal_entry', sourceType: 'check', sourceId: 'chk1' })).toEqual({
      sourceType: 'check', sourceId: 'chk1', lineTable: 'check_lines', parentColumn: 'check_id',
    });
    expect(resolveReconciliationDateTarget({ id: 'jl2', type: 'journal_entry', sourceType: 'manual', sourceId: 'je1' })).toEqual({
      sourceType: 'manual', sourceId: 'je1', lineTable: 'journal_entry_lines', parentColumn: 'journal_entry_id',
    });
    expect(resolveReconciliationDateTarget({ id: 'chk2', type: 'check' })).toEqual({
      sourceType: 'check', sourceId: 'chk2', lineTable: 'check_lines', parentColumn: 'check_id',
    });
    expect(resolveReconciliationDateTarget({ id: 'dep1', type: 'deposit' })).toEqual({
      sourceType: 'deposit', sourceId: 'dep1', lineTable: 'deposit_lines', parentColumn: 'deposit_id',
    });
    expect(resolveReconciliationDateTarget({ id: 'bp1', type: 'consolidated_bill_payment' })).toBeNull();
  });
});