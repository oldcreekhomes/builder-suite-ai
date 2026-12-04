import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { formatDateSafe } from "@/utils/dateOnly";
import { useAuth } from "@/hooks/useAuth";
import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { ArrowUpDown, Check, Lock, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useEffect } from "react";
import { TableRowActions } from "@/components/ui/table-row-actions";
import { useState, useMemo } from "react";
import { EditBillDialog } from "@/components/bills/EditBillDialog";
import { EditDepositDialog } from "@/components/deposits/EditDepositDialog";
import { EditCheckDialog } from "@/components/checks/EditCheckDialog";
import { useChecks } from "@/hooks/useChecks";
import { toast } from "@/hooks/use-toast";
import { BillFilesCell } from "@/components/bills/BillFilesCell";
import { TransactionDetailDialog } from "@/components/accounting/TransactionDetailDialog";
import { getTransactionTypeLabel } from "@/lib/transactionTypeLabel";

interface JobCostActualDialogProps {
  isOpen: boolean;
  onClose: () => void;
  costCode: string;
  costCodeName: string;
  projectId: string;
  totalActual: number;
  asOfDate: Date;
  lotId?: string | null;
}

interface JournalEntryLine {
  id: string;
  debit: number;
  credit: number;
  memo: string | null;
  is_reversal: boolean;
  reconciled: boolean | null;
  journal_entries: {
    entry_date: string;
    description: string | null;
    source_type: string | null;
    source_id: string | null;
    reversed_at: string | null;
  };
  // Enriched from bill lookup
  vendor_name?: string;
  reference_number?: string;
  bill_id?: string;
  deposit_id?: string;
  check_id?: string;
  source_type?: string;
  status?: 'pending' | 'approved' | 'cleared';
}

