import { InlineRegisterCell } from "./InlineRegisterCell";
import { useAccountingPermissions } from "@/hooks/useAccountingPermissions";
import { groupBalanceSheetDetailLines } from "@/lib/groupBalanceSheetDetailLines";
import { getTransactionDescription } from "@/lib/transactionDescription";
import { isWithinAccountDateRange, isBeforeAccountDateRange } from "@/lib/accountDateFilter";
import { useState, useEffect, useRef } from "react";
import { useQuery, keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows, batchedIn } from "@/lib/supabasePaginate";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useChecks } from "@/hooks/useChecks";
import { useDeposits } from "@/hooks/useDeposits";
import { useCreditCards } from "@/hooks/useCreditCards";
import { useJournalEntries } from "@/hooks/useJournalEntries";
import { useUserRole } from "@/hooks/useUserRole";
import { Check, Lock, Search, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pdf } from "@react-pdf/renderer";
import { AccountDetailPdfDocument } from "./pdf/AccountDetailPdfDocument";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { TableRowActions } from "@/components/ui/table-row-actions";
import { EditBillDialog } from "@/components/bills/EditBillDialog";
import { EditDepositDialog } from "@/components/deposits/EditDepositDialog";
import { EditCheckDialog } from "@/components/checks/EditCheckDialog";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { formatDateSafe } from "@/utils/dateOnly";
import { TransactionDetailDialog } from "./TransactionDetailDialog";
import { EditDescriptionDialog } from "./EditDescriptionDialog";
import { getTransactionTypeLabel } from "@/lib/transactionTypeLabel";


interface IncludedBillPayment {
  bill_id: string;
  reference_number: string | null;
  amount_allocated: number;
  accountDisplay: string | null;
}

interface Transaction {
  source_id: string;
  line_id: string;
  journal_entry_id: string;
  date: string;
  memo: string | null;
  description: string | null;
  reference: string | null;
  invoiceNumber?: string | null;
  accountDisplay: string | null;
  source_type: string;
  debit: number;
  credit: number;
  created_at: string;
  reconciled: boolean;
  reconciliation_date?: string | null;
  isPaid?: boolean;
  status?: 'pending' | 'approved' | 'cleared';
  // For consolidated bill payments
  includedBillPayments?: IncludedBillPayment[];
  consolidatedTotalAmount?: number;
  // For single-bill rows with multiple cost codes
  accountBreakdown?: { label: string; amount: number }[];
  accountBreakdownTotal?: number;
}

