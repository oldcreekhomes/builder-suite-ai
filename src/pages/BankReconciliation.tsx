import { calculateReconciledBalance, resolveReconciliationDateTarget } from "@/lib/reconciliationAccountRows";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/useAuth";
import { useAccounts } from "@/hooks/useAccounts";
import { useProjectReconcilableAccounts } from "@/hooks/useProjectReconcileSettings";
import { listReconcilableAccounts } from "@/lib/reconcilableAccounts";
import { useProject } from "@/hooks/useProject";
import { useBankReconciliation } from "@/hooks/useBankReconciliation";
import { format, addMonths, endOfMonth, addDays } from "date-fns";
import { formatDateSafe } from "@/utils/dateOnly";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Save, CheckCircle2, ChevronDown, ChevronRight, Lock, Unlock } from "lucide-react";
import { useUndoReconciliationPermissions } from "@/hooks/useUndoReconciliationPermissions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InlineEditCell } from "@/components/schedule/InlineEditCell";

const BankReconciliation = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: project } = useProject(projectId!);
  const { accounts } = useAccounts();

  // Bank reconciliation state
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string | null>(null);
  const [statementDate, setStatementDate] = useState<Date>();
  const [beginningBalance, setBeginningBalance] = useState<string>("");
  const [endingBalance, setEndingBalance] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [checkedTransactions, setCheckedTransactions] = useState<Set<string>>(new Set());
  const [currentReconciliationId, setCurrentReconciliationId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const { 
    useReconciliationTransactions,
    useReconciliationHistory,
    createReconciliation,
    updateReconciliation,
    markTransactionReconciled,
    updateCheckTransaction,
    updateDepositTransaction,
    updateBillPaymentTransaction,
    updateRegisterDate,
    undoReconciliation,
  } = useBankReconciliation();

  const { canUndoReconciliation } = useUndoReconciliationPermissions();
  const [undoDialogOpen, setUndoDialogOpen] = useState(false);
  const [selectedReconciliationToUndo, setSelectedReconciliationToUndo] = useState<any>(null);

  const { 
    data: reconciliationHistory,
    isLoading: historyLoading 
  } = useReconciliationHistory(
    projectId || null,
    selectedBankAccountId
  );

  const { data: transactions, isLoading: transactionsLoading, error: transactionsError } = useReconciliationTransactions(
    projectId || null,
    selectedBankAccountId
  );

  // Accounts this job reconciles (Reconcile? in the job's Chart of Accounts)
  const projectReconcilable = useProjectReconcilableAccounts(projectId);
  const bankAccounts: any[] = projectId
    ? projectReconcilable.accounts
    : listReconcilableAccounts(accounts as any[], null);

  const isCardAccount = bankAccounts.find(a => a.id === selectedBankAccountId)?.subtype === 'credit_card';

  // Calculate totals
  const clearedChecks = transactions?.checks.filter(c => checkedTransactions.has(c.id)) || [];
  const clearedDeposits = transactions?.deposits.filter(d => checkedTransactions.has(d.id)) || [];
  
  const totalClearedChecks = clearedChecks.reduce((sum, c) => sum + c.amount, 0);
  const totalClearedDeposits = clearedDeposits.reduce((sum, d) => sum + d.amount, 0);
  
  const calculatedEndingBalance = calculateReconciledBalance(Number(beginningBalance) || 0,
    checkedTransactions, transactions?.checks || [], transactions?.deposits || [], isCardAccount);
  const difference = Math.round((calculatedEndingBalance - (Number(endingBalance) || 0)) * 100) / 100;

  // Load previously reconciled transactions
  useEffect(() => {
    if (transactions) {
      const reconciledIds = new Set<string>();
      [...transactions.checks, ...transactions.deposits].forEach(t => {
        if (t.reconciled) {
          reconciledIds.add(t.id);
        }
      });
      setCheckedTransactions(reconciledIds);
    }
  }, [transactions]);

  const handleToggleTransaction = (id: string) => {
    setCheckedTransactions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleUpdateTransaction = async (id: string, type: 'check' | 'deposit' | 'bill_payment' | 'consolidated_bill_payment' | 'journal_entry' | 'credit_card', field: string, value: any) => {
    try {
      if (type === 'check') {
        await updateCheckTransaction.mutateAsync({ id, field, value });
      } else if (type === 'deposit') {
        await updateDepositTransaction.mutateAsync({ id, field, value });
      } else if (type === 'bill_payment' || type === 'consolidated_bill_payment') {
        await updateBillPaymentTransaction.mutateAsync({ 
          id, 
          field, 
          value,
          bankAccountId: selectedBankAccountId!,
          type: type as 'bill_payment' | 'consolidated_bill_payment',
        });
      }
      // Journal entries are read-only in reconciliation view - no update handler needed
    } catch (error) {
      console.error('Error updating transaction:', error);
    }
  };

  const canEditTransactionDate = (tx: { id: string; type: string; sourceType?: string; sourceId?: string }) =>
    Boolean(resolveReconciliationDateTarget(tx)) || tx.type === 'bill_payment' || tx.type === 'consolidated_bill_payment';

  const handleUpdateDate = async (tx: { id: string; date: string; type: 'check' | 'deposit' | 'bill_payment' | 'consolidated_bill_payment' | 'journal_entry' | 'credit_card'; sourceType?: string; sourceId?: string }, newDate: string) => {
    if (!newDate || newDate === tx.date) return;
    try {
      if (resolveReconciliationDateTarget(tx)) {
        await updateRegisterDate.mutateAsync({ tx, newDate });
      } else if (tx.type === 'bill_payment' || tx.type === 'consolidated_bill_payment') {
        await updateBillPaymentTransaction.mutateAsync({
          id: tx.id,
          field: 'date',
          value: newDate,
          bankAccountId: selectedBankAccountId!,
          type: tx.type,
        });
      }
    } catch (error) {
      console.error('Error updating transaction date:', error);
    }
  };

  const handleSaveProgress = async () => {
    if (!selectedBankAccountId || !statementDate) {
      return;
    }

    try {
      const reconciliationData = {
        owner_id: user!.id,
        project_id: projectId || null,
        bank_account_id: selectedBankAccountId,
        statement_date: format(statementDate, 'yyyy-MM-dd'),
        statement_beginning_balance: parseFloat(beginningBalance || "0"),
        statement_ending_balance: parseFloat(endingBalance || "0"),
        reconciled_balance: calculatedEndingBalance,
        difference: difference,
        status: 'in_progress' as const,
        notes,
        checked_transaction_ids: Array.from(checkedTransactions),
      };

      if (currentReconciliationId) {
        await updateReconciliation.mutateAsync({
          id: currentReconciliationId,
          data: reconciliationData,
        });
      } else {
        const result = await createReconciliation.mutateAsync(reconciliationData);
        setCurrentReconciliationId(result.id);
      }
    } catch (error) {
      console.error('Error saving reconciliation:', error);
    }
  };

  const handleFinishReconciliation = async () => {
    if (!selectedBankAccountId || !statementDate) {
      return;
    }

    if (difference !== 0) {
      alert(`The difference must be $0.00 to complete reconciliation. Current difference: $${difference.toFixed(2)}`);
      return;
    }

    try {
      // First save/update the reconciliation record
      const reconciliationData = {
        owner_id: user!.id,
        project_id: projectId || null,
        bank_account_id: selectedBankAccountId,
        statement_date: format(statementDate, 'yyyy-MM-dd'),
        statement_beginning_balance: parseFloat(beginningBalance || "0"),
        statement_ending_balance: parseFloat(endingBalance || "0"),
        reconciled_balance: calculatedEndingBalance,
        difference: 0,
        status: 'completed' as const,
        completed_at: new Date().toISOString(),
        completed_by: user!.id,
        notes,
        checked_transaction_ids: Array.from(checkedTransactions),
      };

      let reconciliationId = currentReconciliationId;
      if (reconciliationId) {
        await updateReconciliation.mutateAsync({
          id: reconciliationId,
          data: reconciliationData,
        });
      } else {
        const result = await createReconciliation.mutateAsync(reconciliationData);
        reconciliationId = result.id;
      }

      // Mark all checked transactions as reconciled
      const dateStr = format(statementDate, 'yyyy-MM-dd');
      const promises = [];

      for (const check of transactions?.checks || []) {
        const shouldBeReconciled = checkedTransactions.has(check.id);
        if (check.reconciled !== shouldBeReconciled) {
          promises.push(
            markTransactionReconciled.mutateAsync({
              type: check.type,
              id: check.id,
              journalEntryLineIds: check.journal_entry_line_ids,
              reconciled: shouldBeReconciled,
              reconciliationId: shouldBeReconciled ? reconciliationId! : undefined,
              reconciliationDate: shouldBeReconciled ? dateStr : undefined,
            })
          );
        }
      }

      for (const deposit of transactions?.deposits || []) {
        const shouldBeReconciled = checkedTransactions.has(deposit.id);
        if (deposit.reconciled !== shouldBeReconciled) {
          promises.push(
            markTransactionReconciled.mutateAsync({
              type: deposit.type,
              id: deposit.id,
              journalEntryLineIds: deposit.journal_entry_line_ids,
              reconciled: shouldBeReconciled,
              reconciliationId: shouldBeReconciled ? reconciliationId! : undefined,
              reconciliationDate: shouldBeReconciled ? dateStr : undefined,
            })
          );
        }
      }

      await Promise.all(promises);

      // Navigate back
      navigate(`/project/${projectId}/accounting`);
    } catch (error) {
      console.error('Error completing reconciliation:', error);
    }
  };

  // Auto-populate beginning balance and statement date from reconciliation history
  useEffect(() => {
    if (!selectedBankAccountId || !reconciliationHistory || reconciliationHistory.length === 0) {
      return;
    }

    // Find in-progress first
    const inProgress = reconciliationHistory.find((r: any) => r.status === 'in_progress');
    if (inProgress) {
      setCurrentReconciliationId(inProgress.id);
      setBeginningBalance(String(inProgress.statement_beginning_balance ?? 0));
      setStatementDate(new Date(inProgress.statement_date));
      setEndingBalance(String(inProgress.statement_ending_balance ?? ""));
      return;
    }

    // Otherwise use last completed
    const lastCompleted = reconciliationHistory.find((r: any) => r.status === 'completed');
    if (lastCompleted) {
      setCurrentReconciliationId(null);
      setBeginningBalance(String(lastCompleted.statement_ending_balance ?? 0));
      setEndingBalance(String(lastCompleted.statement_ending_balance ?? 0));
      setStatementDate(addDays(new Date(lastCompleted.statement_date), 30));
    }
  }, [selectedBankAccountId, reconciliationHistory]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  // Check if a reconciliation is the most recent completed one
  const isLatestCompleted = (rec: any) => {
    if (rec.status !== 'completed') return false;
    const completedRecs = reconciliationHistory?.filter((r: any) => r.status === 'completed') || [];
    return completedRecs[0]?.id === rec.id;
  };

  const handleUndoReconciliation = (rec: any) => {
    setSelectedReconciliationToUndo(rec);
    setUndoDialogOpen(true);
  };

  const confirmUndoReconciliation = async () => {
    if (!selectedReconciliationToUndo) return;
    try {
      await undoReconciliation.mutateAsync(selectedReconciliationToUndo.id);
      setUndoDialogOpen(false);
      setSelectedReconciliationToUndo(null);
    } catch (error) {
      console.error('Error undoing reconciliation:', error);
    }
  };

  return (
    <SidebarProvider>
      <div className="flex w-full h-screen overflow-hidden">
        <AppSidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <DashboardHeader
            title="Bank Reconciliation"
            projectId={projectId}
          />
          <div className="flex-1 overflow-y-auto p-6">
            <Card className="p-6">
              {/* All fields in one row */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 mb-6">
                <div className="lg:col-span-3">
                  <Label htmlFor="bank-account">Bank Account</Label>
                  <Select
                    value={selectedBankAccountId || ""}
                    onValueChange={(value) => {
                      setSelectedBankAccountId(value || null);
                      setEndingBalance("");
                      setNotes("");
                      setCheckedTransactions(new Set());
                    }}
                  >
                    <SelectTrigger className="w-full mt-1">
                      <SelectValue placeholder="Select a bank account..." />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.code} - {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="lg:col-span-3">
                  <Label>Statement Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        disabled={!selectedBankAccountId}
                        className={cn(
                          "w-full justify-start text-left font-normal mt-1",
                          !statementDate && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {statementDate ? format(statementDate, "PP") : "Pick a date"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={statementDate}
                        onSelect={setStatementDate}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="lg:col-span-3">
                  <Label htmlFor="beginning-balance">
                    Beginning Balance
                  </Label>
                  <Input
                    id="beginning-balance"
                    type="number"
                    step="0.01"
                    value={selectedBankAccountId ? beginningBalance : ""}
                    disabled={true}
                    className="mt-1 bg-muted cursor-not-allowed"
                  />
                </div>

                <div className="lg:col-span-3">
                  <Label htmlFor="ending-balance">Ending Balance</Label>
                  <Input
                    id="ending-balance"
                    type="number"
                    step="0.01"
                    value={selectedBankAccountId ? endingBalance : ""}
                    onChange={(e) => setEndingBalance(e.target.value)}
                    disabled={!selectedBankAccountId}
                    className="mt-1"
                  />
                </div>
              </div>

              {selectedBankAccountId && (
                <>

                  <Separator className="my-6" />

                  {/* Transactions */}
                  {transactionsError ? <p role="alert" className="text-destructive">Unable to load transactions. Please reopen Reconcile Accounts to try again.</p> : transactionsLoading ? (
                    <div>Loading transactions...</div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                      {/* Outstanding Checks */}
                      <div>
                        <h3 className="text-lg font-semibold mb-3">{isCardAccount ? 'Outstanding Charges' : 'Outstanding Checks'}</h3>
                        <div className="border rounded-lg overflow-hidden">
                          <table className="w-full">
                            <thead className="bg-muted">
                              <tr>
                                <th className="p-2 text-left w-12"></th>
                                <th className="p-2 text-left">Date</th>
                                <th className="p-2 text-left">Check #</th>
                                <th className="p-2 text-left">Payee</th>
                                <th className="p-2 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {transactions?.checks
                                .filter(c => !c.reconciled)
                                .map((check) => (
                                  <tr key={check.id} className="border-t">
                                    <td className="p-2">
                                      <Checkbox
                                        checked={checkedTransactions.has(check.id)}
                                        onCheckedChange={() => handleToggleTransaction(check.id)}
                                      />
                                    </td>
                  <td className="p-2">
                    <InlineEditCell
                      value={check.date}
                                  readOnly={!canEditTransactionDate(check)}
                      type="date"
                      onSave={(value) => handleUpdateDate(check, String(value))}
                       displayFormat={(date) => formatDateSafe(date, "MM/dd/yyyy")}
                    />
                  </td>
                                    <td className="p-2">
                                      <InlineEditCell
                                        value={check.reference_number || ''}
                                        readOnly={check.type === 'journal_entry' || check.type === 'credit_card'}
                                        type="text"
                                        onSave={(value) => handleUpdateTransaction(check.id, check.type, 'reference_number', value)}
                                      />
                                    </td>
                                    <td className="p-2">{check.payee}</td>
                                    <td className="p-2 text-right">
                                      <InlineEditCell
                                        value={check.amount.toString()}
                                  readOnly={check.type === 'journal_entry' || check.type === 'credit_card'}
                                        type="number"
                                        onSave={(value) => handleUpdateTransaction(check.id, check.type, 'amount', value)}
                                        displayFormat={(val) => formatCurrency(parseFloat(val))}
                                      />
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Outstanding Deposits */}
                      <div>
                        <h3 className="text-lg font-semibold mb-3">{isCardAccount ? 'Outstanding Payments & Refunds' : 'Outstanding Deposits'}</h3>
                        <div className="border rounded-lg overflow-hidden">
                          <table className="w-full">
                            <thead className="bg-muted">
                              <tr>
                                <th className="p-2 text-left w-12"></th>
                                <th className="p-2 text-left">Date</th>
                                <th className="p-2 text-left">Source</th>
                                <th className="p-2 text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {transactions?.deposits
                                .filter(d => !d.reconciled)
                                .map((deposit) => (
                                  <tr key={deposit.id} className="border-t">
                                    <td className="p-2">
                                      <Checkbox
                                        checked={checkedTransactions.has(deposit.id)}
                                        onCheckedChange={() => handleToggleTransaction(deposit.id)}
                                      />
                                    </td>
                  <td className="p-2">
                    <InlineEditCell
                      value={deposit.date}
                                  readOnly={!canEditTransactionDate(deposit)}
                      type="date"
                      onSave={(value) => handleUpdateDate(deposit, String(value))}
                      displayFormat={(date) => formatDateSafe(date, "MM/dd/yyyy")}
                    />
                  </td>
                                    <td className="p-2">{deposit.source}</td>
                                    <td className="p-2 text-right">
                                      <InlineEditCell
                                        value={deposit.amount.toString()}
                                  readOnly={deposit.type === 'journal_entry' || deposit.type === 'credit_card'}
                                        type="number"
                                        onSave={(value) => handleUpdateTransaction(deposit.id, deposit.type, 'amount', value)}
                                        displayFormat={(val) => formatCurrency(parseFloat(val))}
                                      />
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Summary Panel */}
                      <div className="bg-muted p-4 rounded-lg">
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span>Statement Beginning Balance:</span>
                            <span className="font-semibold">{formatCurrency(parseFloat(beginningBalance || "0"))}</span>
                          </div>
                          {isCardAccount && (
                            <div className="flex justify-between text-red-600">
                              <span>Plus: Charges Cleared ({clearedChecks.length}):</span>
                              <span className="font-semibold">+{formatCurrency(totalClearedChecks)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-green-600">
                            <span>{isCardAccount ? 'Minus: Payments & Refunds' : 'Plus: Deposits'} Cleared ({clearedDeposits.length}):</span>
                            <span className="font-semibold">{isCardAccount ? '-' : '+'}{formatCurrency(totalClearedDeposits)}</span>
                          </div>
                          {!isCardAccount && (
                            <div className="flex justify-between text-red-600">
                              <span>Minus: Checks Cleared ({clearedChecks.length}):</span>
                              <span className="font-semibold">-{formatCurrency(totalClearedChecks)}</span>
                            </div>
                          )}
                          <Separator />
                          <div className="flex justify-between text-lg font-bold">
                            <span>Calculated Ending Balance:</span>
                            <span>{formatCurrency(calculatedEndingBalance)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Statement Ending Balance:</span>
                            <span>{formatCurrency(parseFloat(endingBalance || "0"))}</span>
                          </div>
                          <Separator />
                          <div className={cn(
                            "flex justify-between text-lg font-bold",
                            Math.abs(difference) < 0.01 ? "text-green-600" : "text-red-600"
                          )}>
                            <span>Difference:</span>
                            <span>{formatCurrency(difference)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Notes */}
                      <div>
                        <Label htmlFor="notes">Notes</Label>
                        <Input
                          id="notes"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Optional notes about this reconciliation..."
                          className="mt-1"
                        />
                      </div>

                      {/* Actions */}
                      <div className="flex gap-3 justify-end">
                        <Button variant="outline" onClick={() => navigate(`/project/${projectId}/accounting`)}>
                          Cancel
                        </Button>
                        <Button variant="outline" onClick={handleSaveProgress}>
                          <Save className="h-4 w-4 mr-2" />
                          Save Progress
                        </Button>
                        <Button 
                          onClick={handleFinishReconciliation}
                          disabled={Math.abs(difference) > 0.01}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Finish Reconciliation
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>

            {/* Reconciliation History */}
            {selectedBankAccountId && reconciliationHistory && reconciliationHistory.length > 0 && (
              <Collapsible open={historyOpen} onOpenChange={setHistoryOpen} className="mt-6">
                <Card>
                  <CollapsibleTrigger className="w-full">
                    <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50">
                      <h3 className="text-lg font-semibold">Reconciliation History</h3>
                      {historyOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="p-4 pt-0">
                      <div className="border rounded-lg overflow-hidden">
                        <table className="w-full">
                          <thead className="bg-muted">
                            <tr>
                              <th className="p-2 text-left">Statement Date</th>
                              <th className="p-2 text-right">Beginning Balance</th>
                              <th className="p-2 text-right">Ending Balance</th>
                              <th className="p-2 text-right">Difference</th>
                              <th className="p-2 text-center">Status</th>
                              <th className="p-2 text-left">Notes</th>
                              {canUndoReconciliation && <th className="p-2 text-center">Actions</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {reconciliationHistory.map((rec: any) => (
                              <tr key={rec.id} className="border-t">
                                <td className="p-2">{formatDateSafe(rec.statement_date, "MM/dd/yyyy")}</td>
                                <td className="p-2 text-right">{formatCurrency(rec.statement_beginning_balance)}</td>
                                <td className="p-2 text-right">{formatCurrency(rec.statement_ending_balance)}</td>
                                <td className={cn(
                                  "p-2 text-right",
                                  Math.abs(rec.difference) < 0.01 ? "text-green-600" : "text-red-600"
                                )}>
                                  {formatCurrency(rec.difference)}
                                </td>
                                <td className="p-2 text-center">
                                  <div className="flex items-center justify-center gap-1">
                                    {rec.status === 'completed' && (
                                      <Lock className="h-4 w-4 text-red-600" />
                                    )}
                                    <Badge variant={rec.status === 'completed' ? 'default' : 'secondary'}>
                                      {rec.status === 'completed' ? 'Completed' : 'In Progress'}
                                    </Badge>
                                  </div>
                                </td>
                                <td className="p-2 text-sm text-muted-foreground">{rec.notes || '-'}</td>
                                {canUndoReconciliation && (
                                  <td className="p-2 text-center">
                                    {rec.status === 'completed' && (
                                      <TooltipProvider>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              onClick={() => handleUndoReconciliation(rec)}
                                              disabled={!isLatestCompleted(rec) || undoReconciliation.isPending}
                                              className="h-8 w-8 p-0"
                                            >
                                              <Unlock className="h-4 w-4" />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            {isLatestCompleted(rec) 
                                              ? "Undo this reconciliation" 
                                              : "Must undo most recent reconciliation first"}
                                          </TooltipContent>
                                        </Tooltip>
                                      </TooltipProvider>
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            )}
          </div>
        </div>
      </div>

      {/* Undo Reconciliation Confirmation Dialog */}
      <AlertDialog open={undoDialogOpen} onOpenChange={setUndoDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo Reconciliation?</AlertDialogTitle>
            <AlertDialogDescription>
              This will reverse the reconciliation for{' '}
              {selectedReconciliationToUndo && formatDateSafe(selectedReconciliationToUndo.statement_date, "MM/dd/yyyy")}.
              All transactions will be marked as unreconciled and become editable again.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmUndoReconciliation}
              disabled={undoReconciliation.isPending}
            >
              {undoReconciliation.isPending ? "Processing..." : "Undo Reconciliation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarProvider>
  );
};

export default BankReconciliation;