export function JobCostActualDialog({
  isOpen,
  onClose,
  costCode,
  costCodeName,
  projectId,
  totalActual,
  asOfDate,
  lotId,
}: JobCostActualDialogProps) {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [editingDepositId, setEditingDepositId] = useState<string | null>(null);
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [selectedTxn, setSelectedTxn] = useState<{ txn: any; balance: number } | null>(null);
  const [descriptionSort, setDescriptionSort] = useState<'asc' | 'desc' | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  useEffect(() => { if (!isOpen) setSearchQuery(""); }, [isOpen]);
  const { isDateLocked } = useClosedPeriodCheck(projectId);
  const { deleteCheck } = useChecks();

  const { data: journalLines, isLoading } = useQuery({
    queryKey: ['job-cost-actual-details', projectId, costCode, asOfDate, lotId],
    queryFn: async () => {
      if (!userId) throw new Error("User not authenticated");

      // Get effective owner ID from session metadata first (fastest)
      // For employees (user_type=employee), use their home_builder_id
      const meta = session?.user?.user_metadata;
      let effectiveOwnerId = userId;
      
      if (meta?.user_type === 'employee' && meta?.home_builder_id) {
        effectiveOwnerId = meta.home_builder_id;
      } else {
        // Fallback: query users table if metadata incomplete
        const { data: userData } = await supabase
          .from('users')
          .select('home_builder_id')
          .eq('id', userId)
          .single();
        
        if (userData?.home_builder_id) {
          effectiveOwnerId = userData.home_builder_id;
        }
      }

      // First get WIP account ID
      const { data: settings, error: settingsError } = await supabase
        .from('accounting_settings')
        .select('wip_account_id')
        .eq('owner_id', effectiveOwnerId)
        .single();

      if (settingsError) throw settingsError;
      if (!settings?.wip_account_id) throw new Error("WIP account not configured");

      // Get cost code ID
      const { data: costCodeData, error: costCodeError } = await supabase
        .from('cost_codes')
        .select('id')
        .eq('code', costCode)
        .eq('owner_id', effectiveOwnerId)
        .single();

      if (costCodeError) throw costCodeError;
      if (!costCodeData) throw new Error("Cost code not found");

      // Get journal entry lines with source info - exclude reversals and reversed entries
      let query = supabase
        .from('journal_entry_lines')
        .select(`
          id,
          debit,
          credit,
          memo,
          is_reversal,
          reconciled,
          journal_entries!inner(
            entry_date,
            description,
            source_type,
            source_id,
            reversed_at
          )
        `)
        .eq('account_id', settings.wip_account_id)
        .eq('project_id', projectId)
        .eq('cost_code_id', costCodeData.id)
        .eq('is_reversal', false)
        .is('journal_entries.reversed_by_id', null)
        .lte('journal_entries.entry_date', asOfDate.toISOString().split('T')[0]);

      // Include both matching lot_id AND null lot_id (for historical data entered before lot allocation)
      if (lotId) {
        query = query.or(`lot_id.eq.${lotId},lot_id.is.null`);
      }

      const { data: lines, error: linesError } = await query.order('journal_entries(entry_date)', { ascending: true });

      if (linesError) throw linesError;
      
      const rawLines = (lines as unknown as JournalEntryLine[]) || [];
      
      // Enrich bill entries with vendor and reference info
      const billSourceIds = rawLines
        .filter(line => line.journal_entries.source_type === 'bill')
        .map(line => line.journal_entries.source_id)
        .filter((id): id is string => id !== null);

      // Enrich bill entries with vendor and reference info
      let billsMap = new Map<string, { reference_number: string | null; vendor_name: string | null; reconciled: boolean | null; status: string | null; derivedReconciled: boolean; attachments: any[] }>();
      if (billSourceIds.length > 0) {
        const { data: billsData } = await supabase
          .from('bills')
          .select(`
            id,
            reference_number,
            reconciled,
            status,
            total_amount,
            amount_paid,
            vendor_id,
            companies!bills_vendor_id_fkey(company_name),
            bill_attachments(id, file_path, file_name, file_size, content_type)
          `)
          .in('id', billSourceIds);

        // Derive per-bill reconciled status from its payments:
        // fully paid (cent-precise) AND every bill_payment is reconciled.
        const derivedMap = new Map<string, boolean>();
        const { data: allocs } = await supabase
          .from('bill_payment_allocations')
          .select('bill_id, amount_allocated, bill_payments:bill_payment_id(reconciled, reconciliation_id, reconciliation_date)')
          .in('bill_id', billSourceIds);

        const allocsByBill = new Map<string, any[]>();
        (allocs || []).forEach((a: any) => {
          const arr = allocsByBill.get(a.bill_id) || [];
          arr.push(a);
          allocsByBill.set(a.bill_id, arr);
        });

        (billsData || []).forEach((bill: any) => {
          const totalCents = Math.round(Number(bill.total_amount || 0) * 100);
          const arr = allocsByBill.get(bill.id) || [];
          if (arr.length === 0 || totalCents <= 0) {
            derivedMap.set(bill.id, false);
            return;
          }
          const paidCents = arr.reduce((s, a) => s + Math.round(Number(a.amount_allocated || 0) * 100), 0);
          const fullyPaid = paidCents >= totalCents;
          const allReconciled = arr.every((a: any) => {
            const bp = a.bill_payments;
            if (!bp) return false;
            return !!(bp.reconciled || bp.reconciliation_id || bp.reconciliation_date);
          });
          derivedMap.set(bill.id, fullyPaid && allReconciled);
        });

        billsMap = new Map(
          billsData?.map(bill => [
            bill.id,
            {
              reference_number: bill.reference_number,
              vendor_name: (bill.companies as any)?.company_name,
              reconciled: bill.reconciled,
              status: (bill as any).status ?? null,
              derivedReconciled: derivedMap.get(bill.id) === true,
              attachments: (bill as any).bill_attachments || []
            }
          ]) || []
        );
      }

      // Enrich check entries with payee name and reconciled status
      const checkSourceIds = rawLines
        .filter(line => line.journal_entries.source_type === 'check')
        .map(line => line.journal_entries.source_id)
        .filter((id): id is string => id !== null);

      let checksMap = new Map<string, { pay_to: string; reconciled: boolean }>();
      if (checkSourceIds.length > 0) {
        const { data: checksData } = await supabase
          .from('checks')
          .select('id, pay_to, reconciled')
          .in('id', checkSourceIds);

        checksMap = new Map(
          checksData?.map(check => [
            check.id,
            {
              pay_to: check.pay_to,
              reconciled: check.reconciled
            }
          ]) || []
        );
      }

      // Checks saved with a company id as payee show the company name
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const payeeIds = [...new Set([...checksMap.values()].map(c => c.pay_to).filter(v => v && uuidRe.test(v)))];
      const checkNameById = new Map<string, string>();
      if (payeeIds.length > 0) {
        const { data: cos } = await supabase.from('companies').select('id, company_name').in('id', payeeIds);
        (cos || []).forEach((c: any) => checkNameById.set(c.id, c.company_name));
      }

      // Enrich deposit entries with company name and reconciled status
      const depositSourceIds = rawLines
        .filter(line => line.journal_entries.source_type === 'deposit')
        .map(line => line.journal_entries.source_id)
        .filter((id): id is string => id !== null);

      let depositsMap = new Map<string, { company_name: string | null; reconciled: boolean | null }>();
      if (depositSourceIds.length > 0) {
        const { data: depositsData } = await supabase
          .from('deposits')
          .select('id, reconciled, company_id, companies!deposits_company_id_fkey(company_name)')
          .in('id', depositSourceIds);

        depositsMap = new Map(
          depositsData?.map(dep => [
            dep.id,
            {
              company_name: (dep.companies as any)?.company_name ?? null,
              reconciled: dep.reconciled
            }
          ]) || []
        );
      }

      // Map all lines with enriched data
      return rawLines.map(line => {
        const sourceType = line.journal_entries.source_type;
        const sourceId = line.journal_entries.source_id || '';
        
        let vendor_name: string | undefined;
        let reconciled = line.reconciled;
        let reference_number: string | undefined;
        let bill_id: string | undefined;
        let deposit_id: string | undefined;
        let check_id: string | undefined;
        let attachments: any[] = [];

        let billStatus: string | null = null;
        let billDerivedReconciled = false;

        if (sourceType === 'bill') {
          const billData = billsMap.get(sourceId);
          vendor_name = billData?.vendor_name ?? undefined;
          reference_number = billData?.reference_number ?? undefined;
          billStatus = billData?.status ?? null;
          billDerivedReconciled = !!billData?.derivedReconciled;
          reconciled = (billData?.reconciled || billDerivedReconciled) ?? line.reconciled;
          bill_id = sourceId;
          attachments = billData?.attachments || [];
        } else if (sourceType === 'check') {
          const checkData = checksMap.get(sourceId);
          vendor_name = checkData?.pay_to ? (checkNameById.get(checkData.pay_to) ?? checkData.pay_to) : undefined;
          reconciled = checkData?.reconciled ?? line.reconciled;
          check_id = sourceId;
        } else if (sourceType === 'deposit') {
          const depData = depositsMap.get(sourceId);
          vendor_name = depData?.company_name ?? undefined;
          reconciled = depData?.reconciled ?? line.reconciled;
          deposit_id = sourceId;
        }

        // Derive 3-state status. Only bills can be 'pending' (draft).
        let status: 'pending' | 'approved' | 'cleared' = 'approved';
        if (sourceType === 'bill') {
          if (billStatus === 'draft') status = 'pending';
          else if (reconciled) status = 'cleared';
          else status = 'approved';
        } else {
          status = reconciled ? 'cleared' : 'approved';
        }

        return {
          ...line,
          source_type: sourceType || 'unknown',
          bill_id,
          deposit_id,
          check_id,
          vendor_name,
          reference_number,
          reconciled,
          attachments,
          status,
        };
      });
    },
    enabled: isOpen && !!projectId && !!costCode && !!userId,
  });

  // Sort journal lines by description if sort is active
  const sortedLines = useMemo(() => {
    if (!journalLines || !descriptionSort) return journalLines;
    
    return [...journalLines].sort((a, b) => {
      const descA = (a.memo || a.journal_entries.description || '').toLowerCase();
      const descB = (b.memo || b.journal_entries.description || '').toLowerCase();
      
      if (descriptionSort === 'asc') {
        return descA.localeCompare(descB);
      } else {
        return descB.localeCompare(descA);
      }
    });
  }, [journalLines, descriptionSort]);

  // Calculate running balances
  const { balances, total } = useMemo(() => {
    if (!sortedLines) return { balances: [], total: 0 };
    
    let runningBalance = 0;
    const balances = sortedLines.map(line => {
      const netAmount = line.debit - line.credit;
      runningBalance += netAmount;
      return runningBalance;
    });
    
    return { balances, total: runningBalance };
  }, [sortedLines]);

const formatCurrency = (value: number) => {
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(Math.abs(value));
  return value < 0 ? <span className="text-destructive">({formatted})</span> : formatted;
};

  const getTypeLabel = getTransactionTypeLabel;

  const handleEditBill = (billId: string) => {
    setEditingBillId(billId);
  };

  const handleEditDeposit = (depositId: string) => {
    setEditingDepositId(depositId);
  };

  const handleEditCheck = (checkId: string) => {
    setEditingCheckId(checkId);
  };

  const handleEditDialogClose = () => {
    setEditingBillId(null);
    queryClient.invalidateQueries({ queryKey: ['job-cost-actual-details', projectId, costCode] });
  };

  const handleEditDepositDialogClose = () => {
    setEditingDepositId(null);
    queryClient.invalidateQueries({ queryKey: ['job-cost-actual-details', projectId, costCode] });
  };

  const handleEditCheckDialogClose = (open: boolean) => {
    if (!open) {
      setEditingCheckId(null);
      queryClient.invalidateQueries({ queryKey: ['job-cost-actual-details', projectId, costCode] });
    }
  };

  const invalidateAfterDelete = () => {
    queryClient.invalidateQueries({ queryKey: ['job-cost-actual-details'] });
    queryClient.invalidateQueries({ queryKey: ['job-costs'] });
    queryClient.invalidateQueries({ queryKey: ['balance-sheet'] });
    queryClient.invalidateQueries({ queryKey: ['income-statement'] });
    queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
    queryClient.invalidateQueries({ queryKey: ['bills-for-payment'] });
    queryClient.invalidateQueries({ queryKey: ['bill-approval-counts'] });
  };

  const handleDeleteTransaction = async (line: any) => {
    try {
      if (line.bill_id) {
        const { error } = await supabase.rpc('delete_bill_with_journal_entries', {
          bill_id_param: line.bill_id,
        });
        if (error) throw error;
        toast({ title: "Bill deleted", description: "The bill and its journal entries have been removed." });
      } else if (line.deposit_id) {
        const { error } = await supabase.rpc('delete_deposit_with_journal_entries', {
          deposit_id_param: line.deposit_id,
        });
        if (error) throw error;
        toast({ title: "Deposit deleted", description: "The deposit and its journal entries have been removed." });
      } else if (line.check_id) {
        await deleteCheck.mutateAsync(line.check_id);
        toast({ title: "Check deleted", description: "The check and its journal entries have been removed." });
      }
      invalidateAfterDelete();
    } catch (error: any) {
      console.error('Error deleting transaction:', error);
      toast({
        title: "Error",
        description: error?.message || "Failed to delete transaction. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-7xl max-h-[80vh] flex flex-col">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle className="text-base font-semibold">
              {costCode} - {costCodeName}
            </DialogTitle>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-52 pl-8"
              />
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto min-h-0">
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : journalLines && journalLines.length > 0 ? (
              <Table className="text-xs table-fixed" containerClassName="relative w-full">
                <TableHeader className="sticky top-0 z-10 bg-background">
                  <TableRow>
                    <TableHead className="w-[6%]">Type</TableHead>
                    <TableHead className="w-[8%]">Date</TableHead>
                    <TableHead className="w-[12%]">Name</TableHead>
                    <TableHead className="w-[12%]">Invoice #</TableHead>
                    <TableHead className="w-[26%]">
                      <button 
                        className="flex items-center gap-1 hover:text-foreground text-muted-foreground transition-colors"
                        onClick={() => setDescriptionSort(prev => 
                          prev === null ? 'asc' : prev === 'asc' ? 'desc' : null
                        )}
                      >
                        Description
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead className="w-[5%] text-center">Files</TableHead>
                    <TableHead className="w-[9%] text-right">Amount</TableHead>
                    <TableHead className="w-[9%] text-right">Balance</TableHead>
                    <TableHead className="w-[8%] text-center">Status</TableHead>
                    <TableHead className="w-[5%] text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedLines?.map((line, index) => {
                    const netAmount = line.debit - line.credit;
                    const q = searchQuery.trim().toLowerCase();
                    if (q) {
                      const hay = [
                        getTransactionTypeLabel(line.source_type || ''),
                        formatDateSafe(line.journal_entries.entry_date, 'MM/dd/yyyy'),
                        line.vendor_name, line.reference_number, line.memo,
                        netAmount.toFixed(2), Math.abs(netAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                      ].filter(Boolean).join(' ').toLowerCase();
                      if (!hay.includes(q)) return null;
                    }
                    
                    return (
                      <TableRow
                        key={line.id}
                        className="whitespace-nowrap cursor-pointer hover:bg-muted/40"
                        onClick={() => {
                          const sourceId =
                            line.bill_id ||
                            line.deposit_id ||
                            line.check_id ||
                            line.journal_entries.source_id ||
                            line.id;
                          const txn = {
                            source_id: sourceId,
                            line_id: line.id,
                            journal_entry_id: (line as any).journal_entry_id || '',
                            date: line.journal_entries.entry_date,
                            memo: line.memo,
                            description: line.memo || line.journal_entries.description || null,
                            reference: line.reference_number || line.vendor_name || null,
                            accountDisplay: `${costCode} - ${costCodeName}`,
                            source_type: line.source_type || line.journal_entries.source_type || 'manual',
                            debit: line.debit,
                            credit: line.credit,
                            created_at: '',
                            reconciled: !!line.reconciled,
                            reconciliation_date: (line as any).reconciliation_date || null,
                          };
                          setSelectedTxn({ txn, balance: balances[index] });
                        }}
                      >
                        <TableCell className="whitespace-nowrap">
                          <span className="text-xs">{getTypeLabel(line.source_type)}</span>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs">{formatDateSafe(line.journal_entries.entry_date, 'MM/dd/yyyy')}</span>
                        </TableCell>
                        <TableCell className="max-w-0 truncate">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-xs truncate block">{line.vendor_name || '-'}</span>
                            </TooltipTrigger>
                            <TooltipContent side="top" align="start">
                              {line.vendor_name || '-'}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="max-w-0 truncate">
                          <span className="text-xs truncate block" title={line.reference_number || ''}>{line.reference_number || '-'}</span>
                        </TableCell>
                        <TableCell className="max-w-0 truncate">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-xs truncate block">{line.memo || line.journal_entries.description || '-'}</span>
                            </TooltipTrigger>
                            <TooltipContent side="top" align="start">
                              {line.memo || line.journal_entries.description || '-'}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="py-0 text-center" onClick={(e) => e.stopPropagation()}>
                          {line.bill_id && (line as any).attachments?.length > 0 ? (
                            <div className="h-4 leading-none flex items-center justify-center">
                              <BillFilesCell attachments={(line as any).attachments} />
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="text-xs">{formatCurrency(netAmount)}</span>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="text-xs">{formatCurrency(balances[index])}</span>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center">
                            {(() => {
                              const s = (line as any).status || (line.reconciled ? 'cleared' : 'approved');
                              const cls =
                                s === 'cleared'
                                  ? 'bg-green-100 text-green-800 border-green-200'
                                  : s === 'pending'
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-blue-100 text-blue-800 border-blue-200';
                              const label = s === 'cleared' ? 'Cleared' : s === 'pending' ? 'Pending' : 'Approved';
                              return (
                                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cls}`}>
                                  {s === 'cleared' && <Check className="h-3 w-3" />}
                                  {label}
                                </span>
                              );
                            })()}
                          </div>
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center">
                            {isDateLocked(line.journal_entries.entry_date) ? (
                              <Tooltip>
                              <TooltipTrigger asChild>
                                  <div className="flex justify-center">
                                    <Lock className="h-4 w-4 text-red-600" />
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="left" align="center">
                                  <p className="font-medium">Books Closed</p>
                                  <p className="text-xs text-muted-foreground">Cannot be edited or deleted</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (line.bill_id || line.deposit_id || line.check_id) ? (
                              <TableRowActions actions={[
                                ...(line.bill_id ? [{ label: "Edit Bill", onClick: () => handleEditBill(line.bill_id!) }] : []),
                                ...(line.deposit_id ? [{ label: "Edit Deposit", onClick: () => handleEditDeposit(line.deposit_id!) }] : []),
                                ...(line.check_id ? [{ label: "Edit Check", onClick: () => handleEditCheck(line.check_id!) }] : []),
                                {
                                  label: "Delete",
                                  variant: 'destructive' as const,
                                  onClick: () => handleDeleteTransaction(line),
                                  requiresConfirmation: true,
                                  confirmTitle: line.bill_id
                                    ? "Delete this bill?"
                                    : line.deposit_id
                                    ? "Delete this deposit?"
                                    : "Delete this check?",
                                  confirmDescription: line.bill_id
                                    ? "This will permanently delete this bill and all of its journal entries. This action cannot be undone."
                                    : line.deposit_id
                                    ? "This will permanently delete this deposit and all of its journal entries. This action cannot be undone."
                                    : "This will permanently delete this check and all of its journal entries. This action cannot be undone.",
                                },
                              ]} />
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  
                  {/* Total Row */}
                  <TableRow className="font-semibold bg-muted/30">
                    <TableCell colSpan={6}>
                      <span className="text-xs font-semibold">Total</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="text-xs font-semibold">{formatCurrency(total)}</span>
                    </TableCell>
                    <TableCell></TableCell>
                    <TableCell></TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-sm text-muted-foreground">
                No actual cost data available for this cost code.
              </div>
            )}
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
        onOpenChange={handleEditCheckDialogClose}
        checkId={editingCheckId || ''}
      />

      <TransactionDetailDialog
        transaction={selectedTxn?.txn ?? null}
        balance={selectedTxn?.balance ?? 0}
        accountType="expense"
        open={!!selectedTxn}
        onOpenChange={(o) => { if (!o) setSelectedTxn(null); }}
      />
    </>
  );
}