interface AccountDetailDialogProps {
  accountId: string | null;
  accountCode: string;
  accountName: string;
  accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  projectId?: string;
  asOfDate?: Date;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AccountDetailDialog({
  accountId,
  accountCode,
  accountName,
  accountType,
  projectId,
  asOfDate,
  open,
  onOpenChange,
}: AccountDetailDialogProps) {
  const [sortOrder] = useState<'asc' | 'desc'>('asc');
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Detect if this is an Accounts Payable account
  const isAccountsPayable = accountCode === '2010' || accountName.toLowerCase().includes('accounts payable');
  
  // Default hidePaid to ON for Accounts Payable
  const [hidePaid, setHidePaid] = useState(isAccountsPayable);
  
  // Reset filters when dialog opens or account changes
  useEffect(() => {
    if (open) {
      setHidePaid(isAccountsPayable);
      setDateFrom(undefined);
      setDateTo(undefined);
      setSearchQuery("");
    }
  }, [open, accountId, isAccountsPayable]);
  
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [selectedTransactionBalance, setSelectedTransactionBalance] = useState(0);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [editingDepositId, setEditingDepositId] = useState<string | null>(null);
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [editDescriptionTxn, setEditDescriptionTxn] = useState<Transaction | null>(null);
  const { deleteCheck } = useChecks();
  const { deleteDeposit } = useDeposits();
  const { deleteCreditCard } = useCreditCards();
  const { deleteManualJournalEntry } = useJournalEntries();
  const { canDeleteBills, isOwner, isLoading: roleLoading } = useUserRole();
  const { canAccessTransactions, canEditBills, isLoading: permissionsLoading } = useAccountingPermissions();
  const queryClient = useQueryClient();
  const prevOpenRef = useRef(open);
  const { isDateLocked, latestClosedDate } = useClosedPeriodCheck(projectId);

  

  const { data: transactions, isLoading } = useQuery<Transaction[]>({
    queryKey: ['account-transactions', accountId, projectId, sortOrder, asOfDate?.toISOString()],
    queryFn: async (): Promise<Transaction[]> => {
      if (!accountId) return [];

      const buildQuery = () => {
        let query = supabase
          .from('journal_entry_lines')
          .select(`
            id,
            memo,
            debit,
            credit,
            account_id,
            cost_code_id,
            reconciled,
            reconciliation_id,
            reconciliation_date,
          journal_entries!inner(
            id,
            entry_date,
            description,
            source_type,
            source_id,
            created_at,
            is_reversal,
            reversed_at,
            reversed_by_id
          )
          `)
          .eq('account_id', accountId)
          .eq('journal_entries.is_reversal', false)
          .is('journal_entries.reversed_by_id', null);

        if (asOfDate) {
          const asOfDateStr = asOfDate.toISOString().split('T')[0];
          query = query.or(`reversed_at.is.null,reversed_at.gt.${asOfDateStr}`, { referencedTable: 'journal_entries' });
        } else {
          query = query.is('journal_entries.reversed_at', null);
        }

        if (asOfDate) {
          query = query.lte('journal_entries.entry_date', asOfDate.toISOString().split('T')[0]);
        }

        if (projectId) {
          query = query.eq('project_id', projectId);
        } else {
          query = query.is('project_id', null);
        }

        query = query
          .order('entry_date', { foreignTable: 'journal_entries', ascending: sortOrder !== 'desc' })
          .order('created_at', { foreignTable: 'journal_entries', ascending: sortOrder !== 'desc' })
          .order('id', { ascending: sortOrder !== 'desc' });

        return query;
      };

      const data = await fetchAllRows(buildQuery);

      // Get check IDs for check transactions
      const checkIds = (data || [])
        .filter((line: any) => line.journal_entries.source_type === 'check')
        .map((line: any) => line.journal_entries.source_id);

      // Get deposit IDs for deposit transactions
      const depositIds = (data || [])
        .filter((line: any) => line.journal_entries.source_type === 'deposit')
        .map((line: any) => line.journal_entries.source_id);

      // Get credit card transaction IDs
      const creditCardIds = (data || [])
        .filter((line: any) => line.journal_entries.source_type === 'credit_card')
        .map((line: any) => line.journal_entries.source_id);

      // Get bill IDs for bill and bill_payment transactions
      const billIds = (data || [])
        .filter((line: any) => ['bill', 'bill_payment'].includes(line.journal_entries.source_type))
        .map((line: any) => line.journal_entries.source_id);

      // Fetch check details with vendor names if we have any checks
      let checksMap = new Map();
      
      if (checkIds.length > 0) {
        const checksData = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('checks')
              .select(`
                id, 
                memo, 
                pay_to, 
                check_number,
                reconciled,
                reconciliation_id,
                reconciliation_date,
                check_lines(memo, line_number, account_id, cost_code_id)
              `)
              .eq('is_reversal', false)
              .is('reversed_at', null)
              .neq('status', 'reversed')
              .in('id', chunk),
          checkIds
        );

        
        // Get unique vendor IDs (UUIDs) to fetch company names
        const vendorIds = (checksData || [])
          .map(check => check.pay_to)
          .filter(payTo => {
            // Check if it's a UUID format
            return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payTo);
          });

        // Fetch company names for UUIDs
        let companiesMap = new Map();
        if (vendorIds.length > 0) {
          const companiesData = await batchedIn<any>(
            (chunk) =>
              supabase.from('companies').select('id, company_name').in('id', chunk),
            vendorIds
          );
          companiesData?.forEach(company => {
            companiesMap.set(company.id, company.company_name);
          });
        }

        
        checksData?.forEach((check: any) => {
          // If pay_to is a UUID, try to get company name; otherwise use pay_to as is
          const vendorName = companiesMap.get(check.pay_to) || check.pay_to;
          
          // Get first line memo (similar to deposits)
          const sortedLines = (check.check_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
          const firstLineMemo = sortedLines.find((line: any) => line.memo)?.memo || null;
          
          checksMap.set(check.id, {
            ...check,
            vendor_name: vendorName,
            firstLineMemo
          });
        });
      }

      // Fetch deposit details with customer names if we have any deposits
      let depositsMap = new Map();
      
      if (depositIds.length > 0) {
        const depositsData = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('deposits')
              .select(`
                id, 
                memo,
                bank_account_id,
                company_id,
                reconciled,
                reconciliation_id,
                reconciliation_date,
                deposit_lines(memo, line_number, account_id, cost_code_id),
                companies(company_name)
              `)
              .eq('is_reversal', false)
              .is('reversed_at', null)
              .in('id', chunk),
          depositIds
        );

        
        depositsData?.forEach((deposit: any) => {
          // Received From is the deposit memo, with company_name as fallback
          const receivedFrom = deposit.companies?.company_name || deposit.company_name || deposit.memo || 'Cash';
          
          // First line memo is from the first deposit line
          const sortedLines = (deposit.deposit_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
          const firstLineMemo = sortedLines.find((line: any) => line.memo)?.memo || null;
          
          depositsMap.set(deposit.id, {
            ...deposit,
            receivedFrom,
            firstLineMemo,
            customer_name: deposit.companies?.company_name || null
          });
        });
      }

      // Fetch credit card transaction details if we have any
      let creditCardsMap = new Map();
      
      if (creditCardIds.length > 0) {
        const creditCardsData = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('credit_cards')
              .select(`
                id,
                vendor,
                memo,
                reconciled,
                reconciliation_id,
                reconciliation_date,
                credit_card_lines(memo, line_number, account_id, cost_code_id)
              `)
              .eq('is_reversal', false)
              .is('reversed_at', null)
              .neq('status', 'reversed')
              .in('id', chunk),
          creditCardIds
        );

        
        creditCardsData?.forEach((cc: any) => {
          // Get first line memo as description
          const sortedLines = (cc.credit_card_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
          const firstLineMemo = sortedLines.find((line: any) => line.memo)?.memo || null;
          
          creditCardsMap.set(cc.id, {
            ...cc,
            vendor: cc.vendor,
            firstLineMemo,
            reconciled: cc.reconciled || false
          });
        });
      }

      // Fetch bill details with vendor names if we have any bills
      let billsMap = new Map();
      
      if (billIds.length > 0) {
        const billsData = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('bills')
              .select(`
                id,
                vendor_id,
                reference_number,
                total_amount,
                amount_paid,
                status,
                reconciled,
                reconciliation_id,
                reconciliation_date,
                companies(company_name),
                bill_lines(memo, line_number, account_id, cost_code_id, amount)
              `)
              .eq('is_reversal', false)
              .in('id', chunk),
          billIds
        );
        
        // If asOfDate is provided, determine which bills were FULLY paid before that date.
        // A bill is "paid as of X" only when total AP debits (payments) on/before X
        // >= total AP credits (bill posting) on/before X — cent-precise compare.
        // Partially-paid bills must remain visible so the running balance matches BS/A/P Aging.
        let billsPaidBeforeAsOf = new Set<string>();
        if (asOfDate && billIds.length > 0 && accountId) {
          const asOfDateStr = asOfDate.toISOString().split('T')[0];

          const relatedJEs = await batchedIn<any>(
            (chunk) =>
              supabase
                .from('journal_entries')
                .select('id, source_id, source_type')
                .in('source_type', ['bill', 'bill_payment'])
                .in('source_id', chunk)
                .lte('entry_date', asOfDateStr)
                .or('reversed_at.is.null,reversed_at.gt.' + asOfDateStr),
            billIds
          );

          const jeIds = (relatedJEs || []).map((j: any) => j.id);
          const jeToBill = new Map<string, string>();
          (relatedJEs || []).forEach((j: any) => jeToBill.set(j.id, j.source_id));

          if (jeIds.length > 0) {
            const apLines = await batchedIn<any>(
              (chunk) =>
                supabase
                  .from('journal_entry_lines')
                  .select('journal_entry_id, debit, credit')
                  .eq('account_id', accountId)
                  .in('journal_entry_id', chunk),
              jeIds
            );


            const billCreditCents = new Map<string, number>();
            const billDebitCents = new Map<string, number>();
            (apLines || []).forEach((line: any) => {
              const billId = jeToBill.get(line.journal_entry_id);
              if (!billId) return;
              const debitCents = Math.round(Number(line.debit || 0) * 100);
              const creditCents = Math.round(Number(line.credit || 0) * 100);
              if (creditCents > 0) {
                billCreditCents.set(billId, (billCreditCents.get(billId) || 0) + creditCents);
              }
              if (debitCents > 0) {
                billDebitCents.set(billId, (billDebitCents.get(billId) || 0) + debitCents);
              }
            });

            billIds.forEach((bid) => {
              const credit = billCreditCents.get(bid) || 0;
              const debit = billDebitCents.get(bid) || 0;
              // Fully paid only when payments meet/exceed the posted bill credit
              if (credit > 0 && debit >= credit) {
                billsPaidBeforeAsOf.add(bid);
              }
            });
          }
        }

        billsData?.forEach((bill: any) => {
          // Get first bill line for account display
          const sortedLines = (bill.bill_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
          const firstLine = sortedLines[0];
          
          // Determine if bill is fully paid. Combine signals so Hide Paid never leaks:
          //  - DB status flag
          //  - cent-precise amount_paid vs total_amount
          //  - historical AP debit/credit balance as of asOfDate (when provided)
          const totalCents = Math.round(Number(bill.total_amount || 0) * 100);
          const paidCents = Math.round(Number(bill.amount_paid || 0) * 100);
          const dbPaid = bill.status === 'paid' || (totalCents > 0 && paidCents >= totalCents);
          const isPaid = dbPaid || (asOfDate ? billsPaidBeforeAsOf.has(bill.id) : false);
          
          billsMap.set(bill.id, {
            ...bill,
            vendor_name: bill.companies?.company_name || 'Unknown Vendor',
            firstLineAccountId: firstLine?.account_id || null,
            firstLineCostCodeId: firstLine?.cost_code_id || null,
            firstLineMemo: firstLine?.memo || null,
            isPaid
          });
        });

        // Map predecessor (reversed) paid bills to their successor (active) bills
        // When a bill is corrected, the old bill gets reversed and a new one is created.
        // If the old bill was paid before the as-of date, the new bill should also be
        // considered paid for Hide Paid filtering purposes.
        // Match by reference_number only (vendor may change during correction).
        if (asOfDate && billsPaidBeforeAsOf.size > 0) {
          // Build a map of reference_number -> active bill IDs not yet marked as paid
          const activeByRef = new Map<string, string[]>();
          billsMap.forEach((bill, billId) => {
            if (bill.status !== 'reversed' && !billsPaidBeforeAsOf.has(billId) && bill.reference_number) {
              const existing = activeByRef.get(bill.reference_number) || [];
              existing.push(billId);
              activeByRef.set(bill.reference_number, existing);
            }
          });

          // For each paid+reversed bill, find active successors by reference_number only
          billsMap.forEach((bill, billId) => {
            if (billsPaidBeforeAsOf.has(billId) && bill.status === 'reversed' && bill.reference_number) {
              const successorIds = activeByRef.get(bill.reference_number) || [];
              successorIds.forEach(successorId => {
                billsPaidBeforeAsOf.add(successorId);
                const successorBill = billsMap.get(successorId);
                if (successorBill) {
                  successorBill.isPaid = true;
                }
              });
            }
          });
        }
      }

      // Derive per-bill reconciliation from its payments (bill_payments table).
      // A bill is treated as reconciled when it is fully paid (cent-precise) AND
      // every bill_payment that paid it is reconciled. This makes the green check
      // on a bill row reflect bank-clearing reality, since the bank cleared the
      // payment, not the bill row itself.
      const billDerivedReconciled = new Map<string, boolean>();
      if (billIds.length > 0) {
        const allocs = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('bill_payment_allocations')
              .select('bill_id, amount_allocated, bill_payments:bill_payment_id(reconciled, reconciliation_id, reconciliation_date)')
              .in('bill_id', chunk),
          billIds
        );
        const paidCentsByBill = new Map<string, number>();
        const allRecByBill = new Map<string, boolean>();
        const hasAnyPayment = new Set<string>();
        (allocs || []).forEach((a: any) => {
          const bid = a.bill_id;
          hasAnyPayment.add(bid);
          const cents = Math.round(Number(a.amount_allocated || 0) * 100);
          paidCentsByBill.set(bid, (paidCentsByBill.get(bid) || 0) + cents);
          const bp = a.bill_payments || {};
          const recd = !!(bp.reconciled || bp.reconciliation_id || bp.reconciliation_date);
          const prev = allRecByBill.has(bid) ? allRecByBill.get(bid)! : true;
          allRecByBill.set(bid, prev && recd);
        });
        billsMap.forEach((bill: any, bid: string) => {
          if (!hasAnyPayment.has(bid)) return;
          const totalCents = Math.round(Number(bill.total_amount || 0) * 100);
          const paidCents = paidCentsByBill.get(bid) || 0;
          const allRec = allRecByBill.get(bid) === true;
          if (totalCents > 0 && paidCents >= totalCents && allRec) {
            billDerivedReconciled.set(bid, true);
          }
        });
      }
      // Attach to billsMap for use during row construction
      billsMap.forEach((bill: any, bid: string) => {
        bill.derivedReconciled = billDerivedReconciled.get(bid) === true;
      });

      // Collect all unique cost_code_ids and account_ids for lookup (declared early for consolidated payments)
      const allCostCodeIds = new Set<string>();
      const allAccountIds = new Set<string>();

      // ========== FETCH CONSOLIDATED BILL PAYMENTS ==========
      // Fetch from bill_payments table to detect multi-bill payments
      let consolidatedPaymentsQuery = supabase
        .from('bill_payments')
        .select(`
          id,
          payment_date,
          payment_account_id,
          vendor_id,
          total_amount,
          check_number,
          memo,
          reconciled,
          reconciliation_id,
          reconciliation_date,
          created_at
        `)
        .eq('payment_account_id', accountId)
        .is('reversed_at', null);

      if (projectId) {
        consolidatedPaymentsQuery = consolidatedPaymentsQuery.eq('project_id', projectId);
      } else {
        consolidatedPaymentsQuery = consolidatedPaymentsQuery.is('project_id', null);
      }

      if (asOfDate) {
        consolidatedPaymentsQuery = consolidatedPaymentsQuery.lte('payment_date', asOfDate.toISOString().split('T')[0]);
      }

      const { data: consolidatedPayments } = await consolidatedPaymentsQuery;

      // Build allocation maps for consolidated payments
      const allocationsByPaymentId = new Map<string, IncludedBillPayment[]>();
      const billIdsInConsolidatedPayments = new Set<string>();
      let vendorNamesForConsolidated = new Map<string, string>();
      const firstLineByBillForConsolidated = new Map<string, { cost_code_id: string | null; account_id: string | null; memo: string | null }>();
      const allLinesByBillForConsolidated = new Map<string, { cost_code_id: string | null; account_id: string | null; amount: number }[]>();
      // Per-bill bank-line reconciliation status (source of truth: journal_entry_lines on this bank account
      // for journal entries of source_type='bill_payment' and source_id=<bill_id>). The bill_payments.reconciled
      // flag is unreliable in legacy data, so we trust the bank-side JE line instead.
      const bankReconByBillId = new Map<string, { reconciled: boolean; reconciliation_date: string | null }>();
      // Per-payment event timestamp from the bank-side journal entry. Keyed by
      // `${bill_id}|${entry_date}|${amountCents}`. Used to order payments that share a payment_date.
      const paymentEventTsMap = new Map<string, string>();

      if (consolidatedPayments && consolidatedPayments.length > 0) {
        const consolidatedPaymentIds = consolidatedPayments.map(cp => cp.id);
        
        // Fetch allocations
        const billPaymentAllocations = await batchedIn<any>(
          (chunk) =>
            supabase
              .from('bill_payment_allocations')
              .select(`
                id,
                bill_payment_id,
                bill_id,
                amount_allocated,
                bills:bill_id (reference_number)
              `)
              .in('bill_payment_id', chunk),
          consolidatedPaymentIds
        );


        // Group allocations by payment id (accountDisplay will be populated after costCodesMap/accountsDisplayMap are ready)
        if (billPaymentAllocations) {
          billPaymentAllocations.forEach(alloc => {
            const bill = alloc.bills as unknown as { reference_number: string | null } | null;
            const summary: IncludedBillPayment = {
              bill_id: alloc.bill_id,
              reference_number: bill?.reference_number || null,
              amount_allocated: Number(alloc.amount_allocated),
              accountDisplay: null // Will be populated after maps are ready
            };
            const existing = allocationsByPaymentId.get(alloc.bill_payment_id) || [];
            existing.push(summary);
            allocationsByPaymentId.set(alloc.bill_payment_id, existing);
            billIdsInConsolidatedPayments.add(alloc.bill_id);
          });
        }

        // Fetch vendor names for consolidated payments
        const vendorIds = [...new Set(consolidatedPayments.map(cp => cp.vendor_id))];
        if (vendorIds.length > 0) {
          const vendorData = await batchedIn<any>(
            (chunk) =>
              supabase.from('companies').select('id, company_name').in('id', chunk),
            vendorIds
          );
          vendorData?.forEach(v => vendorNamesForConsolidated.set(v.id, v.company_name));
        }


        // Fetch primary account/cost code for display (from first bill's first line)
        const allBillIdsInPayments = [...billIdsInConsolidatedPayments];
        if (allBillIdsInPayments.length > 0) {
          const billLinesData = await batchedIn<any>(
            (chunk) =>
              supabase
                .from('bill_lines')
                .select('bill_id, line_number, cost_code_id, account_id, memo, amount')
                .in('bill_id', chunk)
                .order('line_number', { ascending: true }),
            allBillIdsInPayments
          );


          // Group by bill_id: take first line for cost code/account, and the
          // first non-empty memo (bill's user-facing Description). Also collect
          // every line into allLinesByBillForConsolidated for cost-code breakdown.
          (billLinesData || []).forEach(bl => {
            const existing = firstLineByBillForConsolidated.get(bl.bill_id);
            if (!existing) {
              firstLineByBillForConsolidated.set(bl.bill_id, {
                cost_code_id: bl.cost_code_id,
                account_id: bl.account_id,
                memo: bl.memo && String(bl.memo).trim().length > 0 ? bl.memo : null,
              });
            } else if (!existing.memo && bl.memo && String(bl.memo).trim().length > 0) {
              existing.memo = bl.memo;
            }
            const arr = allLinesByBillForConsolidated.get(bl.bill_id) || [];
            arr.push({ cost_code_id: bl.cost_code_id, account_id: bl.account_id, amount: Number(bl.amount || 0) });
            allLinesByBillForConsolidated.set(bl.bill_id, arr);
          });

          // Collect cost code/account IDs for lookup (across ALL lines)
          allLinesByBillForConsolidated.forEach(lines => {
            lines.forEach(l => {
              if (l.cost_code_id) allCostCodeIds.add(l.cost_code_id);
              if (l.account_id) allAccountIds.add(l.account_id);
            });
          });

          // Fetch reconciliation status from this bank account's journal_entry_lines
          // for each bill in the consolidated payments. This is the true cleared-state.
          const bankJeLines = await batchedIn<any>(
            (chunk) =>
              supabase
                .from('journal_entry_lines')
                .select(`reconciled, reconciliation_id, reconciliation_date, debit, credit,
                  journal_entries!inner(id, source_id, source_type, entry_date, created_at, is_reversal, reversed_at, reversed_by_id)`)
                .eq('account_id', accountId)
                .eq('journal_entries.source_type', 'bill_payment')
                .in('journal_entries.source_id', chunk),
            allBillIdsInPayments
          );
          (bankJeLines || []).forEach((jel: any) => {
            const je = jel.journal_entries || {};
            const billId = je.source_id;
            if (!billId) return;
            // Skip reversed / reversal JEs so they don't pollute either map.
            const isReversed = !!je.reversed_at || !!je.reversed_by_id || je.is_reversal === true;
            if (isReversed) return;

            // Capture event timestamp for ordering same-date payments. The bank-side
            // line credit (asset outflow) carries the payment amount.
            const amt = Number(jel.credit) || Number(jel.debit) || 0;
            if (amt > 0 && je.entry_date && je.created_at) {
              const key = `${billId}|${je.entry_date}|${Math.round(amt * 100)}`;
              if (!paymentEventTsMap.has(key)) paymentEventTsMap.set(key, je.created_at);
            }

            const isRecon = !!(jel.reconciled || jel.reconciliation_id || jel.reconciliation_date);
            const existing = bankReconByBillId.get(billId);
            if (!existing) {
              bankReconByBillId.set(billId, { reconciled: isRecon, reconciliation_date: jel.reconciliation_date || null });
            } else {
              // If multiple lines exist for the same bill on this account, treat as reconciled only if all are.
              existing.reconciled = existing.reconciled && isRecon;
              existing.reconciliation_date = existing.reconciliation_date || jel.reconciliation_date || null;
            }
          });
        }
      }

      // Client-side defensive filter: only show journal lines whose source records exist in the filtered maps
      // AND exclude bill_payment lines that belong to consolidated payments
      const filteredData = (data || []).filter((line: any) => {
        const st = line.journal_entries.source_type;
        const sid = line.journal_entries.source_id;
        if (st === 'deposit') return depositsMap.has(sid);
        if (st === 'check') return checksMap.has(sid);
        if (st === 'credit_card') return creditCardsMap.has(sid);
        if (st === 'bill') return billsMap.has(sid);
        // Suppress bill_payment lines if the bill is part of a consolidated payment
        if (st === 'bill_payment') {
          if (billIdsInConsolidatedPayments.has(sid)) return false;
          return billsMap.has(sid);
        }
        return true; // keep manual types
      });

      // From journal entry lines
      filteredData.forEach((line: any) => {
        if (line.cost_code_id) allCostCodeIds.add(line.cost_code_id);
      });

      // From checks
      checksMap.forEach((check: any) => {
        (check.check_lines || []).forEach((cl: any) => {
          if (cl.cost_code_id) allCostCodeIds.add(cl.cost_code_id);
          if (cl.account_id) allAccountIds.add(cl.account_id);
        });
      });

      // From deposits
      depositsMap.forEach((deposit: any) => {
        (deposit.deposit_lines || []).forEach((dl: any) => {
          if (dl.cost_code_id) allCostCodeIds.add(dl.cost_code_id);
          if (dl.account_id) allAccountIds.add(dl.account_id);
        });
      });

      // From credit cards
      creditCardsMap.forEach((cc: any) => {
        (cc.credit_card_lines || []).forEach((cl: any) => {
          if (cl.cost_code_id) allCostCodeIds.add(cl.cost_code_id);
          if (cl.account_id) allAccountIds.add(cl.account_id);
        });
      });

      // From bills
      billsMap.forEach((bill: any) => {
        if (bill.firstLineCostCodeId) allCostCodeIds.add(bill.firstLineCostCodeId);
        if (bill.firstLineAccountId) allAccountIds.add(bill.firstLineAccountId);
      });

      // Fetch cost codes
      let costCodesMap = new Map<string, string>();
      if (allCostCodeIds.size > 0) {
        const costCodesData = await batchedIn<any>(
          (chunk) =>
            supabase.from('cost_codes').select('id, code, name').in('id', chunk),
          Array.from(allCostCodeIds)
        );
        costCodesData?.forEach((cc: any) => {
          costCodesMap.set(cc.id, `${cc.code} - ${cc.name}`);
        });
      }

      // Fetch accounts for display
      let accountsDisplayMap = new Map<string, string>();
      if (allAccountIds.size > 0) {
        const accountsData = await batchedIn<any>(
          (chunk) =>
            supabase.from('accounts').select('id, code, name').in('id', chunk),
          Array.from(allAccountIds)
        );
        // Apply per-project name overrides when scoped to a project
        let overridesMap = new Map<string, string>();
        if (projectId) {
          const { data: ovr } = await supabase
            .from('project_account_overrides' as any)
            .select('account_id, display_name')
            .eq('project_id', projectId)
            .in('account_id', Array.from(allAccountIds));
          (ovr as any[])?.forEach((r: any) => {
            if (r?.account_id && r?.display_name) overridesMap.set(r.account_id, r.display_name);
          });
        }
        accountsData?.forEach((acc: any) => {
          const name = overridesMap.get(acc.id) ?? acc.name;
          accountsDisplayMap.set(acc.id, `${acc.code} - ${name}`);
        });
      }


      // Populate accountDisplay for consolidated bill payment allocations now that maps are ready
      allocationsByPaymentId.forEach((allocations) => {
        allocations.forEach(alloc => {
          const firstLine = firstLineByBillForConsolidated.get(alloc.bill_id);
          if (firstLine) {
            if (firstLine.cost_code_id && costCodesMap.has(firstLine.cost_code_id)) {
              alloc.accountDisplay = costCodesMap.get(firstLine.cost_code_id) || null;
            } else if (firstLine.account_id && accountsDisplayMap.has(firstLine.account_id)) {
              alloc.accountDisplay = accountsDisplayMap.get(firstLine.account_id) || null;
            }
          }
        });
      });

      const transactions: Transaction[] = filteredData.map((line: any) => {
        let memo = line.memo;
        let reference = null;
        let description = line.memo; // Description always comes from the line memo
        let invoiceNumber: string | null = null;
        let reconciled = false;
        let reconciliation_date: string | null = null;
        let accountDisplay: string | null = null;
        let billStatus: string | null = null;
        let billAccountBreakdown: { label: string; amount: number }[] | undefined = undefined;
        let billAccountBreakdownTotal: number | undefined = undefined;

        // If this is a check, get reference from checks table
        if (line.journal_entries.source_type === 'check') {
          const check = checksMap.get(line.journal_entries.source_id);
          if (check) {
            memo = check.memo;
            reference = check.vendor_name || check.pay_to;
            reconciled = check.reconciled || !!check.reconciliation_id || !!check.reconciliation_date;
            reconciliation_date = check.reconciliation_date;
            // Use first check line memo as description (e.g., "Testing")
            description = check.firstLineMemo || description;
            // Get account from first check line - prefer cost code, then account
            const sortedLines = (check.check_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
            const firstLine = sortedLines[0];
            if (firstLine?.cost_code_id && costCodesMap.has(firstLine.cost_code_id)) {
              accountDisplay = costCodesMap.get(firstLine.cost_code_id) || null;
            } else if (firstLine?.account_id && accountsDisplayMap.has(firstLine.account_id)) {
              accountDisplay = accountsDisplayMap.get(firstLine.account_id) || null;
            }
          }
        }

        // If this is a deposit, get reference from deposits table
        if (line.journal_entries.source_type === 'deposit') {
          const deposit = depositsMap.get(line.journal_entries.source_id);
          if (deposit) {
            memo = deposit.memo;
            reference = deposit.receivedFrom;
            reconciled = deposit.reconciled || !!deposit.reconciliation_id || !!deposit.reconciliation_date;
            reconciliation_date = deposit.reconciliation_date;
            // Use first deposit line memo as description
            description = deposit.firstLineMemo || description;
            // Get cost code or account from first deposit line
            const sortedLines = (deposit.deposit_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
            const firstLine = sortedLines[0];
            if (firstLine?.cost_code_id && costCodesMap.has(firstLine.cost_code_id)) {
              accountDisplay = costCodesMap.get(firstLine.cost_code_id) || null;
            } else if (firstLine?.account_id && accountsDisplayMap.has(firstLine.account_id)) {
              accountDisplay = accountsDisplayMap.get(firstLine.account_id) || null;
            }
          }
        }

        // If this is a credit card transaction, get reference from credit_card_transactions table
        if (line.journal_entries.source_type === 'credit_card') {
          const cc = creditCardsMap.get(line.journal_entries.source_id);
          if (cc) {
            memo = cc.memo;
            reference = cc.vendor;
            reconciled = cc.reconciled || !!cc.reconciliation_id || !!cc.reconciliation_date;
            reconciliation_date = cc.reconciliation_date;
            // Use first credit card line memo as description
            description = cc.firstLineMemo || description;
            // Get account from first credit card line - prefer cost code, then account
            const sortedLines = (cc.credit_card_lines || []).sort((a: any, b: any) => a.line_number - b.line_number);
            const firstLine = sortedLines[0];
            if (firstLine?.cost_code_id && costCodesMap.has(firstLine.cost_code_id)) {
              accountDisplay = costCodesMap.get(firstLine.cost_code_id) || null;
            } else if (firstLine?.account_id && accountsDisplayMap.has(firstLine.account_id)) {
              accountDisplay = accountsDisplayMap.get(firstLine.account_id) || null;
            }
          }
        }

        // If this is a bill or bill payment, get vendor name from bills table
        // Track if bill is paid for filtering
        let isPaid: boolean | undefined = undefined;
        
        if (line.journal_entries.source_type === 'bill' || line.journal_entries.source_type === 'bill_payment') {
          const bill = billsMap.get(line.journal_entries.source_id);
          if (bill) {
            reference = bill.vendor_name;
            description = bill.firstLineMemo || line.memo || description;
            billStatus = bill.status || null;
            if (line.journal_entries.source_type === 'bill_payment') {
              // Per-payment reconciliation lives on the JE line (bank-account credit line).
              // Legacy fallback: if the JE line was never stamped but the parent bill carries
              // a reconciliation marker, treat the payment as cleared.
              const lineReconciled = line.reconciled || !!line.reconciliation_id || !!line.reconciliation_date;
              const billReconciled = bill.reconciled || !!bill.reconciliation_id || !!bill.reconciliation_date;
              reconciled = lineReconciled || billReconciled;
              reconciliation_date = line.reconciliation_date || bill.reconciliation_date;
            } else {
              reconciled = bill.reconciled || !!bill.reconciliation_id || !!bill.reconciliation_date || !!bill.derivedReconciled;
              reconciliation_date = bill.reconciliation_date;
            }
            isPaid = bill.isPaid;
            // Get account from first bill line - prefer cost code, then account
            if (bill.firstLineCostCodeId && costCodesMap.has(bill.firstLineCostCodeId)) {
              accountDisplay = costCodesMap.get(bill.firstLineCostCodeId) || null;
            } else if (bill.firstLineAccountId && accountsDisplayMap.has(bill.firstLineAccountId)) {
              accountDisplay = accountsDisplayMap.get(bill.firstLineAccountId) || null;
            }
            // Build cost-code breakdown grouped by visible label
            const _breakdownLabels: string[] = [];
            const _breakdownSums = new Map<string, number>();
            (bill.bill_lines || []).forEach((bl: any) => {
              let label: string | null = null;
              if (bl.cost_code_id && costCodesMap.has(bl.cost_code_id)) {
                label = costCodesMap.get(bl.cost_code_id) || null;
              } else if (bl.account_id && accountsDisplayMap.has(bl.account_id)) {
                label = accountsDisplayMap.get(bl.account_id) || null;
              }
              if (!label) label = 'Unassigned';
              if (!_breakdownSums.has(label)) _breakdownLabels.push(label);
              _breakdownSums.set(label, (_breakdownSums.get(label) || 0) + Number(bl.amount || 0));
            });
            billAccountBreakdown = _breakdownLabels.map(l => ({ label: l, amount: _breakdownSums.get(l) || 0 }));
            billAccountBreakdownTotal = billAccountBreakdown.reduce((s, b) => s + b.amount, 0);
            if (bill.reference_number) {
              invoiceNumber = String(bill.reference_number);
            }
          }
        }

        // For manual journal entries, use the line's own reconciliation data and cost code
        if (line.journal_entries.source_type === 'manual') {
          reference = line.journal_entries.description || null;
          reconciled = line.reconciled || !!line.reconciliation_id || !!line.reconciliation_date;
          reconciliation_date = line.reconciliation_date;
          // Use the journal entry line's cost code if available
          if (line.cost_code_id && costCodesMap.has(line.cost_code_id)) {
            accountDisplay = costCodesMap.get(line.cost_code_id) || null;
          }
        }

        // Derive 3-state status for the row.
        // - Bill (source_type === 'bill'): draft → pending; reconciled (own flag or derived from payments) → cleared; else approved.
        // - Bill payment / check / JE / CC / deposit: reconciled → cleared; else approved.
        let status: 'pending' | 'approved' | 'cleared' = 'approved';
        if (line.journal_entries.source_type === 'bill') {
          if (billStatus === 'draft') status = 'pending';
          else if (reconciled) status = 'cleared';
          else status = 'approved';
        } else {
          status = reconciled ? 'cleared' : 'approved';
        }

        return {
          source_id: line.journal_entries.source_id,
          line_id: line.id,
          journal_entry_id: line.journal_entries.id,
          date: line.journal_entries.entry_date,
          memo: memo,
          description: getTransactionDescription(description),
          reference: reference,
          invoiceNumber,
          accountDisplay: accountDisplay,
          source_type: line.journal_entries.source_type,
          debit: line.debit || 0,
          credit: line.credit || 0,
          created_at: line.journal_entries.created_at,
          reconciled: reconciled,
          reconciliation_date: reconciliation_date,
          isPaid: isPaid,
          status,
          accountBreakdown: billAccountBreakdown,
          accountBreakdownTotal: billAccountBreakdownTotal,
        };
      });

      // ========== CREATE SYNTHETIC CONSOLIDATED BILL PAYMENT ROWS ==========
      if (consolidatedPayments && consolidatedPayments.length > 0) {
        consolidatedPayments.forEach(cp => {
          const allocations = allocationsByPaymentId.get(cp.id) || [];
          const vendorName = vendorNamesForConsolidated.get(cp.vendor_id) || 'Unknown Vendor';
          
          // Get primary account display from first bill's first line
          let accountDisplay: string | null = null;
          if (allocations.length > 0) {
            const firstBillId = allocations[0].bill_id;
            const firstLine = firstLineByBillForConsolidated.get(firstBillId);
            if (firstLine) {
              if (firstLine.cost_code_id && costCodesMap.has(firstLine.cost_code_id)) {
                accountDisplay = costCodesMap.get(firstLine.cost_code_id) || null;
              } else if (firstLine.account_id && accountsDisplayMap.has(firstLine.account_id)) {
                accountDisplay = accountsDisplayMap.get(firstLine.account_id) || null;
              }
            }
          }

          // Description = original bill's first line memo(s), joined for multi-bill.
          // Never show bill_payments.memo (it may be system text like "Backfilled from JE ...").
          const billMemos: string[] = [];
          allocations.forEach((a) => {
            const fl = firstLineByBillForConsolidated.get(a.bill_id);
            if (fl?.memo && !billMemos.includes(fl.memo)) billMemos.push(fl.memo);
          });
          const memoText = billMemos.length > 0 ? billMemos.join('; ') : null;
          const refs = [...new Set(allocations.map(a => a.reference_number).filter(Boolean) as string[])];
          const refText = refs.length > 0 ? refs.join(', ') : null;
          const consolidatedDescription = memoText;

          // Derive reconciliation as a UNION of two signals (legacy data is out of sync in both
          // directions): (a) bill_payments.reconciled / reconciliation_id / reconciliation_date,
          // OR (b) any bank-side journal_entry_line for the payment's bills is reconciled.
          let bankAnyRecon = false;
          let bankReconDate: string | null = null;
          allocations.forEach((a) => {
            const br = bankReconByBillId.get(a.bill_id);
            if (br?.reconciled) {
              bankAnyRecon = true;
              if (br.reconciliation_date && !bankReconDate) bankReconDate = br.reconciliation_date;
            }
          });
          const cpFlagRecon = !!(cp.reconciled || cp.reconciliation_id || cp.reconciliation_date);
          const isReconciled = cpFlagRecon || bankAnyRecon;
          const reconciliationDateForRow = cp.reconciliation_date || bankReconDate || null;

          // Build cost-code breakdown across every line of every bill in this payment
          const cpLabels: string[] = [];
          const cpSums = new Map<string, number>();
          allocations.forEach(a => {
            const lines = allLinesByBillForConsolidated.get(a.bill_id) || [];
            lines.forEach(l => {
              let label: string | null = null;
              if (l.cost_code_id && costCodesMap.has(l.cost_code_id)) {
                label = costCodesMap.get(l.cost_code_id) || null;
              } else if (l.account_id && accountsDisplayMap.has(l.account_id)) {
                label = accountsDisplayMap.get(l.account_id) || null;
              }
              if (!label) label = 'Unassigned';
              if (!cpSums.has(label)) cpLabels.push(label);
              cpSums.set(label, (cpSums.get(label) || 0) + l.amount);
            });
          });
          const cpBreakdown = cpLabels.map(l => ({ label: l, amount: cpSums.get(l) || 0 }));
          const cpBreakdownTotal = cpBreakdown.reduce((s, b) => s + b.amount, 0);

          // Prefer the matched bank-side JE timestamp so same-date payments order correctly.
          // bill_payments.created_at can be identical across payments (e.g. backfilled rows),
          // which breaks Previous Payments math in the detail dialog.
          let eventTs: string | null = null;
          if (allocations.length > 0) {
            const totalCents = Math.round(Number(cp.total_amount) * 100);
            for (const a of allocations) {
              const key = `${a.bill_id}|${cp.payment_date}|${totalCents}`;
              const ts = paymentEventTsMap.get(key);
              if (ts) { eventTs = ts; break; }
            }
            // Fallback: try per-allocation amount (multi-bill payments split per line)
            if (!eventTs) {
              for (const a of allocations) {
                const key = `${a.bill_id}|${cp.payment_date}|${Math.round(Number(a.amount_allocated) * 100)}`;
                const ts = paymentEventTsMap.get(key);
                if (ts) { eventTs = ts; break; }
              }
            }
          }

          const syntheticRow: Transaction = {
            source_id: cp.id,
            line_id: `consolidated:${cp.id}`,
            journal_entry_id: `consolidated:${cp.id}`,
            date: cp.payment_date,
            memo: cp.memo,
            description: getTransactionDescription(consolidatedDescription),
            reference: vendorName,
            invoiceNumber: refText,
            accountDisplay: accountDisplay,
            source_type: 'consolidated_bill_payment',
            debit: 0,
            credit: Number(cp.total_amount),
            created_at: eventTs || cp.created_at || new Date().toISOString(),
            reconciled: isReconciled,
            reconciliation_date: reconciliationDateForRow,
            isPaid: true,
            status: isReconciled ? 'cleared' : 'approved',
            includedBillPayments: allocations,
            consolidatedTotalAmount: Number(cp.total_amount),
            accountBreakdown: cpBreakdown.length > 1 ? cpBreakdown : undefined,
            accountBreakdownTotal: cpBreakdown.length > 1 ? cpBreakdownTotal : undefined,
          };
          
          transactions.push(syntheticRow);
        });
      }

      // Balance sheet accounts carry no address: show one row per entry + description.
      if (accountType === 'asset' || accountType === 'liability' || accountType === 'equity') {
        const grouped = groupBalanceSheetDetailLines(transactions);
        transactions.length = 0;
        transactions.push(...grouped);
      }

      // Fully deterministic sort: date, then created_at, then journal_entry_id, then line_id
      transactions.sort((a, b) => {
        const dateA = new Date(`${a.date}T00:00:00`).getTime();
        const dateB = new Date(`${b.date}T00:00:00`).getTime();

        // Primary: date
        const dateDiff = sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
        if (dateDiff !== 0) return dateDiff;

        // Secondary: created_at
        const createdA = new Date(a.created_at).getTime();
        const createdB = new Date(b.created_at).getTime();
        const createdDiff = sortOrder === 'desc' ? createdB - createdA : createdA - createdB;
        if (createdDiff !== 0) return createdDiff;

        // Tertiary: journal_entry_id (string compare)
        if (a.journal_entry_id !== b.journal_entry_id) {
          if (sortOrder === 'desc') {
            return a.journal_entry_id < b.journal_entry_id ? 1 : -1;
          } else {
            return a.journal_entry_id < b.journal_entry_id ? -1 : 1;
          }
        }

        // Quaternary: line_id (string compare)
        if (a.line_id !== b.line_id) {
          if (sortOrder === 'desc') {
            return a.line_id < b.line_id ? 1 : -1;
          } else {
            return a.line_id < b.line_id ? -1 : 1;
          }
        }

        return 0;
      });

      return transactions;
    },
    enabled: !!accountId && open,
    placeholderData: keepPreviousData,
  });

  // Refetch reports when dialog closes to ensure immediate updates
  useEffect(() => {
    if (prevOpenRef.current && !open) {
      // Dialog just closed => refresh reports and transactions
      queryClient.invalidateQueries({ queryKey: ["account-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["balance-sheet"] });
      queryClient.invalidateQueries({ queryKey: ["income-statement"] });

      // Force immediate refetch to ensure UI updates without waiting
      queryClient.refetchQueries({ queryKey: ["balance-sheet"] });
      queryClient.refetchQueries({ queryKey: ["income-statement"] });
    }
    prevOpenRef.current = open;
  }, [open, queryClient]);

  const handleReversePayment = async (transaction: Transaction) => {
    if (!canDeleteBills) return;
    const { toast } = await import("@/hooks/use-toast");

    if (transaction.reconciled) {
      toast({
        title: "Cannot Delete",
        description: "This payment is reconciled. Undo the reconciliation first.",
        variant: "destructive",
      });
      return;
    }

    if (isDateLocked(transaction.date)) {
      toast({
        title: "Books are Closed",
        description: `This payment is dated on or before ${latestClosedDate ? format(new Date(`${latestClosedDate}T00:00:00`), 'PP') : 'the closed period'} and cannot be deleted. You must reopen the accounting period first.`,
        variant: "destructive",
      });
      return;
    }

    const queryKey = ['account-transactions', accountId, projectId, sortOrder] as const;
    const previous = queryClient.getQueryData<Transaction[]>(queryKey);
    queryClient.setQueryData<Transaction[]>(queryKey, (old) =>
      (old || []).filter(t => t.line_id !== transaction.line_id)
    );

    try {
      const { error } = await supabase.rpc('delete_consolidated_bill_payment' as any, {
        bill_payment_id_param: transaction.source_id,
      });
      if (error) throw error;

      toast({
        title: "Payment Deleted",
        description: "The payment was deleted. The bills it paid are back in Approved as unpaid.",
      });

      queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
      queryClient.invalidateQueries({ queryKey: ['journal-entries'] });
      queryClient.invalidateQueries({ queryKey: ['bills'] });
      queryClient.invalidateQueries({ queryKey: ['bills-for-approval-v3'] });
      queryClient.invalidateQueries({ queryKey: ['bills-for-payment'] });
      queryClient.invalidateQueries({ queryKey: ['bill-approval-counts'] });
      queryClient.invalidateQueries({ queryKey: ['bill-counts'] });
      queryClient.invalidateQueries({ queryKey: ['bill-payments-reconciliation'] });
      queryClient.invalidateQueries({ queryKey: ['reconciliation-transactions'] });
      queryClient.refetchQueries({ queryKey: ['account-transactions'] });
    } catch (error: any) {
      console.error('Error deleting payment:', error);
      queryClient.setQueryData(queryKey, previous);
      toast({
        title: "Error",
        description: error?.message || "Failed to delete payment. Please try again.",
        variant: "destructive",
      });
    }
  };


  const handleDelete = async (transaction: Transaction) => {
    if (!canDeleteBills) return;
    
    // CRITICAL: Never allow deletion of reconciled transactions
    if (transaction.reconciled) {
      console.error('Cannot delete reconciled transaction');
      const { toast } = await import("@/hooks/use-toast");
      toast({
        title: "Cannot Delete",
        description: "This transaction is reconciled and cannot be deleted.",
        variant: "destructive",
      });
      return;
    }

    // CRITICAL: Never allow deletion of transactions in closed periods
    if (isDateLocked(transaction.date)) {
      console.error('Cannot delete transaction in closed period');
      const { toast } = await import("@/hooks/use-toast");
      toast({
        title: "Books are Closed",
        description: `This transaction is dated on or before ${latestClosedDate ? format(new Date(`${latestClosedDate}T00:00:00`), 'PP') : 'the closed period'} and cannot be deleted. You must reopen the accounting period first.`,
        variant: "destructive",
      });
      return;
    }

    // Compute query key for optimistic update
    const queryKey = ['account-transactions', accountId, projectId, sortOrder] as const;
    
    // Snapshot current data
    const previous = queryClient.getQueryData<Transaction[]>(queryKey);
    
    // Optimistically remove the row
    queryClient.setQueryData<Transaction[]>(queryKey, (old) => 
      (old || []).filter(t => t.line_id !== transaction.line_id)
    );

    try {
      if (transaction.source_type === 'check') {
        await deleteCheck.mutateAsync(transaction.source_id);
      } else if (transaction.source_type === 'deposit') {
        await deleteDeposit.mutateAsync(transaction.source_id);
      } else if (transaction.source_type === 'credit_card') {
        await deleteCreditCard.mutateAsync(transaction.source_id);
      } else if (transaction.source_type === 'manual') {
        await deleteManualJournalEntry.mutateAsync(transaction.journal_entry_id);
      } else if (transaction.source_type === 'bill_payment') {
        // Reverse the payment instead of deleting the bill
        const { error } = await supabase.rpc('reverse_bill_payment', {
          journal_entry_id_param: transaction.journal_entry_id
        });
        if (error) throw error;
        
        const { toast } = await import("@/hooks/use-toast");
        toast({
          title: "Payment Reversed",
          description: "The payment has been reversed and the bill balance has been restored.",
        });
      } else if (transaction.source_type === 'bill') {
        const { error } = await supabase.rpc('delete_bill_with_journal_entries', {
          bill_id_param: transaction.source_id
        });
        if (error) throw error;
      }
      
      // On success, invalidate and refetch all related queries
      queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
      queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
      queryClient.invalidateQueries({ queryKey: ['journal-entries'] });
      queryClient.invalidateQueries({ queryKey: ['bills-for-payment'] });
      queryClient.invalidateQueries({ queryKey: ['bill-approval-counts'] });
      queryClient.refetchQueries({ queryKey: ['account-transactions'] });
    } catch (error) {
      console.error('Error deleting transaction:', error);
      // Roll back optimistic update on error
      queryClient.setQueryData(queryKey, previous);
      
      const { toast } = await import("@/hooks/use-toast");
      toast({
        title: "Error",
        description: "Failed to delete transaction. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleEditTransaction = (txn: Transaction) => {
    if (txn.source_type === 'bill') {
      setEditingBillId(txn.source_id);
    } else if (txn.source_type === 'deposit') {
      setEditingDepositId(txn.source_id);
    } else if (txn.source_type === 'check') {
      setEditingCheckId(txn.source_id);
    }
  };

  const handleEditDialogClose = () => {
    setEditingBillId(null);
    queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
    queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
    queryClient.invalidateQueries({ queryKey: ['income-statement'] });
  };

  const handleEditDepositDialogClose = () => {
    setEditingDepositId(null);
    queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
    queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
    queryClient.invalidateQueries({ queryKey: ['income-statement'] });
  };
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatAmountWithSign = (amount: number) => {
    const absAmount = Math.abs(amount);
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(absAmount);
    
    if (amount < 0) {
      return <span className="text-destructive">({formatted})</span>;
    }
    return formatted;
  };

  const formatTransactionAmount = (txn: Transaction, accType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense') => {
    // Calculate net amount based on account type
    // For assets/expenses: debit increases (positive), credit decreases (negative)
    // For liabilities/equity/revenue: credit increases (positive), debit decreases (negative)
    let amount: number;
    if (accType === 'asset' || accType === 'expense') {
      amount = txn.debit - txn.credit;
    } else {
      amount = txn.credit - txn.debit;
    }

    const absAmount = Math.abs(amount);
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(absAmount);

    if (amount < 0) {
      return <span className="text-destructive">({formatted})</span>;
    }
    return <span className="text-foreground">{formatted}</span>;
  };

  const calculateRunningBalance = (txns: Transaction[], startingBalance = 0) => {
    let balance = startingBalance;
    return txns.map((txn) => {
      // For assets and expenses: debit increases, credit decreases
      // For liabilities, equity, revenue: credit increases, debit decreases
      if (accountType === 'asset' || accountType === 'expense') {
        balance += txn.debit - txn.credit;
      } else {
        balance += txn.credit - txn.debit;
      }
      return balance;
    });
  };

  // Filter transactions based on hidePaid toggle, date range, and search
  const displayedTransactions = transactions?.filter(txn => {
    // If hidePaid is on, filter out paid bill and bill_payment transactions
    if (hidePaid && (txn.source_type === 'bill' || txn.source_type === 'bill_payment' || txn.source_type === 'consolidated_bill_payment')) {
      if (txn.isPaid) return false;
    }
    
    // Date range filter
    if (!isWithinAccountDateRange(txn.date, dateFrom, dateTo)) return false;
    
    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().replace(/[$]/g, "").trim();
      const amt = Math.abs(Number(txn.debit || 0) - Number(txn.credit || 0));
      const searchFields = [
        txn.reference, txn.invoiceNumber, txn.accountDisplay, txn.description, txn.memo, txn.source_type,
        ...(txn.includedBillPayments || []).map(b => b.reference_number),
        amt.toFixed(2), amt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      ];
      if (!searchFields.some(val => val?.toLowerCase().includes(q))) return false;
    }
    
    return true;
  }) || [];

  // Compute opening balance from transactions before the dateFrom filter
  let openingBalance = 0;
  if (dateFrom && transactions) {
    transactions.forEach(txn => {
      if (isBeforeAccountDateRange(txn.date, dateFrom)) {
        if (accountType === 'asset' || accountType === 'expense') {
          openingBalance += txn.debit - txn.credit;
        } else {
          openingBalance += txn.credit - txn.debit;
        }
      }
    });
    openingBalance = Math.round(openingBalance * 100) / 100;
  }

  const balances = calculateRunningBalance(displayedTransactions, openingBalance);

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-7xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader className="py-3">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base">
              {accountCode} - {accountName}
            </DialogTitle>
            
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">From</span>
              <DateInputPicker
                date={dateFrom}
                onDateChange={setDateFrom}
                liveFilter
                label="From date"
              />
              <span className="text-sm text-muted-foreground">To</span>
              <DateInputPicker
                date={dateTo}
                onDateChange={setDateTo}
                liveFilter
                label="To date"
              />
              {(dateFrom || dateTo) && (
                <button
                  onClick={() => { setDateFrom(undefined); setDateTo(undefined); }}
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  Clear
                </button>
              )}
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 w-52 pl-8"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                onClick={async () => {
                  const blob = await pdf(
                    <AccountDetailPdfDocument
                      accountLabel={`${accountCode} - ${accountName}`}
                      dateFrom={dateFrom}
                      dateTo={dateTo}
                      rows={displayedTransactions}
                      balances={balances}
                      accountType={accountType}
                      openingBalance={openingBalance}
                    />
                  ).toBlob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  const stamp = new Date().toISOString().slice(0, 10);
                  link.download = `AccountDetail-${accountCode}-${stamp}.pdf`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                }}
              >
                <Printer className="h-4 w-4 mr-1" />
                Print
              </Button>
              {isAccountsPayable && (
                <>
                  <Label htmlFor="hide-paid-toggle" className="text-sm text-muted-foreground cursor-pointer">
                    Hide Paid
                  </Label>
                  <Switch
                    id="hide-paid-toggle"
                    checked={hidePaid}
                    onCheckedChange={setHidePaid}
                  />
                </>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : displayedTransactions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {hidePaid && transactions && transactions.length > 0 
                ? "All bills are paid. Toggle off 'Hide Paid' to see all transactions."
                : "No transactions yet for this account."
              }
            </div>
          ) : (
            <Table className="text-xs" containerClassName="relative w-full">
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead className="w-28">Type</TableHead>
                  <TableHead className="w-24">Date</TableHead>
                  <TableHead className="w-36">Name</TableHead>
                  <TableHead className="w-52">Account</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-24 text-right">Amount</TableHead>
                  <TableHead className="w-24 text-right">Balance</TableHead>
                  <TableHead className="w-24 text-center">Status</TableHead>
                  <TableHead className="w-16 text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedTransactions.map((txn, index) => {
                  // Type label sourced from shared helper for consistency across financial dialogs
                  const getTypeLabel = getTransactionTypeLabel;

                  // Check if this is a consolidated payment with multiple bills
                  const isConsolidated = txn.source_type === 'consolidated_bill_payment';
                  const extraCount = isConsolidated && txn.includedBillPayments ? txn.includedBillPayments.length - 1 : 0;
                  
                  // Format currency for tooltip
                  const formatTooltipCurrency = (amount: number) => {
                    return new Intl.NumberFormat('en-US', {
                      style: 'currency',
                      currency: 'USD',
                      minimumFractionDigits: 2,
                    }).format(amount);
                  };

                  const editLocked = roleLoading || permissionsLoading || txn.reconciled || txn.status === 'cleared' || isDateLocked(txn.date) || !(isOwner || (txn.source_type === 'bill' || txn.source_type === 'bill_payment' || isConsolidated ? canEditBills : canAccessTransactions));
                  const inline = (field: Parameters<typeof InlineRegisterCell>[0]['field'], children: React.ReactNode) => <InlineRegisterCell field={field} transaction={txn} locked={editLocked}>{children}</InlineRegisterCell>;
                  return (
                    <TableRow key={txn.line_id} className="h-8 cursor-pointer hover:bg-muted/50" onClick={() => { setSelectedTransaction(txn); setSelectedTransactionBalance(balances[index]); }}>
              <TableCell className="px-2 py-1 whitespace-nowrap">
                <span className="text-xs">{getTypeLabel(txn.source_type)}</span>
                      </TableCell>
                      <TableCell className="px-2 py-1">
                        {inline('date', <span className="text-xs">{formatDateSafe(txn.date, 'MM/dd/yyyy')}</span>)}
                      </TableCell>
                      <TableCell className="px-2 py-1 max-w-[144px]">
                        {inline('name', <span className="text-xs truncate block" title={txn.reference || ''}>{txn.reference || '-'}</span>)}
                      </TableCell>
                      <TableCell className="px-2 py-1 max-w-[208px]">
                        {inline('account', isConsolidated && extraCount > 0 ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-xs cursor-help truncate block">
                                {txn.accountDisplay || '-'} <span className="text-muted-foreground">+{extraCount}</span>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" align="start" className="max-w-xs">
                              <div className="space-y-1">
                                <p className="font-medium text-xs mb-2">Included Bills:</p>
                                {(txn.includedBillPayments || [])
                                  .sort((a, b) => (a.accountDisplay || '').localeCompare(b.accountDisplay || ''))
                                  .map((bp) => (
                                  <div key={bp.bill_id} className="flex justify-between gap-4 text-xs">
                                    <span className="truncate max-w-[200px]">{bp.accountDisplay || 'Unknown Account'}</span>
                                    <span>{formatTooltipCurrency(bp.amount_allocated)}</span>
                                  </div>
                                ))}
                                <div className="border-t pt-1 mt-1 flex justify-between gap-4 text-xs font-medium">
                                  <span>Total</span>
                                  <span>{formatTooltipCurrency(txn.consolidatedTotalAmount || 0)}</span>
                                </div>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        ) : txn.accountBreakdown && txn.accountBreakdown.length > 1 ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-xs cursor-help truncate block">
                                {txn.accountDisplay || '-'} <span className="text-muted-foreground">+{txn.accountBreakdown.length - 1}</span>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" align="start" className="max-w-xs">
                              <div className="space-y-1">
                                <p className="font-medium text-xs mb-2">Included Cost Codes:</p>
                                {txn.accountBreakdown.map((b, i) => (
                                  <div key={`${b.label}-${i}`} className="flex justify-between gap-4 text-xs">
                                    <span className="truncate max-w-[200px]">{b.label}</span>
                                    <span>{formatTooltipCurrency(b.amount)}</span>
                                  </div>
                                ))}
                                <div className="border-t pt-1 mt-1 flex justify-between gap-4 text-xs font-medium">
                                  <span>Total</span>
                                  <span>{formatTooltipCurrency(txn.accountBreakdownTotal || 0)}</span>
                                </div>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-xs truncate block">{txn.accountDisplay || '-'}</span>
                            </TooltipTrigger>
                            <TooltipContent>{txn.accountDisplay || '-'}</TooltipContent>
                          </Tooltip>
                        ))}
                      </TableCell>
                      <TableCell className="px-2 py-1 max-w-0">
                        {inline('description', <span className="text-xs truncate block" title={txn.description || ''}>{txn.description || '-'}</span>)}
                      </TableCell>
              <TableCell className="px-2 py-1 text-right">
                {inline('amount', <span className="text-xs">{formatTransactionAmount(txn, accountType)}</span>)}
              </TableCell>
              <TableCell className="px-2 py-1 text-right">
                <span className="text-xs">{formatAmountWithSign(balances[index])}</span>
                      </TableCell>
                      <TableCell className="px-2 py-1 text-center">
                        <div className="flex items-center justify-center">
                          {(() => {
                            const s = txn.status || (txn.reconciled ? 'cleared' : 'approved');
                            // Bill payment rows (Bill Pmt - Check) show "Paid" instead of "Approved"
                            // when they haven't cleared the bank yet.
                            const isBillPayment =
                              txn.source_type === 'consolidated_bill_payment' ||
                              txn.source_type === 'bill_payment';
                            const cls =
                              s === 'cleared'
                                ? 'bg-green-100 text-green-800 border-green-200'
                                : s === 'pending'
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-blue-100 text-blue-800 border-blue-200';
                            const label =
                              s === 'cleared'
                                ? 'Cleared'
                                : s === 'pending'
                                ? 'Pending'
                                : isBillPayment
                                ? 'Paid'
                                : 'Approved';
                            return (
                              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cls}`}>
                                {s === 'cleared' && <Check className="h-3 w-3" />}
                                {label}
                              </span>
                            );
                          })()}
                        </div>
                      </TableCell>
                      <TableCell className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center">
                          {isDateLocked(txn.date) || txn.reconciled ? (
                            <div className="flex items-center gap-1 justify-center">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className="flex justify-center">
                                    <Lock className="h-4 w-4 text-red-600" />
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="left" align="center">
                                  {isDateLocked(txn.date) ? (
                                    <>
                                      <p className="font-medium">Books Closed</p>
                                      <p className="text-xs text-muted-foreground">Cannot be edited or deleted</p>
                                    </>
                                  ) : (
                                    <>
                                      <p className="font-medium">Transaction Reconciled</p>
                                      <p className="text-xs text-muted-foreground">Cannot be edited or deleted</p>
                                    </>
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          ) : canDeleteBills ? (
                            <TableRowActions actions={[
                              ...(['bill', 'deposit', 'check'].includes(txn.source_type) ? [{
                                label: txn.source_type === 'bill' ? 'Edit Bill' : txn.source_type === 'deposit' ? 'Edit Deposit' : 'Edit Check',
                                onClick: () => handleEditTransaction(txn),
                              }] : []),
                              ...(txn.source_type === 'consolidated_bill_payment' ? [{
                                label: 'Edit Description',
                                onClick: () => setEditDescriptionTxn(txn),
                              }] : []),
                              ...(txn.source_type === 'consolidated_bill_payment' ? [{
                                label: 'Delete',
                                onClick: () => handleReversePayment(txn),
                                variant: 'destructive' as const,
                                requiresConfirmation: true,
                                confirmTitle: 'Delete Payment',
                                confirmDescription: 'This payment will be deleted from the register. The bills it paid stay in the application and go back to Approved as unpaid. Continue?',
                              }] : []),

                              {
                                label: 'Delete',
                                onClick: () => handleDelete(txn),
                                variant: 'destructive' as const,
                                hidden: txn.source_type === 'consolidated_bill_payment',
                                requiresConfirmation: true,
                                confirmTitle: 'Delete Transaction',
                                confirmDescription: `Are you sure you want to delete this ${txn.source_type} transaction? This will remove all related journal entries and cannot be undone.`,
                              },
                            ]} />
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          
          {/* Summary section for Accounts Payable */}
          {isAccountsPayable && displayedTransactions.length > 0 && (() => {
            const billTransactions = displayedTransactions.filter(txn => txn.source_type === 'bill');
            const totalBillCount = billTransactions.length;
            const totalOutstanding = balances.length > 0 ? balances[balances.length - 1] : 0;
            return (
              <div className="mt-4 pt-4 border-t">
                <div className="text-sm text-muted-foreground">
                  <p>Total bills: {totalBillCount}</p>
                  <p>Total amount: {formatCurrency(totalOutstanding)}</p>
                </div>
              </div>
            );
          })()}
        </div>
      </DialogContent>
    </Dialog>

    {/* Edit Bill Dialog */}
    <EditBillDialog
      open={!!editingBillId}
      onOpenChange={handleEditDialogClose}
      billId={editingBillId || ''}
    />

    {/* Edit Deposit Dialog */}
    <EditDepositDialog
      open={!!editingDepositId}
      onOpenChange={handleEditDepositDialogClose}
      depositId={editingDepositId || ''}
    />

    {/* Edit Check Dialog */}
    <EditCheckDialog
      open={!!editingCheckId}
      onOpenChange={(open) => {
        if (!open) {
          setEditingCheckId(null);
          queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
          queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
          queryClient.invalidateQueries({ queryKey: ['income-statement'] });
        }
      }}
      checkId={editingCheckId || ''}
    />

    {/* Transaction Detail Dialog */}
    <TransactionDetailDialog
      transaction={selectedTransaction}
      balance={selectedTransactionBalance}
      accountType={accountType}
      open={!!selectedTransaction}
      onOpenChange={(open) => { if (!open) setSelectedTransaction(null); }}
      categoryLocked={!!selectedTransaction && isDateLocked(selectedTransaction.date)}
      onEditDescription={() => {
        if (selectedTransaction) {
          setEditDescriptionTxn(selectedTransaction);
        }
      }}
    />

    {/* Edit Description Dialog */}
    {editDescriptionTxn && (
      <EditDescriptionDialog
        open={!!editDescriptionTxn}
        onOpenChange={(open) => { if (!open) setEditDescriptionTxn(null); }}
        sourceType={editDescriptionTxn.source_type}
        sourceId={editDescriptionTxn.source_id}
        journalEntryId={editDescriptionTxn.journal_entry_id}
        currentDescription={editDescriptionTxn.description || editDescriptionTxn.memo || ''}
        onSaved={(newDescription) => {
          setSelectedTransaction(prev => prev ? { ...prev, description: newDescription } : null);
        }}
      />
    )}
    </>
  );
}
