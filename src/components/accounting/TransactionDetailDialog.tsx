import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Check, FileText, Loader2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateSafe } from "@/utils/dateOnly";
import { useUniversalFilePreviewContext } from "@/components/files/UniversalFilePreviewProvider";
import { getTransactionDescription as getLatestDescription } from "@/lib/transactionDescription";
import { useBillPOMatching } from "@/hooks/useBillPOMatching";
import { POStatusBadge, POStatus } from "@/components/bills/POStatusBadge";
import { EditTransactionCategory } from "./EditTransactionCategory";
import { useAccountingPermissions } from "@/hooks/useAccountingPermissions";
import { useUserRole } from "@/hooks/useUserRole";

interface Transaction {
  source_id: string;
  line_id: string;
  journal_entry_id: string;
  date: string;
  memo: string | null;
  description: string | null;
  reference: string | null;
  accountDisplay: string | null;
  costCodeDisplay?: string | null;
  source_type: string;
  debit: number;
  credit: number;
  created_at: string;
  reconciled: boolean;
  reconciliation_date?: string | null;
  isPaid?: boolean;
  includedBillPayments?: IncludedBillPayment[];
  consolidatedTotalAmount?: number;
}

interface IncludedBillPayment {
  id?: string | null;
  bill_payment_id?: string | null;
  source_id?: string | null;
  bill_id?: string | null;
}

interface Attachment {
  id: string;
  file_name: string;
  file_path: string;
  content_type: string | null;
  file_size: number;
}

interface TransactionDetailDialogProps {
  transaction: Transaction | null;
  balance: number;
  accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEditDescription?: () => void;
  categoryLocked?: boolean;
}

interface DetailItem {
  label: string;
  value: string;
  isDescription?: boolean;
  valueClassName?: string;
}

import { getTransactionTypeLabel as getTypeLabel } from "@/lib/transactionTypeLabel";

