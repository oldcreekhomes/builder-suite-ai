import { useState, useCallback, useRef, useEffect } from "react";
import { useUnsavedChangesContext } from "@/contexts/UnsavedChangesContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CostInput, fmtMoney } from "./MoneyCostInput";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DeleteButton } from "@/components/ui/delete-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, ChevronLeft, ChevronRight, Trash2, CalendarIcon, Search, Lock, Divide, Undo2 } from "lucide-react";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { JobSearchInput } from "@/components/JobSearchInput";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { useCreditCards, type CreditCardLineData } from "@/hooks/useCreditCards";
import { useCostCodeSearch } from "@/hooks/useCostCodeSearch";
import { useAccounts } from "@/hooks/useAccounts";
import { fetchAccountsByIds } from "@/lib/fetchAccountsByIds";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toDateLocal } from "@/utils/dateOnly";
import { useProjectAccountNames, resolveAccountName } from "@/hooks/useProjectAccountNames";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { AttachmentFilesRow } from "@/components/accounting/AttachmentFilesRow";
import { useCreditCardAttachments } from "@/hooks/useCreditCardAttachments";
import { CreditCardSearchDialog } from "@/components/creditcards/CreditCardSearchDialog";
import { useLots } from "@/hooks/useLots";
import { MemorizeTransactionDialog } from "./MemorizeTransactionDialog";
import { useRecurringTransactions, type RecurringTransaction, type RecurringTransactionLine } from "@/hooks/useRecurringTransactions";

interface CreditCardRow {
  id: string;
  account?: string;
  accountId?: string;
  costCode?: string;
  costCodeId?: string;
  projectId?: string;
  amount: string;
  quantity?: string;
  memo?: string;
  lotId?: string;
}

interface CreditCardsContentProps {
  projectId?: string;
  recurringTemplate?: RecurringTransaction | null;
  /** Edit a memorized credit card template using this exact screen. Saves the template, never posts. */
  recurringEdit?: { template: RecurringTransaction; onSaved: () => void; onCancel: () => void };
  onClearTemplate?: () => void;
}

