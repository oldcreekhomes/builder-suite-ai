import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TransactionDetailDialog } from "@/components/accounting/TransactionDetailDialog";
import { UniversalFilePreviewProvider } from "@/components/files/UniversalFilePreviewProvider";
import { supabase } from "@/integrations/supabase/client";
import { formatDateSafe } from "@/utils/dateOnly";
import { buildPaymentRow, shouldCountLooseLine, type SavedPaymentRef } from "@/lib/reconciliationPaymentRows";
import { buildAccountReconciliationRows } from "@/lib/reconciliationAccountRows";
import { batchedIn, fetchAllRows } from "@/lib/supabasePaginate";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface ReconciliationReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reconciliation: {
    id: string;
    statement_date: string;
    statement_beginning_balance: number;
    statement_ending_balance: number;
    notes?: string;
    project_id?: string | null;
  } | null;
  bankAccountId: string | null;
}

interface BreakdownEntry {
  code: string;
  amount: number;
}

interface ClickTxn {
  source_type: string;
  source_id: string;
  line_id: string;
  journal_entry_id: string;
  debit: number;
  credit: number;
  created_at: string;
}

interface ClearedTransaction {
  id: string;
  date: string;
  payee: string;
  reference?: string;
  description?: string;
  costCode?: string;
  costCodeBreakdown?: BreakdownEntry[];
  sourceBreakdown?: BreakdownEntry[];
  amount: number;
  type: 'check' | 'deposit' | 'bill_payment' | 'journal_entry' | 'credit_card';
  _txn?: ClickTxn;
}