export function TransactionDetailDialog({
  transaction,
  balance,
  accountType,
  open,
  onOpenChange,
  onEditDescription,
  categoryLocked = false,
}: TransactionDetailDialogProps) {
  const [editingCategory, setEditingCategory] = useState(false);
  const [categoryUpdated, setCategoryUpdated] = useState<string | null>(null);
  const { canAccessTransactions, canEditBills } = useAccountingPermissions();
  const { isOwner } = useUserRole();
  const billCategory = ['bill', 'bill_payment', 'consolidated_bill_payment'].includes(transaction?.source_type);
  const canEditCategory = !categoryLocked && !transaction?.reconciled && (isOwner || (billCategory ? canEditBills : canAccessTransactions));
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [originalBillDescription, setOriginalBillDescription] = useState<string | null>(null);
  const [originalInvoiceNumbers, setOriginalInvoiceNumbers] = useState<string[]>([]);
  const [originalBillTotal, setOriginalBillTotal] = useState<number | null>(null);
  const [remainingBillBalance, setRemainingBillBalance] = useState<number | null>(null);
  const [previousPaymentsTotal, setPreviousPaymentsTotal] = useState<number | null>(null);
  const [billsForPO, setBillsForPO] = useState<Array<{ id: string; vendor_id: string; project_id?: string; total_amount: number; bill_lines: any[] }>>([]);
  const filePreview = useUniversalFilePreviewContext();

  const { data: poMatchingData } = useBillPOMatching(billsForPO);

  useEffect(() => {
    if (!transaction || !open) {
      setEditingCategory(false);
      setCategoryUpdated(null);
      setAttachments([]);
      setOriginalBillDescription(null);
      setOriginalInvoiceNumbers([]);
      setOriginalBillTotal(null);
      setRemainingBillBalance(null);
      setPreviousPaymentsTotal(null);
      setBillsForPO([]);
      return;
    }

    const fetchAttachments = async () => {
      setLoadingAttachments(true);
      try {
        let data: Attachment[] = [];
        const sourceType = transaction.source_type;
        const sourceId = transaction.source_id;

        if (sourceType === 'bill') {
          const { data: rows } = await supabase
            .from('bill_attachments')
            .select('id, file_name, file_path, content_type, file_size')
            .eq('bill_id', sourceId);
          data = rows || [];

          // Load bill + lines for PO matching
          const [{ data: billRow }, { data: lineRows }] = await Promise.all([
            supabase
              .from('bills')
              .select('id, vendor_id, project_id, total_amount')
              .eq('id', sourceId)
              .maybeSingle(),
            supabase
              .from('bill_lines')
              .select('cost_code_id, amount, purchase_order_id, purchase_order_line_id, po_reference, po_assignment')
              .eq('bill_id', sourceId),
          ]);
          if (billRow) {
            setBillsForPO([{
              id: billRow.id,
              vendor_id: billRow.vendor_id,
              project_id: billRow.project_id,
              total_amount: Number(billRow.total_amount) || 0,
              bill_lines: lineRows || [],
            }]);
          } else {
            setBillsForPO([]);
          }
        } else if (sourceType === 'bill_payment' || sourceType === 'consolidated_bill_payment') {
          // For bill payments, attachments live on the underlying bill(s).
          // Register bill_payment rows often store the original bill id as source_id,
          // while consolidated rows store the bill payment id and include bill_id allocations.
          const billIds = new Set<string>();
          const paymentIds = new Set<string>();

          if (sourceType === 'bill_payment') {
            billIds.add(sourceId);
            paymentIds.add(sourceId);
          } else {
            paymentIds.add(sourceId);
            if (Array.isArray(transaction.includedBillPayments)) {
              transaction.includedBillPayments.forEach((p) => {
                if (p?.bill_id) billIds.add(p.bill_id);
                if (p?.id) paymentIds.add(p.id);
                if (p?.bill_payment_id) paymentIds.add(p.bill_payment_id);
                if (p?.source_id) paymentIds.add(p.source_id);
              });
            }
          }

          // FAST PATH: fetch attachments immediately using known bill ids
          // so the user sees the bill without waiting for enrichment queries.
          if (billIds.size > 0) {
            const { data: fastRows } = await supabase
              .from('bill_attachments')
              .select('id, file_name, file_path, content_type, file_size')
              .in('bill_id', Array.from(billIds));
            if (fastRows && fastRows.length > 0) {
              setAttachments(fastRows);
              setLoadingAttachments(false);
            }
          }

          if (paymentIds.size > 0) {
            const { data: allocs } = await supabase
              .from('bill_payment_allocations')
              .select('bill_id')
              .in('bill_payment_id', Array.from(paymentIds));
            const allocationRows = (allocs || []) as Array<{ bill_id: string | null }>;
            allocationRows.forEach((a) => {
              if (a.bill_id) billIds.add(a.bill_id);
            });
          }

          if (billIds.size > 0) {
            const billIdArr = Array.from(billIds);
            const { data: rows } = await supabase
              .from('bill_attachments')
              .select('id, file_name, file_path, content_type, file_size')
              .in('bill_id', billIdArr);
            data = rows || [];

            const { data: billRows } = await supabase
              .from('bills')
              .select('id, reference_number, total_amount, amount_paid, vendor_id, project_id')
              .in('id', billIdArr);
            const invoices = (billRows || [])
              .map((b: { reference_number: string | null }) => b.reference_number)
              .filter((v): v is string => !!v && v.trim().length > 0);
            setOriginalInvoiceNumbers(Array.from(new Set(invoices)));

            const totalSum = (billRows || []).reduce(
              (sum: number, b: { total_amount: number | null }) => sum + (Number(b.total_amount) || 0),
              0,
            );
            // paidSum (cumulative across all payments) intentionally not used —
            // Balance is computed per-payment below using payment_date cutoff.
            setOriginalBillTotal(Math.round(totalSum * 100) / 100);

            // Per-payment history. For payments that share a payment_date (e.g. two
            // payments minutes apart on the same day), we order by the bank-side
            // journal entry created_at so "Previous Payments" reflects what was
            // actually paid before this row.
            const { data: allocRows } = await supabase
              .from('bill_payment_allocations')
              .select('amount_allocated, bill_payment_id, bill_id, bill_payments(payment_date)')
              .in('bill_id', billIdArr);

            // Fetch active (non-reversed) bill_payment journal entries for these bills
            // along with their lines so we can match each allocation to a JE timestamp.
            const { data: jeRows } = await supabase
              .from('journal_entries')
              .select('id, source_id, entry_date, created_at, journal_entry_lines(debit, credit)')
              .eq('source_type', 'bill_payment')
              .in('source_id', billIdArr)
              .eq('is_reversal', false)
              .is('reversed_at', null)
              .is('reversed_by_id', null);

            // Build event timestamp map keyed by `${bill_id}|${entry_date}|${amountCents}`.
            // amountCents uses the largest line amount in the JE, which equals the payment amount.
            const eventTsMap = new Map<string, string>();
            (jeRows || []).forEach((je: any) => {
              const lines = je.journal_entry_lines || [];
              let maxAmt = 0;
              lines.forEach((l: any) => {
                const d = Number(l.debit) || 0;
                const c = Number(l.credit) || 0;
                if (d > maxAmt) maxAmt = d;
                if (c > maxAmt) maxAmt = c;
              });
              if (maxAmt > 0 && je.source_id && je.entry_date && je.created_at) {
                const key = `${je.source_id}|${je.entry_date}|${Math.round(maxAmt * 100)}`;
                if (!eventTsMap.has(key)) eventTsMap.set(key, je.created_at);
              }
            });

            const txDate = transaction.date; // YYYY-MM-DD
            const txTs = transaction.created_at; // ISO timestamp
            let prevSum = 0;
            let currentAllocSum = 0;
            (allocRows || []).forEach((a: any) => {
              const pDate: string | undefined = a?.bill_payments?.payment_date;
              const amt = Number(a?.amount_allocated) || 0;
              if (!pDate) return;
              const key = `${a.bill_id}|${pDate}|${Math.round(amt * 100)}`;
              const evTs = eventTsMap.get(key);

              if (pDate < txDate) {
                prevSum += amt;
              } else if (pDate === txDate) {
                if (evTs && txTs && evTs < txTs) {
                  prevSum += amt;
                } else if (evTs && txTs && evTs === txTs) {
                  currentAllocSum += amt;
                } else if (paymentIds.has(a.bill_payment_id)) {
                  // Fallback when JE match is unavailable: trust the current payment id linkage.
                  currentAllocSum += amt;
                }
              }
            });
            const prevRounded = Math.round(prevSum * 100) / 100;
            const currentRounded = Math.round(currentAllocSum * 100) / 100;
            const currentPaymentAbs = Math.abs(Math.round((Number(transaction.debit) - Number(transaction.credit)) * 100) / 100);
            // Prefer the actual current allocation total when matched; fall back to row amount.
            const currentApplied = currentRounded > 0 ? currentRounded : currentPaymentAbs;
            setPreviousPaymentsTotal(prevRounded);
            setRemainingBillBalance(Math.round((totalSum - prevRounded - currentApplied) * 100) / 100);

            // Description is sourced from bill_lines.memo (the bill's line Description),
            // NOT bills.notes (which is the audit/notes log).
            const { data: lineRows } = await supabase
              .from('bill_lines')
              .select('bill_id, memo, line_number, cost_code_id, amount, purchase_order_id, purchase_order_line_id, po_reference, po_assignment')
              .in('bill_id', billIdArr)
              .order('line_number', { ascending: true });
            const firstMemoByBill = new Map<string, string>();
            const linesByBill = new Map<string, any[]>();
            (lineRows || []).forEach((l: any) => {
              if (!firstMemoByBill.has(l.bill_id) && l.memo && l.memo.trim().length > 0) {
                firstMemoByBill.set(l.bill_id, l.memo);
              }
              const arr = linesByBill.get(l.bill_id) || [];
              arr.push(l);
              linesByBill.set(l.bill_id, arr);
            });
            const memos = Array.from(firstMemoByBill.values());
            setOriginalBillDescription(memos.length > 0 ? Array.from(new Set(memos)).join('; ') : null);

            setBillsForPO((billRows || []).map((b: any) => ({
              id: b.id,
              vendor_id: b.vendor_id,
              project_id: b.project_id,
              total_amount: Number(b.total_amount) || 0,
              bill_lines: linesByBill.get(b.id) || [],
            })));
          }
        } else if (sourceType === 'check') {
          const { data: rows } = await supabase
            .from('check_attachments')
            .select('id, file_name, file_path, content_type, file_size')
            .eq('check_id', sourceId);
          data = rows || [];
        } else if (sourceType === 'deposit') {
          const { data: rows } = await supabase
            .from('deposit_attachments')
            .select('id, file_name, file_path, content_type, file_size')
            .eq('deposit_id', sourceId);
          data = rows || [];
        } else if (sourceType === 'credit_card') {
          const { data: rows } = await supabase
            .from('credit_card_attachments')
            .select('id, file_name, file_path, content_type, file_size')
            .eq('credit_card_id', sourceId);
          data = rows || [];
        } else if (sourceType === 'manual') {
          const { data: rows } = await supabase
            .from('journal_entry_attachments')
            .select('id, file_name, file_path, content_type, file_size')
            .eq('journal_entry_id', transaction.journal_entry_id);
          data = rows || [];
        }

        setAttachments(data);
      } catch (err) {
        console.error('Error fetching attachments:', err);
      } finally {
        setLoadingAttachments(false);
      }
    };

    fetchAttachments();
  }, [transaction, open]);

  if (!transaction) return null;

  const formatCurrency = (amount: number) => {
    const absAmount = Math.abs(amount);
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(absAmount);
    return amount < 0 ? `(${formatted})` : formatted;
  };

  let netAmount: number;
  if (accountType === 'asset' || accountType === 'expense') {
    netAmount = transaction.debit - transaction.credit;
  } else {
    netAmount = transaction.credit - transaction.debit;
  }

  const handleAttachmentClick = (attachment: Attachment) => {
    const sourceType = transaction.source_type;
    if (sourceType === 'bill' || sourceType === 'bill_payment' || sourceType === 'consolidated_bill_payment') {
      filePreview.openBillAttachment(attachment.file_path, attachment.file_name, {
        mimeType: attachment.content_type || undefined,
        size: attachment.file_size,
      });
    } else if (sourceType === 'check') {
      filePreview.openCheckAttachment(attachment.file_path, attachment.file_name, {
        mimeType: attachment.content_type || undefined,
        size: attachment.file_size,
      });
    } else if (sourceType === 'deposit') {
      filePreview.openDepositAttachment(attachment.file_path, attachment.file_name, {
        mimeType: attachment.content_type || undefined,
        size: attachment.file_size,
      });
    } else if (sourceType === 'credit_card') {
      filePreview.openCreditCardAttachment(attachment.file_path, attachment.file_name, {
        mimeType: attachment.content_type || undefined,
        size: attachment.file_size,
      });
    } else if (sourceType === 'manual') {
      filePreview.openJournalEntryAttachment(attachment.file_path, attachment.file_name, {
        mimeType: attachment.content_type || undefined,
        size: attachment.file_size,
      });
    }
  };

  const isBillPayment = transaction.source_type === 'bill_payment' || transaction.source_type === 'consolidated_bill_payment';
  const isBillLike = isBillPayment || transaction.source_type === 'bill';
  const attachmentSectionTitle = isBillPayment ? 'Original Bill' : 'Attachments';
  const emptyAttachmentMessage = isBillPayment ? 'No original bill found' : 'No attachments found';

  // Aggregate PO info across all underlying bills for this transaction
  const poAggregate = (() => {
    if (!isBillLike || !poMatchingData || poMatchingData.size === 0) {
      return { poNumbers: [] as string[], poAmount: 0, status: 'no_po' as POStatus, hasAny: false };
    }
    const seenPoIds = new Set<string>();
    const poNumbers: string[] = [];
    let poAmount = 0;
    const statuses = new Set<string>();
    let hasAny = false;
    poMatchingData.forEach((res) => {
      statuses.add(res.overall_status);
      res.matches.forEach((m) => {
        if (m.po_id && !seenPoIds.has(m.po_id)) {
          seenPoIds.add(m.po_id);
          if (m.po_number) poNumbers.push(m.po_number);
          poAmount += Number(m.po_amount) || 0;
          hasAny = true;
        }
      });
    });
    // Reduce overall status across bills: if all share one status use it; otherwise prefer escalations
    let status: POStatus = 'no_po';
    if (statuses.has('over_po') && statuses.has('matched')) status = 'numerous';
    else if (statuses.has('over_and_partial')) status = 'partial';
    else if (statuses.has('over_po')) status = 'over_po';
    else if (statuses.has('partial')) status = 'partial';
    else if (statuses.has('numerous')) status = 'numerous';
    else if (statuses.has('draw')) status = 'draw';
    else if (statuses.has('matched')) status = 'matched';
    return { poNumbers, poAmount: Math.round(poAmount * 100) / 100, status, hasAny };
  })();

  const details: DetailItem[] = isBillPayment
    ? [
        { label: 'Type', value: getTypeLabel(transaction.source_type) },
        { label: 'Date', value: formatDateSafe(transaction.date, 'MM/dd/yyyy') },
        { label: 'Name', value: transaction.reference || '-' },
        transaction.costCodeDisplay !== undefined
          ? { label: 'Cost Code', value: transaction.costCodeDisplay || '-' }
          : { label: 'Account', value: transaction.accountDisplay || '-' },
        {
          label: 'Description',
          value:
            getLatestDescription(originalBillDescription) ||
            getLatestDescription(transaction.description) ||
            '-',
          isDescription: true,
        },
        {
          label: 'Invoice',
          value: originalInvoiceNumbers.length > 0 ? originalInvoiceNumbers.join(', ') : '-',
        },
        {
          label: 'Original Bill',
          value: originalBillTotal !== null ? formatCurrency(originalBillTotal) : '-',
        },
        ...(previousPaymentsTotal !== null && previousPaymentsTotal > 0
          ? [{
              label: 'Previous Payments',
              value: `(${formatCurrency(previousPaymentsTotal)})`,
              valueClassName: 'text-destructive',
            }]
          : []),
        {
          label: 'Current Payment',
          value: `(${formatCurrency(Math.abs(netAmount))})`,
          valueClassName: 'text-destructive',
        },
        {
          label: 'Balance',
          value: remainingBillBalance !== null ? formatCurrency(remainingBillBalance) : '-',
        },
      ]
    : [
        { label: 'Type', value: getTypeLabel(transaction.source_type) },
        { label: 'Date', value: formatDateSafe(transaction.date, 'MM/dd/yyyy') },
        { label: 'Name', value: transaction.reference || '-' },
        transaction.costCodeDisplay !== undefined
          ? { label: 'Cost Code', value: transaction.costCodeDisplay || '-' }
          : { label: 'Account', value: transaction.accountDisplay || '-' },
        { label: 'Description', value: getLatestDescription(transaction.description) || '-', isDescription: true },
        { label: 'Debit', value: transaction.debit > 0 ? formatCurrency(transaction.debit) : '-' },
        { label: 'Credit', value: transaction.credit > 0 ? formatCurrency(transaction.credit) : '-' },
        { label: 'Amount', value: formatCurrency(netAmount) },
        { label: 'Balance', value: formatCurrency(balance) },
      ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{editingCategory ? 'Edit Account / Category' : 'Transaction Details'}</DialogTitle>
          <DialogDescription className="sr-only">
            Full details for this transaction
          </DialogDescription>
        </DialogHeader>

        {editingCategory ? <EditTransactionCategory
          sourceType={transaction.source_type} sourceId={transaction.source_id} journalEntryId={transaction.journal_entry_id}
          onClose={() => setEditingCategory(false)}
          onSaved={(label) => { setEditingCategory(false); setCategoryUpdated(label); }}
        /> : <div className="space-y-3">
          {/* Detail rows */}
          <div className="grid grid-cols-[120px_1fr] gap-y-2 gap-x-4 text-sm">
            {details.map((item) => (
              <div key={item.label} className="contents">
                <span className="text-muted-foreground font-medium">{item.label}</span>
                {(item.label === 'Account' || item.label === 'Cost Code') && canEditCategory ? (
                  <span className="break-words flex items-center gap-1">
                    {categoryUpdated || item.value}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><button aria-label="Account category actions" className="p-0.5 rounded hover:bg-muted ml-1 shrink-0"><MoreHorizontal className="h-4 w-4 text-muted-foreground" /></button></DropdownMenuTrigger>
                      <DropdownMenuContent align="start"><DropdownMenuItem onClick={() => setEditingCategory(true)}>Edit Account / Category</DropdownMenuItem></DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                ) : item.isDescription && onEditDescription ? (
                  <span className="break-words flex items-center gap-1">
                    {item.value}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-0.5 rounded hover:bg-muted ml-1 shrink-0">
                          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={onEditDescription}>
                          Edit Description
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                ) : (
                  <span className={`break-words${item.valueClassName ? ` ${item.valueClassName}` : ''}`}>{item.value}</span>
                )}
              </div>
            ))}
            {isBillLike && (
              <>
                <span className="text-muted-foreground font-medium">PO Number</span>
                <span className="break-words">
                  {poAggregate.poNumbers.length > 0 ? poAggregate.poNumbers.join(', ') : '-'}
                </span>
                <span className="text-muted-foreground font-medium">PO Amount</span>
                <span className="break-words">
                  {poAggregate.hasAny ? formatCurrency(poAggregate.poAmount) : '-'}
                </span>
                <span className="text-muted-foreground font-medium">PO Status</span>
                <span className="flex items-center">
                  <POStatusBadge status={poAggregate.status} />
                </span>
              </>
            )}
            <span className="text-muted-foreground font-medium">Cleared</span>
            <span className="flex items-center gap-1">
              {transaction.reconciled ? (
                <>
                  <Check className="h-4 w-4 text-green-600" />
                  <span>Yes</span>
                  {transaction.reconciliation_date && (
                    <span className="text-muted-foreground ml-1">
                      ({formatDateSafe(transaction.reconciliation_date, 'MM/dd/yyyy')})
                    </span>
                  )}
                </>
              ) : (
                <span>No</span>
              )}
            </span>
          </div>

          {/* Attachments section */}
          <div className="border-t pt-3">
            <h4 className="text-sm font-medium mb-2">{attachmentSectionTitle}</h4>
            {loadingAttachments ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading attachments...
              </div>
            ) : attachments.length === 0 ? (
              <p className="text-sm text-muted-foreground">{emptyAttachmentMessage}</p>
            ) : (
              <div className="space-y-1">
                {attachments.map((att) => (
                  <button
                    key={att.id}
                    onClick={() => handleAttachmentClick(att)}
                    className="flex items-center gap-2 w-full text-left px-2 py-1.5 rounded-md hover:bg-muted transition-colors text-sm"
                  >
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">{att.file_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  );
}