export function CreditCardsContent({ projectId, recurringTemplate, onClearTemplate, recurringEdit }: CreditCardsContentProps) {
  const { updateRecurring } = useRecurringTransactions(projectId);
  const { creditCards, createCreditCard, updateCreditCard, deleteCreditCard } = useCreditCards(projectId);
  const { costCodes, loading: costCodesLoading } = useCostCodeSearch();
  const { accounts: globalAccounts } = useAccounts();
  const { data: projectScopedAccounts } = useQuery({
    queryKey: ['project-scoped-accounts', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('id, code, name, type, parent_id, subtype, project_id, is_active')
        .eq('is_active', true)
        .eq('project_id', projectId!);
      if (error) throw error;
      return data ?? [];
    },
  });
  const accounts = useMemo(
    () => ([...(globalAccounts as any[]), ...((projectScopedAccounts as any[]) ?? [])]),
    [globalAccounts, projectScopedAccounts]
  );
  const { data: accountNameOverrides } = useProjectAccountNames(projectId);
  const labelForAccount = (acct: { id: string; code: string; name: string }) =>
    `${acct.code} - ${resolveAccountName(acct, accountNameOverrides ?? null)}`;
  const { isDateLocked, latestClosedDate } = useClosedPeriodCheck(projectId);
  const { lots } = useLots(projectId);
  const showAddressColumn = lots.length > 1;
  // Addresses belong only to job-cost lines; account lines never carry or split by an address.
  const showAccountAddressColumn = false;

  const [transactionType, setTransactionType] = useState<'purchase' | 'refund'>('purchase');
  const isRefund = transactionType === 'refund';
  const [transactionDate, setTransactionDate] = useState<Date>(new Date());
  const [creditCardAccount, setCreditCardAccount] = useState('');
  const [creditCardAccountId, setCreditCardAccountId] = useState('');

  useEffect(() => {
    if (!accountNameOverrides) return;
    if (creditCardAccountId) {
      const acct = accounts.find((a: any) => a.id === creditCardAccountId);
      if (acct) {
        const next = labelForAccount(acct);
        setCreditCardAccount(prev => (prev && prev !== next ? next : prev));
      }
    }
    setExpenseRows(rows => {
      let changed = false;
      const updated = rows.map(r => {
        if (!r.accountId || !r.account) return r;
        const acct = accounts.find((a: any) => a.id === r.accountId);
        if (!acct) return r;
        const next = labelForAccount(acct);
        if (r.account === next) return r;
        changed = true;
        return { ...r, account: next };
      });
      return changed ? updated : rows;
    });
  }, [accountNameOverrides, accounts, creditCardAccountId]);
  const [vendor, setVendor] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');

  const [expenseRows, setExpenseRows] = useState<CreditCardRow[]>([
    { id: crypto.randomUUID(), amount: '0.00', quantity: '1' }
  ]);
  const [jobCostRows, setJobCostRows] = useState<CreditCardRow[]>([
    { id: crypto.randomUUID(), amount: '0.00', quantity: '1' }
  ]);

  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isViewingMode, setIsViewingMode] = useState(false);
  const [currentCreditCardId, setCurrentCreditCardId] = useState<string | null>(null);

  // Search dialog state
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);

  // Active tab state for controlled Tabs
  const [activeTab, setActiveTab] = useState<string>("expense");
  
  // Memorize dialog state
  const [memorizeDialogOpen, setMemorizeDialogOpen] = useState(false);

  // Attachments
  const {
    attachments, 
    isLoading: isLoadingAttachments,
    isUploading,
    uploadFiles,
    deleteFile,
    finalizePendingAttachments
  } = useCreditCardAttachments(currentCreditCardId, `credit-card-draft-${Date.now()}`);

  // Track initial state for unsaved changes detection
  const initialFormStateRef = useRef<string>("");
  
  const getFormStateSnapshot = useCallback(() => {
    return JSON.stringify({
      transactionType,
      transactionDate: transactionDate.toISOString(),
      creditCardAccountId,
      vendor,
      referenceNumber,
      selectedProjectId,
      expenseRows: expenseRows.map(r => ({ accountId: r.accountId, amount: r.amount, memo: r.memo })),
      jobCostRows: jobCostRows.map(r => ({ costCodeId: r.costCodeId, amount: r.amount, memo: r.memo })),
    });
  }, [transactionType, transactionDate, creditCardAccountId, vendor, referenceNumber, selectedProjectId, expenseRows, jobCostRows]);

  const hasFormChanges = useCallback(() => {
    if (!initialFormStateRef.current) return false;
    const currentState = getFormStateSnapshot();
    return currentState !== initialFormStateRef.current;
  }, [getFormStateSnapshot]);

  // Update initial state when loading a credit card or creating new
  useEffect(() => {
    const timer = setTimeout(() => {
      initialFormStateRef.current = getFormStateSnapshot();
    }, 100);
    return () => clearTimeout(timer);
  }, [currentCreditCardId, isViewingMode]);

  // Determine if transaction is locked (reconciled OR closed period)
  const currentCreditCard = currentIndex >= 0 ? creditCards[currentIndex] : null;
  const isReconciled = currentCreditCard?.reconciled || 
                       !!currentCreditCard?.reconciliation_id || 
                       !!currentCreditCard?.reconciliation_date;
  const isPeriodLocked = isViewingMode && isDateLocked(format(transactionDate, 'yyyy-MM-dd'));
  const isTransactionLocked = isViewingMode && (isReconciled || isPeriodLocked);

  // Split a row evenly across all project lots
  const splitRowEvenly = (rowId: string, rowType: 'job_cost' | 'expense') => {
    const rows = rowType === 'job_cost' ? jobCostRows : expenseRows;
    const setRows = rowType === 'job_cost' ? setJobCostRows : setExpenseRows;
    
    const rowToSplit = rows.find(r => r.id === rowId);
    if (!rowToSplit || lots.length < 2) return;
    
    const originalAmount = parseFloat(rowToSplit.amount) || 0;
    const originalQty = parseFloat(rowToSplit.quantity || "1") || 1;
    const totalValue = Math.round(originalAmount * originalQty * 100) / 100;
    
    const perLotAmount = Math.floor((totalValue / lots.length) * 100) / 100;
    const remainder = Math.round((totalValue - (perLotAmount * (lots.length - 1))) * 100) / 100;
    
    const newRows: CreditCardRow[] = lots.map((lot, index) => ({
      id: `${rowId}_split_${lot.id}`,
      account: rowToSplit.account,
      accountId: rowToSplit.accountId,
      costCode: rowToSplit.costCode,
      costCodeId: rowToSplit.costCodeId,
      projectId: rowToSplit.projectId,
      lotId: lot.id,
      quantity: '1',
      amount: index === lots.length - 1 
        ? remainder.toFixed(2) 
        : perLotAmount.toFixed(2),
      memo: rowToSplit.memo,
    }));
    
    const rowIndex = rows.findIndex(r => r.id === rowId);
    const updatedRows = [
      ...rows.slice(0, rowIndex),
      ...newRows,
      ...rows.slice(rowIndex + 1)
    ];
    
    setRows(updatedRows);
    
    toast({
      title: "Row Split",
      description: `Split $${fmtMoney(totalValue)} evenly across ${lots.length} addresses`,
    });
  };

  const addExpenseRow = () => {
    setExpenseRows([...expenseRows, { id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
  };

  const removeExpenseRow = (id: string) => {
    if (expenseRows.length > 1) {
      setExpenseRows(expenseRows.filter(row => row.id !== id));
    }
  };

  const updateExpenseRow = (id: string, updates: Partial<CreditCardRow>) => {
    setExpenseRows(expenseRows.map(row => 
      row.id === id ? { ...row, ...updates } : row
    ));
  };

  const addJobCostRow = () => {
    setJobCostRows([...jobCostRows, { id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
  };

  const removeJobCostRow = (id: string) => {
    if (jobCostRows.length > 1) {
      setJobCostRows(jobCostRows.filter(row => row.id !== id));
    }
  };

  const updateJobCostRow = (id: string, updates: Partial<CreditCardRow>) => {
    setJobCostRows(jobCostRows.map(row => 
      row.id === id ? { ...row, ...updates } : row
    ));
  };

  const calculateTotal = () => {
    const expenseTotal = expenseRows.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0);
    const jobCostTotal = jobCostRows.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0);
    return expenseTotal + jobCostTotal;
  };

  // Register with unsaved changes context
  const { registerForm, unregisterForm } = useUnsavedChangesContext();

  useEffect(() => {
    if (recurringEdit) return;
    const handleSaveForContext = async () => {
      await handleSave('stay');
      initialFormStateRef.current = getFormStateSnapshot();
    };

    registerForm({
      hasChanges: hasFormChanges,
      onSave: handleSaveForContext,
    });

    return () => {
      unregisterForm();
    };
  }, [registerForm, unregisterForm, hasFormChanges, getFormStateSnapshot, recurringEdit]);

  const clearForm = () => {
    shownCardRef.current += 1;
    setTransactionType('purchase');
    setTransactionDate(new Date());
    setCreditCardAccount('');
    setCreditCardAccountId('');
    setVendor('');
    setReferenceNumber('');
    setVendorId('');
    setSelectedProjectId('');
    setExpenseRows([{ id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
    setJobCostRows([{ id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
    setCurrentIndex(-1);
    setIsViewingMode(false);
    setCurrentCreditCardId(null);
  };

  const createNewTransaction = () => {
    setCurrentIndex(-1);
    setIsViewingMode(false);
    setCurrentCreditCardId(null);
    setActiveTab("expense"); // Reset to default tab
    clearForm();
  };

  const goToPrevious = () => {
    if (currentIndex === -1) {
      if (creditCards.length > 0) {
        navigateToTransaction(0);
      }
    } else if (currentIndex < creditCards.length - 1) {
      navigateToTransaction(currentIndex + 1);
    }
  };

  const goToNext = () => {
    if (currentIndex > 0) {
      navigateToTransaction(currentIndex - 1);
    } else if (currentIndex === 0) {
      createNewTransaction();
    }
  };

  const handleDelete = async () => {
    if (!currentCreditCardId) return;
    
    await deleteCreditCard.mutateAsync(currentCreditCardId);
    createNewTransaction();
  };

  const handleSave = async (mode: boolean | 'stay') => {
    if (!creditCardAccountId) {
      toast({
        title: "Validation Error",
        description: "Please select a credit card account",
        variant: "destructive",
      });
      return;
    }

    if (!vendor.trim()) {
      toast({
        title: "Validation Error",
        description: "Please enter a vendor",
        variant: "destructive",
      });
      return;
    }

    if (costCodesLoading) {
      toast({
        title: "Please Wait",
        description: "Cost codes are still loading. Please try again in a moment.",
        variant: "destructive",
      });
      return;
    }

    const updatedJobCostRows = jobCostRows.map(row => {
      const amount = parseFloat(row.amount) || 0;
      if (amount > 0 && !row.costCodeId && row.costCode && row.costCode.trim()) {
        const typed = row.costCode.trim();
        
        let match = costCodes.find(cc => 
          cc.code.toLowerCase() === typed.split(' - ')[0].toLowerCase()
        );
        
        if (!match) {
          match = costCodes.find(cc => 
            `${cc.code} - ${cc.name}`.toLowerCase() === typed.toLowerCase() ||
            `${cc.code}${cc.name}`.toLowerCase() === typed.toLowerCase()
          );
        }
        
        if (!match) {
          const partialMatches = costCodes.filter(cc =>
            cc.code.toLowerCase().includes(typed.toLowerCase()) ||
            cc.name.toLowerCase().includes(typed.toLowerCase())
          );
          if (partialMatches.length === 1) {
            match = partialMatches[0];
          }
        }
        
        if (match) {
          return {
            ...row,
            costCodeId: match.id,
            costCode: `${match.code} - ${match.name}`
          };
        }
      }
      return row;
    });

    if (updatedJobCostRows.some((row, idx) => row.costCodeId !== jobCostRows[idx].costCodeId)) {
      setJobCostRows(updatedJobCostRows);
    }

    const lines: CreditCardLineData[] = [];

    expenseRows.forEach(row => {
      const amount = parseFloat(row.amount) || 0;
      if (amount > 0 && row.accountId) {
        lines.push({
          line_type: 'expense',
          account_id: row.accountId,
          project_id: projectId,
          amount,
          memo: row.memo,
          lot_id: undefined,
        });
      }
    });

    updatedJobCostRows.forEach(row => {
      const amount = parseFloat(row.amount) || 0;
      if (amount > 0 && row.costCodeId) {
        lines.push({
          line_type: 'job_cost',
          cost_code_id: row.costCodeId,
          project_id: projectId,
          amount,
          memo: row.memo,
          lot_id: row.lotId,
        });
      }
    });

    if (lines.length === 0) {
      let errorDetail = "Please add at least one line item with an amount. ";
      
      const invalidExpense = expenseRows.find(r => parseFloat(r.amount) > 0 && !r.accountId);
      const invalidJobCost = updatedJobCostRows.find(r => parseFloat(r.amount) > 0 && !r.costCodeId);
      
      const hasEmptyAmounts = [...expenseRows, ...updatedJobCostRows].some(r => 
        !r.amount || parseFloat(r.amount) === 0
      );
      if (hasEmptyAmounts && !invalidExpense && !invalidJobCost) {
        errorDetail += "Please enter amounts for your line items.";
      }
      
      if (invalidExpense) {
        errorDetail += "You have an expense row with an amount but no account selected. ";
      }
      if (invalidJobCost) {
        errorDetail += "You have a job cost row with an amount but the cost code wasn't selected from the dropdown. ";
      }
      
      toast({
        title: "Validation Error",
        description: errorDetail + "Make sure to SELECT items from the dropdown list, not just type them.",
        variant: "destructive",
      });
      return;
    }

    const creditCardData = {
      transaction_date: format(transactionDate, 'yyyy-MM-dd'),
      transaction_type: transactionType,
      credit_card_account_id: creditCardAccountId,
      vendor,
      reference_number: referenceNumber.trim() || null,
      project_id: selectedProjectId || projectId || undefined,
      amount: calculateTotal(),
      lines,
    };

    if (currentCreditCardId) {
      // Update existing credit card
      await updateCreditCard.mutateAsync({
        creditCardId: currentCreditCardId,
        data: creditCardData,
      });
      
      if (mode === true) {
        createNewTransaction();
      } else {
        toast({
          title: "Success",
          description: "Credit card transaction saved successfully",
        });
        if (mode === false) createNewTransaction();
      }
    } else {
      // Create new credit card
      const result = await createCreditCard.mutateAsync(creditCardData);

      // Finalize any pending attachments
      if (result?.id) {
        await finalizePendingAttachments(result.id);
        setCurrentCreditCardId(result.id);
        setIsViewingMode(true);
      }

      if (mode === true) {
        createNewTransaction();
      } else {
        toast({
          title: "Success",
          description: "Credit card transaction saved successfully",
        });
        if (mode === false) createNewTransaction();
      }
    }
  };

  const navigateToTransaction = (index: number) => {
    if (index < 0 || index >= creditCards.length) return;

    const card = creditCards[index];
    setCurrentIndex(index);
    setIsViewingMode(true);
    setCurrentCreditCardId(card.id);
    fillFormFromCard(card);
  };

  // Changes whenever another transaction (or a blank form) is shown, so a slow lookup can't label it.
  const shownCardRef = useRef(0);

  // Label saved accounts missing from the loaded lists (turned off, or lists still loading)
  const fillMissingAccounts = async (card: any) => {
    const shown = shownCardRef.current;
    const expenseAccountIds = (card.lines || [])
      .filter((l: any) => l.line_type === 'expense').map((l: any) => l.account_id);
    const missing = [card.credit_card_account_id, ...expenseAccountIds]
      .filter((id) => id && !accounts.some(a => a.id === id));
    if (missing.length === 0) return;
    const saved = await fetchAccountsByIds(missing);
    if (shownCardRef.current !== shown) return;
    const cardAcct = saved.get(card.credit_card_account_id);
    if (cardAcct) setCreditCardAccount(prev => prev || labelForAccount(cardAcct));
    setExpenseRows(rows => rows.map(r => {
      const acct = r.accountId && !r.account ? saved.get(r.accountId) : undefined;
      return acct ? { ...r, account: labelForAccount(acct) } : r;
    }));
  };

  const fillFormFromCard = (card: any) => {
    shownCardRef.current += 1;
    void fillMissingAccounts(card).catch((e) => console.error('Error loading card accounts:', e));
    setTransactionType(card.transaction_type as 'purchase' | 'refund');
    setTransactionDate(toDateLocal(card.transaction_date));
    
    const creditCardAcct = accounts.find(a => a.id === card.credit_card_account_id);
    setCreditCardAccountId(card.credit_card_account_id || '');
    setCreditCardAccount(creditCardAcct ? labelForAccount(creditCardAcct) : '');

    setVendor(card.vendor);
    setReferenceNumber(card.reference_number || '');
    setVendorId('');
    setSelectedProjectId(card.project_id || '');

    const expenseLines: CreditCardRow[] = [];
    const jobCostLines: CreditCardRow[] = [];

    card.lines?.forEach((line: any) => {
      const row: CreditCardRow = {
        id: line.id,
        amount: (Number(line.amount) || 0).toFixed(2),
        quantity: line.quantity?.toString() || '1',
        memo: line.memo || '',
        projectId: line.project_id,
        lotId: line.lot_id || undefined,
      };

      if (line.line_type === 'expense') {
        row.accountId = line.account_id;
        if (line.account_id) {
          const account = accounts.find(a => a.id === line.account_id) || line.accounts;
          if (account) {
            row.account = labelForAccount(account);
          }
        }
        expenseLines.push(row);
      } else {
        row.costCodeId = line.cost_code_id;
        if (line.cost_code_id) {
          const costCode = costCodes.find(cc => cc.id === line.cost_code_id);
          if (costCode) {
            row.costCode = `${costCode.code} - ${costCode.name}`;
          }
        }
        jobCostLines.push(row);
      }
    });

    setExpenseRows(expenseLines.length > 0 ? expenseLines : [{ id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
    setJobCostRows(jobCostLines.length > 0 ? jobCostLines : [{ id: crypto.randomUUID(), amount: '0.00', quantity: '1' }]);
    
    // Auto-select tab based on which rows have data
    const hasChartOfAccountsData = expenseLines.length > 0;
    const hasJobCostData = jobCostLines.length > 0;
    
    if (hasChartOfAccountsData) {
      setActiveTab("expense"); // Chart of Accounts takes priority
    } else if (hasJobCostData) {
      setActiveTab("job-cost"); // Job Cost only
    } else {
      setActiveTab("expense"); // Default to Chart of Accounts
    }
  };

  const recurringHydratedRef = useRef(false);
  useEffect(() => {
    if (!recurringEdit || recurringHydratedRef.current) return;
    if (!accounts.length || costCodesLoading) return;
    recurringHydratedRef.current = true;
    const t = recurringEdit.template;
    const td = t.template_data || {};
    fillFormFromCard({
      transaction_type: td.transaction_type || 'purchase',
      transaction_date: format(new Date(), 'yyyy-MM-dd'),
      credit_card_account_id: td.credit_card_account_id,
      vendor: td.vendor || '',
      reference_number: td.reference_number || '',
      project_id: td.project_id || t.project_id || '',
      lines: [...(t.recurring_transaction_lines || [])].sort((a, b) => a.line_number - b.line_number),
    });
    setVendorId(td.vendor_id || '');
    if (!td.credit_card_account_id && td.credit_card_account) setCreditCardAccount(td.credit_card_account);
  }, [recurringEdit, accounts, costCodesLoading]);

  const buildTemplatePayload = () => ({
    templateData: {
      credit_card_account: creditCardAccount,
      credit_card_account_id: creditCardAccountId,
      vendor: vendor,
      vendor_id: vendorId,
      reference_number: referenceNumber.trim() || null,
      transaction_type: transactionType,
      amount: calculateTotal(),
      project_id: selectedProjectId || projectId,
    },
    lines: [
      ...expenseRows.filter(r => parseFloat(r.amount) > 0).map((r, i) => ({
        line_type: "expense" as const,
        account_id: r.accountId,
        project_id: r.projectId,
        lot_id: undefined,
        quantity: parseFloat(r.quantity || "1") || 1,
        amount: parseFloat(r.amount) || 0,
        memo: r.memo,
        line_number: i + 1,
      })),
      ...jobCostRows.filter(r => parseFloat(r.amount) > 0).map((r, i) => ({
        line_type: "job_cost" as const,
        cost_code_id: r.costCodeId,
        project_id: r.projectId,
        lot_id: r.lotId,
        quantity: parseFloat(r.quantity || "1") || 1,
        amount: parseFloat(r.amount) || 0,
        memo: r.memo,
        line_number: i + 1,
      })),
    ],
  });

  const saveRecurring = async () => {
    if (!recurringEdit) return;
    if (!creditCardAccountId) { toast({ title: "Credit card account is required", variant: "destructive" }); return; }
    const { templateData, lines } = buildTemplatePayload();
    if (lines.length === 0) { toast({ title: "Add at least one line with an amount", variant: "destructive" }); return; }
    await updateRecurring.mutateAsync({ id: recurringEdit.template.id, template_data: { ...(recurringEdit.template.template_data || {}), ...templateData }, lines });
    recurringEdit.onSaved();
  };

  const handleCreditCardSelect = (creditCard: any) => {
    const index = creditCards.findIndex(cc => cc.id === creditCard.id);
    if (index !== -1) {
      navigateToTransaction(index);
    }
  };

  return (
    <Card className="p-6">
      <TooltipProvider>
        <div className="space-y-6">
          {/* Header with Navigation */}
          <div className={cn("flex flex-wrap items-center justify-between gap-4 border-b pb-4 mb-6", isRefund && "refund-surface rounded-md border p-4")}>
            <div className="flex flex-wrap items-center gap-4 min-w-0">
              <h1 className="flex items-center gap-2 text-3xl font-bold">
                {isRefund && <Undo2 className="h-6 w-6 shrink-0" aria-hidden="true" />}
                {isRefund ? 'CREDIT CARD REFUND' : 'CREDIT CARD'}
              </h1>
              
              {isTransactionLocked && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-md">
                  <Lock className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-medium text-amber-700">
                    {isReconciled ? 'Reconciled' : 'Period Closed'}
                  </span>
                </div>
              )}
              
              {/* Type Toggle */}
              <div className="flex items-center gap-2">
                <Label>Type:</Label>
                <ToggleGroup 
                  type="single" 
                  value={transactionType} 
                  onValueChange={(value) => !isTransactionLocked && value && setTransactionType(value as 'purchase' | 'refund')}
                  disabled={isTransactionLocked}
                  className="bg-muted p-0.5 rounded-md h-10"
                >
                  <ToggleGroupItem 
                    value="purchase" 
                    disabled={isTransactionLocked}
                    className="data-[state=on]:bg-background data-[state=on]:shadow-sm h-9"
                  >
                    Purchase
                  </ToggleGroupItem>
                  <ToggleGroupItem 
                    value="refund"
                    disabled={isTransactionLocked}
                    className="refund-toggle data-[state=on]:shadow-sm h-9"
                  >
                    Refund
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>
            
            <div className={recurringEdit ? "hidden" : "flex items-center gap-4"}>
              {/* Navigation Controls */}
              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="outline"
                  className="h-10"
                  onClick={() => setSearchDialogOpen(true)}
                >
                  <Search className="h-4 w-4 mr-2" />
                  Search
                </Button>
                
                <Button 
                  onClick={createNewTransaction} 
                  size="sm" 
                  variant="outline"
                  className="h-10"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  New
                </Button>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button 
                      onClick={goToPrevious} 
                      size="sm" 
                      variant="outline" 
                      disabled={(currentIndex >= creditCards.length - 1 && currentIndex !== -1) || creditCards.length === 0}
                      className="h-10 w-10 p-0"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Older transaction</p>
                  </TooltipContent>
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button 
                      onClick={goToNext} 
                      size="sm" 
                      variant="outline" 
                      disabled={currentIndex === -1}
                      className="h-10 w-10 p-0"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Newer transaction</p>
                  </TooltipContent>
                </Tooltip>
                
                {currentCreditCardId && isViewingMode && !isDateLocked(format(transactionDate, 'yyyy-MM-dd')) ? (
                  <DeleteButton
                    onDelete={handleDelete}
                    title="Delete Credit Card Transaction"
                    description="Are you sure you want to delete this credit card transaction? This action cannot be undone."
                    size="sm"
                    variant="destructive"
                    isLoading={deleteCreditCard.isPending}
                    className="h-10 w-10"
                  />
                ) : currentCreditCardId && isViewingMode && isDateLocked(format(transactionDate, 'yyyy-MM-dd')) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled
                    className="h-10 w-10"
                  >
                    <span className="text-lg">🔒</span>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled
                    className="opacity-50 h-10 w-10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {/* Date Picker */}
              <div className="flex items-center gap-2">
                <Label htmlFor="date" className="text-sm whitespace-nowrap">Date:</Label>
                <DateInputPicker 
                  date={transactionDate} 
                  onDateChange={setTransactionDate}
                />
              </div>
            </div>
          </div>

          {/* Main Form Fields */}
          <div className="grid grid-cols-12 gap-2 p-3 !w-full">
              <div className={`col-span-3 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label>Credit Card Account</Label>
                <AccountSearchInput
                  value={creditCardAccount}
                  onChange={(value) => { 
                    if (!isTransactionLocked) {
                      setCreditCardAccount(value); 
                      if (!value) setCreditCardAccountId(""); 
                    }
                  }}
                  onAccountSelect={(account) => {
                    if (!isTransactionLocked) {
                      setCreditCardAccount(labelForAccount(account));
                      setCreditCardAccountId(account.id);
                    }
                  }}
                  placeholder="Select credit card account"
                  projectId={projectId}
                  className="h-10"
                />
              </div>

              <div className={`col-span-5 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label>Vendor</Label>
                <VendorSearchInput
                  value={vendor}
                  onChange={(v) => !isTransactionLocked && setVendor(v)}
                  onCompanySelect={(company) => {
                    if (!isTransactionLocked) setVendor(company.company_name);
                  }}
                  placeholder="Enter vendor name"
                />
              </div>

              <div className={`col-span-2 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label>Reference No.</Label>
                <Input
                  value={referenceNumber}
                  onChange={(e) => !isTransactionLocked && setReferenceNumber(e.target.value)}
                  placeholder="Reference No."
                  className="h-10"
                  readOnly={isTransactionLocked}
                />
              </div>

              <div className={`col-span-2 min-w-0 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label>Attachments</Label>
                <AttachmentFilesRow
                  files={attachments}
                  onFileUpload={isTransactionLocked ? async () => [] : uploadFiles}
                  onDeleteFile={isTransactionLocked ? async () => {} : deleteFile}
                  isUploading={isUploading}
                  entityType="credit_card"
                />
              </div>

            </div>

          {/* Transaction Details Section */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <div className="grid grid-cols-12 gap-2 p-3">
              <div className="col-span-3">
                <TabsList className="grid grid-cols-2 w-auto">
                  <TabsTrigger value="expense">Chart of Accounts</TabsTrigger>
                  <TabsTrigger value="job-cost">Job Cost</TabsTrigger>
                </TabsList>
              </div>
            </div>

            <TabsContent value="expense" className="space-y-4">
              <div className="border rounded-lg overflow-visible">
                <div className="grid grid-cols-12 gap-2 p-3 bg-muted font-medium text-sm">
                  <div className="col-span-3">Account</div>
                  <div className={showAccountAddressColumn ? "col-span-4" : "col-span-5"}>Description</div>
                  <div className="col-span-1">Quantity</div>
                  <div className="col-span-1">Cost</div>
                  <div className="col-span-1">Total</div>
                  {showAccountAddressColumn && <div className="col-span-1">Address</div>}
                  <div className="col-span-1 text-center">Action</div>
                </div>

                {expenseRows.map((row) => {
                  const quantity = parseFloat(row.quantity || '1') || 1;
                  const cost = parseFloat(row.amount) || 0;
                  const total = quantity * cost;
                  
                  return (
                    <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                      <div className="col-span-3">
                        <AccountSearchInput
                          value={row.account || ''}
                          onChange={(value) => {
                            updateExpenseRow(row.id, { account: value });
                            if (!value) {
                              updateExpenseRow(row.id, { accountId: '' });
                            }
                          }}
                          onAccountSelect={(account) => {
                            updateExpenseRow(row.id, {
                              accountId: account.id,
                              account: labelForAccount(account)
                            });
                          }}
                          placeholder="Select account..."
                          projectId={projectId}
                          className="h-10"
                        />
                      </div>
                      <div className={showAccountAddressColumn ? "col-span-4" : "col-span-5"}>
                        <Input
                          value={row.memo || ''}
                          onChange={(e) => updateExpenseRow(row.id, { memo: e.target.value })}
                          placeholder="Description..."
                          className="h-10"
                        />
                      </div>
                      <div className="col-span-1">
                        <Input
                          type="number"
                          step="1"
                          value={row.quantity || '1'}
                          onChange={(e) => updateExpenseRow(row.id, { quantity: e.target.value })}
                          placeholder="1"
                          className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      <div className="col-span-1">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                          <CostInput
                            value={row.amount}
                            onChange={(value) => updateExpenseRow(row.id, { amount: value })}
                            className="h-10 pl-6"
                          />
                        </div>
                      </div>
                      <div className="col-span-1">
                        <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                          ${fmtMoney(total)}
                        </div>
                      </div>
                      {showAccountAddressColumn && (
                        <div className="col-span-1">
                          <Select
                            value={row.lotId || ""}
                            onValueChange={(value) => updateExpenseRow(row.id, { lotId: value })}
                          >
                            <SelectTrigger className="h-10">
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent>
                              {lots.map((lot) => (
                                <SelectItem key={lot.id} value={lot.id}>
                                  {lot.lot_name || `Lot ${lot.lot_number}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="col-span-1 flex justify-center items-center gap-1">
                        {showAccountAddressColumn && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  onClick={() => splitRowEvenly(row.id, 'expense')}
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0"
                                  disabled={!!row.lotId || (parseFloat(row.amount) || 0) <= 0}
                                >
                                  <Divide className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Split evenly across all addresses</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                        <Button
                          onClick={() => removeExpenseRow(row.id)}
                          size="sm"
                          variant="destructive"
                          disabled={expenseRows.length === 1}
                          className="h-10 w-10 p-0"
                        >
                          <Trash2 className="h-4 w-4 text-white" />
                        </Button>
                        <Button
                          type="button"
                          onClick={addExpenseRow}
                          size="sm"
                          variant="outline"
                          className="h-10 w-10 p-0"
                        >
                          +
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="job-cost" className="space-y-4">
              <div className="border rounded-lg overflow-visible">
                <div className="grid grid-cols-12 gap-2 p-3 bg-muted font-medium text-sm">
                  <div className="col-span-3">Cost Code</div>
                  <div className={showAddressColumn ? "col-span-4" : "col-span-5"}>Description</div>
                  <div className="col-span-1">Quantity</div>
                  <div className="col-span-1">Cost</div>
                  <div className="col-span-1">Total</div>
                  {showAddressColumn && <div className="col-span-1">Address</div>}
                  <div className="col-span-1 text-center">Action</div>
                </div>

                {jobCostRows.map((row) => {
                  const amount = parseFloat(row.amount) || 0;
                  const isInvalid = amount > 0 && !row.costCodeId && row.costCode && row.costCode.trim();
                  const quantity = parseFloat(row.quantity || '1') || 1;
                  const cost = parseFloat(row.amount) || 0;
                  const total = quantity * cost;
                  
                  return (
                    <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                      <div className="col-span-3">
                        <CostCodeSearchInput
                          value={row.costCode || ''}
                          onChange={(value) => {
                            updateJobCostRow(row.id, { costCode: value });
                            if (!value) {
                              updateJobCostRow(row.id, { costCodeId: '' });
                            }
                          }}
                          onCostCodeSelect={(costCode) => {
                            updateJobCostRow(row.id, {
                              costCodeId: costCode.id,
                              costCode: `${costCode.code} - ${costCode.name}`
                            });
                          }}
                          placeholder="Select cost code..."
                          className={cn("h-10", isInvalid && "ring-1 ring-destructive")}
                        />
                        {isInvalid && (
                          <p className="text-xs text-destructive mt-1">
                            Select a cost code from the dropdown list
                          </p>
                        )}
                      </div>
                      <div className={showAddressColumn ? "col-span-4" : "col-span-5"}>
                        <Input
                          value={row.memo || ''}
                          onChange={(e) => updateJobCostRow(row.id, { memo: e.target.value })}
                          placeholder="Description..."
                          className="h-10"
                        />
                      </div>
                      <div className="col-span-1">
                        <Input
                          type="number"
                          step="1"
                          value={row.quantity || '1'}
                          onChange={(e) => updateJobCostRow(row.id, { quantity: e.target.value })}
                          placeholder="1"
                          className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      <div className="col-span-1">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                          <CostInput
                            value={row.amount}
                            onChange={(value) => updateJobCostRow(row.id, { amount: value })}
                            className="h-10 pl-6"
                          />
                        </div>
                      </div>
                      <div className="col-span-1">
                        <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                          ${fmtMoney(total)}
                        </div>
                      </div>
                      {showAddressColumn && (
                        <div className="col-span-1">
                          <Select
                            value={row.lotId || ""}
                            onValueChange={(value) => updateJobCostRow(row.id, { lotId: value })}
                          >
                            <SelectTrigger className="h-10">
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent>
                              {lots.map((lot) => (
                                <SelectItem key={lot.id} value={lot.id}>
                                  {lot.lot_name || `Lot ${lot.lot_number}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="col-span-1 flex justify-center items-center gap-1">
                        {showAddressColumn && (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  onClick={() => splitRowEvenly(row.id, 'job_cost')}
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0"
                                  disabled={!!row.lotId || (parseFloat(row.amount) || 0) <= 0}
                                >
                                  <Divide className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Split evenly across all addresses</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                        <Button
                          onClick={() => removeJobCostRow(row.id)}
                          size="sm"
                          variant="destructive"
                          disabled={jobCostRows.length === 1}
                          className="h-10 w-10 p-0"
                        >
                          <Trash2 className="h-4 w-4 text-white" />
                        </Button>
                        <Button
                          type="button"
                          onClick={addJobCostRow}
                          size="sm"
                          variant="outline"
                          className="h-10 w-10 p-0"
                        >
                          +
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          </Tabs>

            {/* Footer with Total and Actions */}
          <div className={cn("p-3 border rounded-lg", isRefund ? "refund-surface" : "bg-muted")}>
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="text-base font-semibold">
                {isRefund ? 'Total Refund' : 'Total'}: ${fmtMoney(calculateTotal())}
              </div>
              {recurringEdit ? (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" className="h-10" onClick={recurringEdit.onCancel}>Cancel</Button>
                  <Button type="button" size="sm" className="h-10" onClick={saveRecurring} disabled={updateRecurring.isPending}>
                    {updateRecurring.isPending ? "Saving..." : "Save Recurring"}
                  </Button>
                </div>
              ) : isTransactionLocked ? (
                <div className="flex items-center gap-2 text-amber-700">
                  <Lock className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-medium">This transaction cannot be edited</span>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMemorizeDialogOpen(true)}
                    size="sm"
                    className="h-10"
                  >
                    Memorize
                  </Button>
                  <Button 
                    type="button"
                    variant="outline" 
                    onClick={clearForm} 
                    size="sm" 
                    className="h-10"
                  >
                    Clear
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave(true)}
                    disabled={createCreditCard.isPending}
                  >
                    {createCreditCard.isPending ? "Saving..." : "Save & New"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave(false)}
                    disabled={createCreditCard.isPending || updateCreditCard.isPending}
                  >
                    {createCreditCard.isPending || updateCreditCard.isPending ? "Saving..." : "Save & Close"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave('stay')}
                    disabled={createCreditCard.isPending || updateCreditCard.isPending}
                  >
                    {createCreditCard.isPending || updateCreditCard.isPending ? "Saving..." : "Save Entry"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
        
        <CreditCardSearchDialog
          open={searchDialogOpen}
          onOpenChange={setSearchDialogOpen}
          creditCards={creditCards}
          isLoading={false}
          isDateLocked={isDateLocked}
          onCreditCardSelect={handleCreditCardSelect}
          onDeleteCreditCard={async (creditCardId) => {
            await deleteCreditCard.mutateAsync(creditCardId);
          }}
        />

        {/* Memorize Dialog */}
        <MemorizeTransactionDialog
          projectId={selectedProjectId || projectId}
          open={memorizeDialogOpen}
          onOpenChange={setMemorizeDialogOpen}
          transactionType="credit_card"
          templateData={buildTemplatePayload().templateData}
          lines={buildTemplatePayload().lines}
          defaultName={vendor}
        />
      </TooltipProvider>
    </Card>
  );
}