// Group items by a key and sum amounts (cent-precise), resolving labels via a map
function buildBreakdown(
  items: { key?: string | null; amount?: number | string | null }[],
  labelMap: Map<string, string>
): BreakdownEntry[] {
  const totals = new Map<string, number>();
  items.forEach((l) => {
    const label = l.key ? labelMap.get(l.key) : undefined;
    if (!label) return;
    const amt = Math.round(Number(l.amount || 0) * 100);
    totals.set(label, (totals.get(label) || 0) + amt);
  });
  return Array.from(totals.entries())
    .map(([code, cents]) => ({ code, amount: cents / 100 }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

function buildCostCodeBreakdown(
  lines: { cost_code_id?: string | null; amount?: number | string | null }[],
  ccMap: Map<string, string>
): BreakdownEntry[] {
  return buildBreakdown(
    lines.map((l) => ({ key: l.cost_code_id, amount: l.amount })),
    ccMap
  );
}



// Combine distinct line memos into a compact description
function summarizeMemos(memos: (string | null | undefined)[]): string | undefined {
  const cleaned = Array.from(
    new Set(
      memos
        .map((m) => (m ?? '').trim())
        .filter((m) => m.length > 0)
    )
  );
  if (cleaned.length === 0) return undefined;
  if (cleaned.length <= 2) return cleaned.join('; ');
  return `${cleaned.slice(0, 2).join('; ')}…`;
}

export function ReconciliationReviewDialog({
  open,
  onOpenChange,
  reconciliation,
  bankAccountId,
}: ReconciliationReviewDialogProps) {
  const reconciliationId = reconciliation?.id;
  const { data: reviewedAccount } = useQuery({
    queryKey: ['reconciliation-review-account', bankAccountId],
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select('subtype').eq('id', bankAccountId).single();
      if (error) throw error;
      return data;
    },
    enabled: open && !!bankAccountId,
  });
  const isCardAccount = reviewedAccount?.subtype === 'credit_card';

  const { data, isLoading } = useQuery({
    queryKey: ['reconciliation-transactions-by-id', 'v3', reconciliationId, bankAccountId],
    queryFn: async () => {
      if (!reconciliationId || !bankAccountId) {
        return { checks: [], deposits: [], billPayments: [], journalEntries: [] };
      }

      // ----- Checks -----
      const { data: checks } = await supabase
        .from('checks')
        .select('id, check_date, pay_to, amount, check_number, memo')
        .eq('reconciliation_id', reconciliationId);

      const checkIds = (checks || []).map((c) => c.id);
      const { data: checkLines } = checkIds.length
        ? await supabase
            .from('check_lines')
            .select('check_id, memo, cost_code_id, line_number, amount')
            .in('check_id', checkIds)
            .order('line_number', { ascending: true })
        : { data: [] as any[] };

      // ----- Deposits -----
      const { data: deposits } = await supabase
        .from('deposits')
        .select('id, deposit_date, memo, amount, company_name, company_id')
        .eq('reconciliation_id', reconciliationId);

      const depositIds = (deposits || []).map((d) => d.id);
      const { data: depositLines } = depositIds.length
        ? await supabase
            .from('deposit_lines')
            .select('deposit_id, memo, line_number, account_id, amount')
            .in('deposit_id', depositIds)
            .order('line_number', { ascending: true })
        : { data: [] as any[] };

      // Lookup companies for deposit source name (matches Bank Register logic)
      const depositCompanyIds = Array.from(
        new Set(
          (deposits || [])
            .map((d: any) => d.company_id)
            .filter(Boolean)
        )
      );
      const { data: depositCompanies } = depositCompanyIds.length
        ? await supabase
            .from('companies')
            .select('id, company_name')
            .in('id', depositCompanyIds)
        : { data: [] as any[] };
      const depositCompanyMap = new Map(
        (depositCompanies || []).map((c: any) => [c.id, c.company_name])
      );


      // ----- Bill payments via JE lines -----
      let billPayments: ClearedTransaction[] = [];

      const { data: reconciledBillPaymentLines } = await supabase
        .from('journal_entry_lines')
        .select(`
          id,
          debit,
          credit,
          journal_entry_id,
          journal_entries!inner (
            id,
            entry_date,
            source_type,
            source_id
          )
        `)
        .eq('reconciliation_id', reconciliationId)
        .eq('account_id', bankAccountId);

      const bpLines = (reconciledBillPaymentLines || []).filter(
        (line: any) => line.journal_entries?.source_type === 'bill_payment'
      );

      // Collect all bill IDs we need details for (JE path + legacy path)
      const jeBillIds = bpLines
        .map((l: any) => l.journal_entries?.source_id)
        .filter(Boolean);

      // ----- Saved (consolidated) bill payments cleared in this reconciliation -----
      // The payment's saved total is what hits the bank statement.
      const { data: reconciledPayments } = await supabase
        .from('bill_payments')
        .select('id, payment_date, total_amount, vendor_id, bill_payment_allocations(bill_id, amount_allocated)')
        .eq('reconciliation_id', reconciliationId)
        .eq('payment_account_id', bankAccountId);
      const paymentBillIds = (reconciledPayments || []).flatMap((p: any) =>
        (p.bill_payment_allocations || []).map((a: any) => a.bill_id)
      );

      // Bills (from tagged JE lines) that have ANY saved payment, in any month.
      // Their bank activity is represented by saved payments, so their loose
      // JE lines must never be counted on their own.
      const uniqueJeBillIds = Array.from(new Set(jeBillIds as string[]));
      const jeBillAllocs = await batchedIn<any>(
        (ids) => supabase
          .from('bill_payment_allocations')
          .select('bill_id, bill_payments!inner(payment_date, reconciliation_id, payment_account_id)')
          .in('bill_id', ids),
        uniqueJeBillIds
      );
      const savedPaymentsByBill = new Map<string, SavedPaymentRef[]>();
      jeBillAllocs.forEach((a: any) => {
        const p = a.bill_payments;
        if (!p || p.payment_account_id !== bankAccountId) return;
        const arr = savedPaymentsByBill.get(a.bill_id) || [];
        arr.push({ payment_date: p.payment_date, reconciliation_id: p.reconciliation_id });
        savedPaymentsByBill.set(a.bill_id, arr);
      });

      // ----- Legacy bills directly reconciled -----
      const { data: legacyBills } = await supabase
        .from('bills')
        .select('id, reference_number, vendor_id, notes, reconciliation_date')
        .eq('reconciliation_id', reconciliationId);

      const allBillIds = Array.from(
        new Set([...jeBillIds, ...paymentBillIds, ...((legacyBills || []).map((b) => b.id))])
      );

      // Fetch bill details + lines
      const { data: allBills } = allBillIds.length
        ? await supabase
            .from('bills')
            .select('id, reference_number, vendor_id, notes')
            .in('id', allBillIds)
        : { data: [] as any[] };

      const { data: billLines } = allBillIds.length
        ? await supabase
            .from('bill_lines')
            .select('bill_id, memo, cost_code_id, line_number, amount')
            .in('bill_id', allBillIds)
            .order('line_number', { ascending: true })
        : { data: [] as any[] };

      // Vendors
      const vendorIds = Array.from(
        new Set(
          [
            ...(allBills || []).map((b: any) => b.vendor_id),
            ...(reconciledPayments || []).map((p: any) => p.vendor_id),
          ].filter(Boolean)
        )
      );
      const { data: vendors } = vendorIds.length
        ? await supabase
            .from('companies')
            .select('id, company_name')
            .in('id', vendorIds)
        : { data: [] as any[] };
      const vendorMap = new Map((vendors || []).map((v: any) => [v.id, v.company_name]));
      const billMap = new Map((allBills || []).map((b: any) => [b.id, b]));

      // ----- All bank-account JE lines for this reconciliation -----
      // Used for manual JE transactions AND to enrich checks/deposits with
      // journal_entry_id, line_id, debit/credit, created_at for the detail dialog.
      const jeLines = await fetchAllRows<any>(() => supabase
        .from('journal_entry_lines')
        .select(`
          id,
          debit,
          credit,
          memo,
          cost_code_id,
          journal_entry_id,
          project_id, reconciled, reconciliation_id,
          created_at,
          journal_entries!inner (
            id,
            entry_date,
            description,
            source_type,
            source_id
          )
        `)
        .eq('reconciliation_id', reconciliationId)
        .eq('account_id', bankAccountId).order('id'));

      // Map source_type:source_id -> ClickTxn for check/deposit lookup
      const sourceTxnMap = new Map<string, ClickTxn>();
      (jeLines || []).forEach((line: any) => {
        const je = line.journal_entries;
        if (!je?.source_type || !je?.source_id) return;
        const key = `${je.source_type}:${je.source_id}`;
        if (sourceTxnMap.has(key)) return;
        sourceTxnMap.set(key, {
          source_type: je.source_type,
          source_id: je.source_id,
          line_id: line.id,
          journal_entry_id: line.journal_entry_id,
          debit: Number(line.debit) || 0,
          credit: Number(line.credit) || 0,
          created_at: line.created_at,
        });
      });


      const manualJeLines = (jeLines || []).filter(
        (line: any) => line.journal_entries?.source_type === 'manual'
      );

      // ----- Cost codes lookup for everything -----
      const allCostCodeIds = Array.from(
        new Set(
          [
            ...(checkLines || []).map((l: any) => l.cost_code_id),
            ...(billLines || []).map((l: any) => l.cost_code_id),
            ...manualJeLines.map((l: any) => l.cost_code_id),
          ].filter(Boolean)
        )
      );
      const { data: costCodes } = allCostCodeIds.length
        ? await supabase
            .from('cost_codes')
            .select('id, code, name')
            .in('id', allCostCodeIds)
        : { data: [] as any[] };
      const ccMap = new Map(
        (costCodes || []).map((c: any) => [c.id, `${c.code} - ${c.name}`])
      );

      // Group check lines by check_id
      const checkLinesByCheck = new Map<string, any[]>();
      (checkLines || []).forEach((l: any) => {
        const arr = checkLinesByCheck.get(l.check_id) || [];
        arr.push(l);
        checkLinesByCheck.set(l.check_id, arr);
      });

      // Group bill lines by bill_id
      const billLinesByBill = new Map<string, any[]>();
      (billLines || []).forEach((l: any) => {
        const arr = billLinesByBill.get(l.bill_id) || [];
        arr.push(l);
        billLinesByBill.set(l.bill_id, arr);
      });

      // Group deposit lines by deposit_id
      const depositLinesByDeposit = new Map<string, any[]>();
      (depositLines || []).forEach((l: any) => {
        const arr = depositLinesByDeposit.get(l.deposit_id) || [];
        arr.push(l);
        depositLinesByDeposit.set(l.deposit_id, arr);
      });

      // ----- Build bill payments from JE lines -----
      if (bpLines.length > 0) {
        billPayments = bpLines
          .map((line: any) => {
            const billId = line.journal_entries.source_id;
            const bill: any = billMap.get(billId);
            const lines = billLinesByBill.get(billId) || [];
            const description =
              summarizeMemos(lines.map((l: any) => l.memo)) ||
              (bill?.notes && String(bill.notes).trim()) ||
              undefined;
            return {
              id: line.id,
              date: line.journal_entries.entry_date || '',
              payee: bill ? (vendorMap.get(bill.vendor_id) || 'Unknown Vendor') : 'Unknown Vendor',
              reference: bill?.reference_number || undefined,
              description,
              costCodeBreakdown: buildCostCodeBreakdown(lines, ccMap),
              // Bank credit = money out (positive); bank debit (e.g. vendor credit applied) = money in (negative)
              amount: Number(line.credit) > 0 ? Number(line.credit) : -Number(line.debit || 0),
              type: 'bill_payment' as const,
            };
          })
          .filter((bp: ClearedTransaction) => bp.amount !== 0);
      }

      // ----- Legacy bills path -----
      if (legacyBills && legacyBills.length > 0) {
        const legacyBillIds = legacyBills.map((b) => b.id);

        const { data: journalEntries } = await supabase
          .from('journal_entries')
          .select('id, entry_date, source_id')
          .eq('source_type', 'bill_payment')
          .in('source_id', legacyBillIds);

        if (journalEntries && journalEntries.length > 0) {
          const jeIds = journalEntries.map((je) => je.id);
          const { data: journalLines } = await supabase
            .from('journal_entry_lines')
            .select('journal_entry_id, credit')
            .in('journal_entry_id', jeIds)
            .eq('account_id', bankAccountId)
            .gt('credit', 0);

          const billToAmount = new Map<string, number>();
          const billToDate = new Map<string, string>();
          journalEntries.forEach((je) => {
            const lines = (journalLines || []).filter((l) => l.journal_entry_id === je.id);
            const total = lines.reduce((sum, l) => sum + Number(l.credit), 0);
            billToAmount.set(je.source_id, (billToAmount.get(je.source_id) || 0) + total);
            const existingDate = billToDate.get(je.source_id);
            if (!existingDate || je.entry_date > existingDate) {
              billToDate.set(je.source_id, je.entry_date);
            }
          });

          const legacyPayments = legacyBills
            .map((bill) => {
              const lines = billLinesByBill.get(bill.id) || [];
              const description =
                summarizeMemos(lines.map((l: any) => l.memo)) ||
                (bill.notes && String(bill.notes).trim()) ||
                undefined;
              return {
                id: bill.id,
                date: billToDate.get(bill.id) || '',
                payee: vendorMap.get(bill.vendor_id) || 'Unknown Vendor',
                reference: bill.reference_number || undefined,
                description,
                costCodeBreakdown: buildCostCodeBreakdown(lines, ccMap),
                amount: billToAmount.get(bill.id) || 0,
                type: 'bill_payment' as const,
              };
            })
            .filter((bp) => bp.amount > 0);

          const seenBillIds = new Set(
            bpLines.map((l: any) => l.journal_entries?.source_id).filter(Boolean)
          );
          legacyPayments.forEach((lp) => {
            if (!seenBillIds.has(lp.id)) billPayments.push(lp);
          });
        }
      }

      // ----- Manual JE transactions -----
      const journalEntryTransactions: ClearedTransaction[] = manualJeLines.map((line: any) => {
        const label = line.cost_code_id ? ccMap.get(line.cost_code_id) : undefined;
        const amt = Number(line.debit) > 0 ? Number(line.debit) : Number(line.credit);
        return {
          id: line.id,
          date: line.journal_entries?.entry_date || '',
          payee: line.journal_entries?.description || 'Manual Journal Entry',
          description: line.memo || undefined,
          costCode: label,
          costCodeBreakdown: label ? [{ code: label, amount: amt }] : [],
          // Bank debit = money in (deposit side, negative here); bank credit = money out (payment side, positive)
          amount: Number(line.debit) > 0 ? -Number(line.debit) : Number(line.credit),
          type: 'journal_entry' as const,
          _txn: {
            source_type: 'manual',
            source_id: line.journal_entry_id,
            line_id: line.id,
            journal_entry_id: line.journal_entry_id,
            debit: Number(line.debit) || 0,
            credit: Number(line.credit) || 0,
            created_at: line.created_at,
          },
        };
      });

      // The saved ledger side also contains card charges/refunds and payments
      // made from another bank account. Do not re-count check/deposit headers.
      const savedCardIds = [...new Set(jeLines.filter(l => l.journal_entries.source_type === 'credit_card')
        .map(l => l.journal_entries.source_id))] as string[];
      const savedCards = await batchedIn<any>(ids => supabase.from('credit_cards')
        .select('id, vendor, reconciled, reconciliation_id').in('id', ids), savedCardIds);
      const savedPayingCheckIds = [...new Set(jeLines.filter(l => l.journal_entries.source_type === 'check')
        .map(l => l.journal_entries.source_id))].filter(Boolean) as string[];
      const savedPayingChecks = await batchedIn<any>(ids => supabase.from('checks')
        .select('id, pay_to').in('id', ids), savedPayingCheckIds);
      const savedAccountRows = buildAccountReconciliationRows(jeLines, {
        projectId: reconciliation?.project_id || null, cutoffDate: null,
        validReconciliationIds: new Set(),
        existingCheckIds: new Set(checkIds), existingDepositIds: new Set(depositIds), cardHeaders: savedCards,
        checkHeaders: savedPayingChecks,
      });
      for (const [rows, sign] of [[savedAccountRows.checks, 1], [savedAccountRows.deposits, -1]] as const) {
        for (const row of rows) {
          const line = jeLines.find(l => row.journal_entry_line_ids.includes(l.id));
          journalEntryTransactions.push({
            id: row.id, date: row.date, payee: row.payee, amount: sign * row.amount,
            type: row.type, description: line?.memo || undefined,
            _txn: line ? { source_type: line.journal_entries.source_type,
              source_id: line.journal_entries.source_id, line_id: line.id,
              journal_entry_id: line.journal_entry_id, debit: Number(line.debit), credit: Number(line.credit),
              created_at: line.created_at } : undefined,
          });
        }
      }

      // Attach _txn to bill payment rows from the JE map
      billPayments = billPayments.map((bp: any) => {
        // bp.id for JE-path is the JE line id; for legacy path it's the bill id.
        // Look up by bill id via bpLines list.
        const bpLine = (bpLines as any[]).find((l) => l.id === bp.id);
        if (bpLine) {
          return {
            ...bp,
            _txn: {
              source_type: 'bill_payment',
              source_id: bpLine.journal_entries?.source_id,
              line_id: bpLine.id,
              journal_entry_id: bpLine.journal_entry_id,
              debit: Number(bpLine.debit) || 0,
              credit: Number(bpLine.credit) || 0,
              created_at: (bpLine as any).created_at || new Date().toISOString(),
            },
          };
        }
        // Legacy: look up by bill source_id
        const key = `bill_payment:${bp.id}`;
        const t = sourceTxnMap.get(key);
        return t ? { ...bp, _txn: t } : bp;
      });

      // ----- One row per saved bill payment, at its saved total -----
      // The bank statement shows ONE amount per payment (bills minus any
      // vendor credits). Use the payment's saved total so the review is right
      // even if some of its journal lines were never tagged as cleared.
      // A bill's payment journal entry can be dated a few days off the saved
      // payment date (e.g. payment 2/16, entry 2/18). Match by bill within a
      // short window so those lines aren't counted a second time.
      const MATCH_WINDOW_DAYS = 7;
      const dayNum = (d: string) => Math.round(new Date(`${d}T00:00:00Z`).getTime() / 86400000);
      const paymentDatesByBill = new Map<string, number[]>();
      const paymentBillSet = new Set<string>();
      (reconciledPayments || []).forEach((p: any) => {
        (p.bill_payment_allocations || []).forEach((a: any) => {
          const arr = paymentDatesByBill.get(a.bill_id) || [];
          arr.push(dayNum(p.payment_date));
          paymentDatesByBill.set(a.bill_id, arr);
          paymentBillSet.add(a.bill_id);
        });
      });
      const coveredByPayment = (billId: string, entryDate: string) =>
        (paymentDatesByBill.get(billId) || []).some(
          (d) => Math.abs(d - dayNum(entryDate)) <= MATCH_WINDOW_DAYS
        );

      const lineById = new Map((bpLines as any[]).map((l) => [l.id, l]));
      const rowsByBill = new Map<string, ClearedTransaction>();
      const ungrouped: ClearedTransaction[] = [];
      billPayments.forEach((bp) => {
        const line = lineById.get(bp.id);
        if (line) {
          const billId = line.journal_entries?.source_id;
          const entryDate = line.journal_entries?.entry_date;
          if (billId && entryDate && coveredByPayment(billId, entryDate)) {
            if (!rowsByBill.has(billId)) rowsByBill.set(billId, bp);
            return;
          }
          // This line's payment is already cleared (possibly in another month)
          // and counted there at its saved total. Don't count it again.
          if (!shouldCountLooseLine(billId, entryDate, savedPaymentsByBill)) return;
        } else if (paymentBillSet.has(bp.id)) {
          // Legacy bill row already represented by its saved payment
          return;
        }
        ungrouped.push(bp);
      });

      const combined: ClearedTransaction[] = (reconciledPayments || []).map((p: any) => {
        const allocs = (p.bill_payment_allocations || []) as any[];
        const sorted = [...allocs].sort(
          (a, b) => Number(b.amount_allocated) - Number(a.amount_allocated)
        );
        const mainAlloc = sorted[0];
        const mainBill: any = mainAlloc ? billMap.get(mainAlloc.bill_id) : undefined;
        const mainRow = mainAlloc ? rowsByBill.get(mainAlloc.bill_id) : undefined;
        const allocInputs = sorted.map((a) => {
          const bill: any = billMap.get(a.bill_id);
          const codes = buildCostCodeBreakdown(billLinesByBill.get(a.bill_id) || [], ccMap)
            .map((c) => c.code)
            .join(', ');
          return { amount: Number(a.amount_allocated) || 0, reference: bill?.reference_number, codes };
        });
        const { amount, breakdown } = buildPaymentRow(p.total_amount, allocInputs);
        const refs = allocInputs.map((a) => a.reference).filter(Boolean) as string[];
        const singleBillLines = allocs.length === 1 ? billLinesByBill.get(mainAlloc.bill_id) || [] : [];
        const vendorName =
          vendorMap.get(p.vendor_id) ||
          (mainBill ? vendorMap.get(mainBill.vendor_id) : undefined) ||
          'Unknown Vendor';
        return {
          id: `payment:${p.id}`,
          date: p.payment_date,
          payee: vendorName,
          reference: refs.length > 1 ? `${refs[0]} +${refs.length - 1}` : refs[0],
          description:
            summarizeMemos(
              sorted.flatMap((a) => (billLinesByBill.get(a.bill_id) || []).map((l: any) => l.memo))
            ) ||
            (mainBill?.notes && String(mainBill.notes).trim()) ||
            undefined,
          costCodeBreakdown:
            allocs.length === 1 ? buildCostCodeBreakdown(singleBillLines, ccMap) : breakdown,
          amount,
          type: 'bill_payment' as const,
          _txn:
            mainRow?._txn ||
            (mainAlloc ? sourceTxnMap.get(`bill_payment:${mainAlloc.bill_id}`) : undefined),
        } as ClearedTransaction;
      });

      billPayments = [...ungrouped, ...combined].filter((bp) => bp.amount !== 0);

      return {
        checks: (checks || []).map((c) => {
          const lines = checkLinesByCheck.get(c.id) || [];
          const description =
            summarizeMemos(lines.map((l: any) => l.memo)) ||
            (c.memo && String(c.memo).trim()) ||
            undefined;
          return {
            id: c.id,
            date: c.check_date,
            payee: c.pay_to,
            reference: c.check_number || undefined,
            description,
            costCodeBreakdown: buildCostCodeBreakdown(lines, ccMap),
            amount: c.amount,
            type: 'check' as const,
            _txn: sourceTxnMap.get(`check:${c.id}`),
          };
        }),
        deposits: (deposits || []).map((d: any) => {
          const lines = depositLinesByDeposit.get(d.id) || [];
          const description =
            summarizeMemos(lines.map((l: any) => l.memo)) ||
            (d.memo && String(d.memo).trim()) ||
            undefined;
          // Source mirrors the Bank Register "Name" column:
          // company name first, then memo, then 'Cash'
          const source =
            (d.company_id && depositCompanyMap.get(d.company_id)) ||
            (d.company_name && String(d.company_name).trim()) ||
            (d.memo && String(d.memo).trim()) ||
            'Cash';
          return {
            id: d.id,
            date: d.deposit_date,
            payee: source,
            description,
            amount: d.amount,
            type: 'deposit' as const,
            _txn: sourceTxnMap.get(`deposit:${d.id}`),
          };
        }),
        billPayments,
        journalEntries: journalEntryTransactions,
      };

    },
    enabled: open && !!reconciliationId && !!bankAccountId,
  });

  const [selectedTxn, setSelectedTxn] = useState<any>(null);

  const openDetail = (t: ClearedTransaction) => {
    if (!t._txn) return;
    const bd = t.costCodeBreakdown || [];
    const costCodeDisplay =
      bd.length > 1
        ? `${bd[0].code} +${bd.length - 1}`
        : (t.costCode || (bd[0]?.code ?? null));
    setSelectedTxn({
      source_id: t._txn.source_id,
      line_id: t._txn.line_id,
      journal_entry_id: t._txn.journal_entry_id,
      date: t.date,
      memo: t.description || null,
      description: t.description || null,
      reference: t.payee || t.reference || null,
      accountDisplay: null,
      costCodeDisplay,
      source_type: t._txn.source_type,
      debit: t._txn.debit,
      credit: t._txn.credit,
      created_at: t._txn.created_at,
      reconciled: true,
      reconciliation_date: reconciliation?.statement_date || null,
    });
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

  const allDebits = [
    ...(data?.checks || []),
    ...(data?.billPayments || []).filter((bp) => bp.amount > 0),
    ...(data?.journalEntries || []).filter((je) => je.amount > 0),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const allCredits = [
    ...(data?.deposits || []),
    ...[...(data?.billPayments || []), ...(data?.journalEntries || [])]
      .filter((t) => t.amount < 0)
      .map((t) => ({ ...t, amount: Math.abs(t.amount) })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const totalDebits = allDebits.reduce((sum, t) => sum + t.amount, 0);
  const totalCredits = allCredits.reduce((sum, t) => sum + t.amount, 0);

  const beginningBalance = reconciliation?.statement_beginning_balance || 0;
  const endingBalance = reconciliation?.statement_ending_balance || 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-[1600px] sm:max-w-[95vw] h-[85vh] max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-xl">
            Reconciliation Review
            {reconciliation && (
              <span className="text-muted-foreground font-normal ml-2">
                - {formatDateSafe(reconciliation.statement_date, "MMMM yyyy")}
              </span>
            )}
          </DialogTitle>
          {reconciliation && (
            <div className="flex gap-6 text-sm text-muted-foreground mt-2">
              <div>
                <span className="font-medium">Statement Date:</span>{" "}
                {formatDateSafe(reconciliation.statement_date, "MM/dd/yyyy")}
              </div>
              <div>
                <span className="font-medium">Beginning:</span>{" "}
                {formatCurrency(beginningBalance)}
              </div>
              <div>
                <span className="font-medium">Ending:</span>{" "}
                {formatCurrency(endingBalance)}
              </div>
            </div>
          )}
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : (
          <div className="flex-1 min-h-0">
            <ScrollArea type="always" className="h-full pr-4">
              <div className="space-y-6 pb-6">
                {/* Checks & Bill Payments (Debits) */}
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-semibold text-base">{isCardAccount ? 'Charges Cleared' : 'Checks & Bill Payments Cleared'}</h3>
                    <span className="text-sm font-medium text-destructive">
                      Total: {formatCurrency(totalDebits)}
                    </span>
                  </div>
                  {allDebits.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">No checks or bill payments in this reconciliation</p>
                  ) : (
                    <div className="border rounded-lg overflow-hidden">
                      <table className="w-full text-sm table-fixed">
                        <colgroup>
                          <col className="w-[100px]" />
                          <col className="w-[70px]" />
                          <col className="w-[18%]" />
                          <col className="w-[26%]" />
                          <col className="w-[16%]" />
                          <col className="w-[18%]" />
                          <col className="w-[130px]" />
                        </colgroup>
                        <thead className="bg-muted">
                          <tr>
                            <th className="p-2 text-left">Date</th>
                            <th className="p-2 text-left">Type</th>
                            <th className="p-2 text-left">Payee</th>
                            <th className="p-2 text-left">Description</th>
                            <th className="p-2 text-left">Reference</th>
                            <th className="p-2 text-left">Cost Code</th>
                            <th className="p-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allDebits.map((t) => (
                            <tr
                              key={t.id}
                              className={`border-t ${t._txn ? 'cursor-pointer hover:bg-muted/50' : ''}`}
                              onClick={() => openDetail(t)}
                            >
                              <td className="p-2 whitespace-nowrap">
                                {t.date ? formatDateSafe(t.date, "MM/dd/yyyy") : '-'}
                              </td>
                              <td className="p-2 whitespace-nowrap">
                                {t.type === 'credit_card' ? 'Charge' : t.type === 'bill_payment' ? 'Pmt' :
                                 t.type === 'journal_entry' ? 'JE' : 'Check'}
                              </td>
                              <td className="p-2 truncate" title={t.payee}>{t.payee}</td>
                              <td className="p-2 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                                <DescriptionCell text={t.description} />
                              </td>
                              <td className="p-2 truncate" title={t.reference || ''}>{t.reference || '-'}</td>
                              <td className="p-2 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                                <BreakdownCell
                                  breakdown={t.costCodeBreakdown}
                                  title="Included Cost Codes"
                                  formatCurrency={formatCurrency}
                                />
                              </td>
                              <td className="p-2 text-right text-destructive font-medium whitespace-nowrap">
                                ({formatCurrency(t.amount)})
                              </td>
                            </tr>
                          ))}

                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Deposits (Credits) */}
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-semibold text-base">{isCardAccount ? 'Payments & Refunds Cleared' : 'Deposits Cleared'}</h3>
                    <span className="text-sm font-medium text-green-600">
                      Total: {formatCurrency(totalCredits)}
                    </span>
                  </div>
                  {allCredits.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">No deposits in this reconciliation</p>
                  ) : (
                    <div className="border rounded-lg overflow-hidden">
                      <table className="w-full text-sm table-fixed">
                        <colgroup>
                          <col className="w-[100px]" />
                          <col className="w-[90px]" />
                          <col className="w-[28%]" />
                          <col className="w-auto" />
                          <col className="w-[130px]" />
                        </colgroup>
                        <thead className="bg-muted">
                          <tr>
                            <th className="p-2 text-left">Date</th>
                            <th className="p-2 text-left">Type</th>
                            <th className="p-2 text-left">Source</th>
                            <th className="p-2 text-left">Description</th>
                            <th className="p-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {allCredits.map((t) => (
                            <tr
                              key={t.id}
                              className={`border-t ${t._txn ? 'cursor-pointer hover:bg-muted/50' : ''}`}
                              onClick={() => openDetail(t)}
                            >
                              <td className="p-2 whitespace-nowrap">
                                {t.date ? formatDateSafe(t.date, "MM/dd/yyyy") : '-'}
                              </td>
                              <td className="p-2 whitespace-nowrap">
                                {t.type === 'credit_card' ? 'Refund' : t._txn?.source_type === 'check' ? 'Pmt' : t.type === 'journal_entry' ? 'JE' : 'Deposit'}
                              </td>
                              <td className="p-2 truncate" title={t.payee}>{t.payee}</td>
                              <td className="p-2 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                                <DescriptionCell text={t.description} />
                              </td>
                              <td className="p-2 text-right text-green-600 font-medium whitespace-nowrap">
                                {formatCurrency(t.amount)}
                              </td>
                            </tr>
                          ))}

                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Summary */}
                <div className="bg-muted/50 rounded-lg p-4">
                  <h3 className="font-semibold text-base mb-3">Summary</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Beginning Balance:</span>
                      <span className="font-medium">{formatCurrency(beginningBalance)}</span>
                    </div>
                    {isCardAccount && (
                      <div className="flex justify-between text-destructive">
                        <span>+ Charges Cleared:</span>
                        <span className="font-medium">+{formatCurrency(totalDebits)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-green-600">
                      <span>{isCardAccount ? '- Payments & Refunds' : '+ Deposits'} Cleared:</span>
                      <span className="font-medium">{isCardAccount ? '-' : '+'}{formatCurrency(totalCredits)}</span>
                    </div>
                    {!isCardAccount && (
                      <div className="flex justify-between text-destructive">
                        <span>- Checks & Bill Payments Cleared:</span>
                        <span className="font-medium">-{formatCurrency(totalDebits)}</span>
                      </div>
                    )}
                    <Separator className="my-2" />
                    <div className="flex justify-between font-semibold text-base">
                      <span>= Ending Balance:</span>
                      <span>{formatCurrency(isCardAccount ? beginningBalance + totalDebits - totalCredits : beginningBalance + totalCredits - totalDebits)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Statement Ending Balance:</span>
                      <span>{formatCurrency(endingBalance)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollArea>
          </div>
        )}
      </DialogContent>
      <UniversalFilePreviewProvider>
        <TransactionDetailDialog
          transaction={selectedTxn}
          balance={0}
          accountType="asset"
          open={!!selectedTxn}
          onOpenChange={(o) => { if (!o) setSelectedTxn(null); }}
        />
      </UniversalFilePreviewProvider>
    </Dialog>
  );
}


function BreakdownCell({
  breakdown,
  fallback,
  title,
  formatCurrency,
}: {
  breakdown?: BreakdownEntry[];
  fallback?: string;
  title: string;
  formatCurrency: (n: number) => string;
}) {
  if (!breakdown || breakdown.length === 0) {
    return <span className="truncate block">{fallback || '-'}</span>;
  }
  if (breakdown.length === 1) {
    return (
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="truncate block cursor-default">{breakdown[0].code}</span>
          </TooltipTrigger>
          <TooltipContent side="top" align="start">
            {breakdown[0].code}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  const total = breakdown.reduce((sum, e) => sum + e.amount, 0);
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="truncate block">
            {breakdown[0].code} <span>+{breakdown.length - 1}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-medium text-xs mb-2">{title}:</p>
            {breakdown.map((e, i) => (
              <div key={`${e.code}-${i}`} className="flex justify-between gap-4 text-xs">
                <span className="truncate max-w-[150px]">{e.code}</span>
                <span>{formatCurrency(e.amount)}</span>
              </div>
            ))}
            <div className="border-t pt-1 mt-1 flex justify-between gap-4 text-xs font-medium">
              <span>Total</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}


function DescriptionCell({ text }: { text?: string }) {
  if (!text) return <span>-</span>;
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="truncate block cursor-default">{text}</span>
        </TooltipTrigger>
        <TooltipContent side="top" align="start" className="max-w-md">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}


