import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useUnsavedChangesContext } from "@/contexts/UnsavedChangesContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CostInput, fmtMoney } from "./MoneyCostInput";
import { Label } from "@/components/ui/label";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { format } from "date-fns";
import { CalendarIcon, Plus, Trash2, ChevronLeft, ChevronRight, Search, Lock, Printer, Settings, Divide } from "lucide-react";
import { cn } from "@/lib/utils";
import { useProjectExcludedAccountIds } from "@/hooks/useProjectExcludedAccountIds";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/components/ui/delete-button";
import { useProject } from "@/hooks/useProject";
import { useAccounts } from "@/hooks/useAccounts";
import { fetchAccountsByIds } from "@/lib/fetchAccountsByIds";
import { useProjectDefaultBankAccountId } from "@/hooks/useProjectDefaultBankAccountId";
import { useProjectAccountNames, resolveAccountName } from "@/hooks/useProjectAccountNames";
import { useChecks, CheckData, CheckLineData } from "@/hooks/useChecks";
import { useProjectCheckSettings } from "@/hooks/useProjectCheckSettings";
import { toast } from "@/hooks/use-toast";
import { useCostCodeSearch } from "@/hooks/useCostCodeSearch";
import { toDateLocal } from "@/utils/dateOnly";
import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { CheckAttachmentUpload, CheckAttachment } from "@/components/checks/CheckAttachmentUpload";
import { CheckSearchDialog } from "@/components/checks/CheckSearchDialog";
import { useLots } from "@/hooks/useLots";
import { CheckPrintPreview } from "@/components/checks/CheckPrintPreview";
import { CheckPrintSettingsDialog } from "@/components/checks/CheckPrintSettingsDialog";
import { useCheckPrintSettings } from "@/hooks/useCheckPrintSettings";
import { MemorizeTransactionDialog } from "./MemorizeTransactionDialog";
import { useRecurringTransactions, type RecurringTransaction, type RecurringTransactionLine } from "@/hooks/useRecurringTransactions";

interface CheckRow {
  id: string;
  account: string;
  accountId?: string;
  project: string;
  projectId?: string;
  quantity?: string;
  amount: string;
  memo: string;
  lotId?: string;
}

interface WriteChecksContentProps {
  projectId?: string;
  recurringTemplate?: RecurringTransaction | null;
  onClearTemplate?: () => void;
  recurringEdit?: { template: RecurringTransaction; onSaved: () => void; onCancel: () => void };
}

export function WriteChecksContent({ projectId, recurringTemplate, onClearTemplate, recurringEdit }: WriteChecksContentProps) {
  const { updateRecurring } = useRecurringTransactions(projectId);
  const navigate = useNavigate();
  const { isDateLocked, latestClosedDate } = useClosedPeriodCheck(projectId);
  const [checkDate, setCheckDate] = useState<Date>(new Date());
  const [payTo, setPayTo] = useState<string>("");
  const [checkNumber, setCheckNumber] = useState<string>("");
  const [bankAccount, setBankAccount] = useState<string>("");
  const [bankAccountId, setBankAccountId] = useState<string>("");
  const [payToName, setPayToName] = useState<string>("");
  
  const hasInitiallyLoaded = useRef(false);

  const [companyName, setCompanyName] = useState<string>("Your Company Name");
  const [companyAddress, setCompanyAddress] = useState<string>("123 Business Street");
  const [companyCityState, setCompanyCityState] = useState<string>("City, State 12345");

  const [rowErrors, setRowErrors] = useState<Record<string, boolean>>({});

  const [manualAmount, setManualAmount] = useState<string>("");
  const [useManualAmount, setUseManualAmount] = useState<boolean>(false);

  const [routingNumber, setRoutingNumber] = useState<string>("123456789");
  const [accountNumber, setAccountNumber] = useState<string>("1234567890");
  const [bankName, setBankName] = useState<string>("Your Bank Name");

  const [jobCostRows, setJobCostRows] = useState<CheckRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);
  const [expenseRows, setExpenseRows] = useState<CheckRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);

  const [currentEntryIndex, setCurrentEntryIndex] = useState<number>(-1);
  const [isViewingMode, setIsViewingMode] = useState(false);
  const [currentCheckId, setCurrentCheckId] = useState<string | null>(null);

  // Attachments
  const [attachments, setAttachments] = useState<CheckAttachment[]>([]);

  // Active tab state for controlled Tabs
  const [activeTab, setActiveTab] = useState<string>("other");

  // Search dialog state
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);

  // Print dialog states
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printSettingsOpen, setPrintSettingsOpen] = useState(false);
  
  // Memorize dialog state
  const [memorizeDialogOpen, setMemorizeDialogOpen] = useState(false);

  // Track initial state for unsaved changes detection
  const initialFormStateRef = useRef<string>("");
  
  const getFormStateSnapshot = useCallback(() => {
    return JSON.stringify({
      checkDate: checkDate.toISOString(),
      payTo,
      checkNumber,
      bankAccountId,
      jobCostRows: jobCostRows.map(r => ({ accountId: r.accountId, amount: r.amount, memo: r.memo })),
      expenseRows: expenseRows.map(r => ({ accountId: r.accountId, amount: r.amount, memo: r.memo })),
    });
  }, [checkDate, payTo, checkNumber, bankAccountId, jobCostRows, expenseRows]);

  const latestSnapshotRef = useRef(getFormStateSnapshot);
  latestSnapshotRef.current = getFormStateSnapshot;

  const hasFormChanges = useCallback(() => {
    // If we're in viewing mode and haven't made changes, no unsaved changes
    if (!initialFormStateRef.current) return false;
    const currentState = getFormStateSnapshot();
    return currentState !== initialFormStateRef.current;
  }, [getFormStateSnapshot]);

  // Update initial state when loading a check or creating new
  useEffect(() => {
    // Small delay to let state settle
    const timer = setTimeout(() => {
      initialFormStateRef.current = latestSnapshotRef.current();
    }, 100);
    return () => clearTimeout(timer);
  }, [currentCheckId, isViewingMode]);

  const { data: project } = useProject(projectId || "");
  const { accounts } = useAccounts();

  // Project-specific accounts (accounts.project_id = current project). useAccounts()
  // only returns global accounts, so without this a project-scoped account can't be
  // resolved from its text at save time.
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

  const { data: excludedAccountIds } = useProjectExcludedAccountIds(projectId);
  const allAccounts = useMemo(
    () => ([...(accounts as any[]), ...((projectScopedAccounts as any[]) ?? [])]),
    [accounts, projectScopedAccounts]
  );
  const defaultBankAccountId = useProjectDefaultBankAccountId(projectId);
  const { data: accountNameOverrides } = useProjectAccountNames(projectId);
  const labelForAccount = (acct: { id: string; code: string; name: string }) =>
    `${acct.code} - ${resolveAccountName(acct, accountNameOverrides ?? null)}`;

  // Auto-fill the default bank account when starting a new check
  useEffect(() => {
    if (!isViewingMode && !bankAccountId && defaultBankAccountId) {
      const acct = allAccounts.find((a: any) => a.id === defaultBankAccountId);
      if (acct) {
        setBankAccountId(acct.id);
        setBankAccount(labelForAccount(acct));
        // The auto-filled default is not a user edit, so it must not trigger "Unsaved Changes"
        if (initialFormStateRef.current) {
          initialFormStateRef.current = JSON.stringify({
            ...JSON.parse(initialFormStateRef.current),
            bankAccountId: acct.id,
          });
        }
      }
    }
  }, [isViewingMode, bankAccountId, defaultBankAccountId, allAccounts, accountNameOverrides]);

  // Keep displayed account labels in sync when project account name overrides load or change
  useEffect(() => {
    if (!accountNameOverrides) return;
    if (bankAccountId) {
      const acct = allAccounts.find((a: any) => a.id === bankAccountId);
      if (acct) {
        const next = labelForAccount(acct);
        setBankAccount(prev => (prev && prev !== next ? next : prev));
      }
    }
    setExpenseRows(rows => {
      let changed = false;
      const updated = rows.map(r => {
        if (!r.accountId || !r.account) return r;
        const acct = allAccounts.find((a: any) => a.id === r.accountId);
        if (!acct) return r;
        const next = labelForAccount(acct);
        if (r.account === next) return r;
        changed = true;
        return { ...r, account: next };
      });
      return changed ? updated : rows;
    });
  }, [accountNameOverrides, allAccounts, bankAccountId]);
  const { checks = [], isLoading: checksLoading, createCheck, updateCheck, deleteCheck } = useChecks();
  const { costCodes } = useCostCodeSearch();
  const { lots } = useLots(projectId);
  const showAddressColumn = lots.length > 1;
  // Addresses belong only to job-cost lines; account lines never carry or split by an address.
  const showAccountAddressColumn = false;
  const {
    settings,
    getNextCheckNumber,
  } = useProjectCheckSettings(projectId);
  const { effectiveSettings: printSettings } = useCheckPrintSettings(projectId);

  const filteredChecks = useMemo(() => {
    if (!projectId) return checks;
    return checks.filter(check => check.project_id === projectId);
  }, [checks, projectId]);

  // Determine if transaction is locked (reconciled OR closed period)
  const currentCheck = currentEntryIndex >= 0 ? filteredChecks[currentEntryIndex] : null;
  const isReconciled = currentCheck?.reconciled || 
                       !!currentCheck?.reconciliation_id || 
                       !!currentCheck?.reconciliation_date;
  const isPeriodLocked = isViewingMode && isDateLocked(format(checkDate, 'yyyy-MM-dd'));
  const isTransactionLocked = isViewingMode && (isReconciled || isPeriodLocked);

  const totalCount = isViewingMode ? filteredChecks.length : filteredChecks.length + 1;
  const currentPosition = isViewingMode ? currentEntryIndex + 1 : 1;

  // Register with unsaved changes context
  const { registerForm, unregisterForm } = useUnsavedChangesContext();

  useEffect(() => {
    if (recurringEdit) return;
    const handleSaveForContext = async () => {
      await handleSaveEntry();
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

  useEffect(() => {
    if (settings) {
      if (settings.company_name) setCompanyName(settings.company_name);
      if (settings.company_address) setCompanyAddress(settings.company_address);
      if (settings.company_city_state) setCompanyCityState(settings.company_city_state);
    }
  }, [settings]);

  useEffect(() => {
    if (settings && !checkNumber && !isViewingMode) {
      setCheckNumber(getNextCheckNumber());
    }
  }, [settings, checkNumber, getNextCheckNumber, isViewingMode]);

  useEffect(() => {
    if (recurringEdit) return;
    if (!checksLoading && filteredChecks.length > 0 && !hasInitiallyLoaded.current && currentEntryIndex !== -1) {
      setCurrentEntryIndex(0);
      loadCheckData(filteredChecks[0]);
      hasInitiallyLoaded.current = true;
    }
  }, [filteredChecks, checksLoading, currentEntryIndex]);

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
    
    const newRows: CheckRow[] = lots.map((lot, index) => ({
      id: `${rowId}_split_${lot.id}`,
      account: rowToSplit.account,
      accountId: rowToSplit.accountId,
      project: rowToSplit.project,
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

  const addJobCostRow = () => {
    const newRow: CheckRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "1",
      amount: "",
      memo: ""
    };
    setJobCostRows([...jobCostRows, newRow]);
  };

  const removeJobCostRow = (id: string) => {
    if (jobCostRows.length > 1) {
      setJobCostRows(jobCostRows.filter(row => row.id !== id));
    }
  };

  const updateJobCostRow = (id: string, field: keyof CheckRow, value: string) => {
    setJobCostRows(prev => prev.map(row =>
      row.id === id ? { ...row, [field]: value } : row
    ));
    if (field === 'accountId' && value) {
      setRowErrors(prev => ({ ...prev, [id]: false }));
    }
  };

  // Apply several fields in a SINGLE state update so a selection (id + label)
  // can't be clobbered by a second setState reading stale state.
  const updateJobCostRowFields = (id: string, fields: Partial<CheckRow>) => {
    setJobCostRows(prev => prev.map(row =>
      row.id === id ? { ...row, ...fields } : row
    ));
    if (fields.accountId) {
      setRowErrors(prev => ({ ...prev, [id]: false }));
    }
  };

  const addExpenseRow = () => {
    const newRow: CheckRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "1",
      amount: "",
      memo: ""
    };
    setExpenseRows([...expenseRows, newRow]);
  };

  const removeExpenseRow = (id: string) => {
    if (expenseRows.length > 1) {
      setExpenseRows(expenseRows.filter(row => row.id !== id));
    }
  };

  const updateExpenseRow = (id: string, field: keyof CheckRow, value: string) => {
    setExpenseRows(prev => prev.map(row =>
      row.id === id ? { ...row, [field]: value } : row
    ));
    if (field === 'accountId' && value) {
      setRowErrors(prev => ({ ...prev, [id]: false }));
    }
  };

  const updateExpenseRowFields = (id: string, fields: Partial<CheckRow>) => {
    setExpenseRows(prev => prev.map(row =>
      row.id === id ? { ...row, ...fields } : row
    ));
    if (fields.accountId) {
      setRowErrors(prev => ({ ...prev, [id]: false }));
    }
  };

  const calculateTotal = () => {
    const jobCostTotal = jobCostRows.reduce((total, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return total + Math.round(q * c * 100) / 100;
    }, 0);

    const expenseTotal = expenseRows.reduce((total, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return total + Math.round(q * c * 100) / 100;
    }, 0);

    return (jobCostTotal + expenseTotal).toFixed(2);
  };

  const getDisplayAmount = () => {
    const amount = useManualAmount && manualAmount ? parseFloat(manualAmount).toFixed(2) : calculateTotal();
    return parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const validateCheckAmountMatchesLineItems = (): boolean => {
    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());
    const lineItemsTotal = parseFloat(calculateTotal());
    const difference = Math.abs(checkAmount - lineItemsTotal);
    return difference < 0.01;
  };

  const validateRowSelection = (row: CheckRow) => {
    const hasAmount = amountOfRow(row) > 0;
    const hasSelection = !!row.accountId;
    return !hasAmount || hasSelection;
  };

  const numberToWords = (num: number): string => {
    if (num === 0) return "Zero";

    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
    const teens = ["Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const thousands = ["", "Thousand", "Million", "Billion"];

    const convertChunk = (n: number): string => {
      if (n === 0) return "";
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100) {
        const tensDigit = Math.floor(n / 10);
        const onesDigit = n % 10;
        return tens[tensDigit] + (onesDigit ? " " + ones[onesDigit] : "");
      }
      const hundredsDigit = Math.floor(n / 100);
      const remainder = n % 100;
      return ones[hundredsDigit] + " Hundred" + (remainder ? " " + convertChunk(remainder) : "");
    };

    const dollars = Math.floor(num);
    const cents = Math.round((num - dollars) * 100);

    let result = "";
    let chunkIndex = 0;
    let tempDollars = dollars;

    while (tempDollars > 0) {
      const chunk = tempDollars % 1000;
      if (chunk !== 0) {
        const chunkWords = convertChunk(chunk);
        result = chunkWords + (thousands[chunkIndex] ? " " + thousands[chunkIndex] : "") + (result ? " " + result : "");
      }
      tempDollars = Math.floor(tempDollars / 1000);
      chunkIndex++;
    }

    result = result || "Zero";
    result += " and " + cents.toString().padStart(2, "0") + "/100 Dollars";

    return result;
  };

  const normalize = (s: string) => s.trim().toLowerCase();

  const extractLeadingCode = (text: string): string | null => {
    if (!text) return null;
    const trimmed = text.trim();
    const dashIdx = trimmed.indexOf("-");
    if (dashIdx > 0) {
      const left = trimmed.slice(0, dashIdx).trim();
      if (/^\d+[A-Za-z0-9.]*$/.test(left)) return left;
    }
    const match = trimmed.match(/^[A-Za-z0-9.]+/);
    return match ? match[0] : null;
  };

  const findCostCodeIdFromText = (text: string | undefined): string | undefined => {
    if (!text) return undefined;
    const leading = extractLeadingCode(text);
    if (leading) {
      const exact = costCodes.find(cc => cc.code.toLowerCase() === leading.toLowerCase());
      if (exact) return exact.id;
    }
    const q = normalize(text);
    const matches = costCodes.filter(cc =>
      cc.code.toLowerCase().includes(q) || cc.name.toLowerCase().includes(q)
    );
    return matches.length === 1 ? matches[0].id : undefined;
  };

  const findAccountIdFromText = (text: string | undefined): string | undefined => {
    if (!text) return undefined;
    // Accounts turned off for this job cannot be picked by typing them.
    const selectableAccounts = allAccounts.filter(acc => !excludedAccountIds?.has(acc.id));
    const leading = extractLeadingCode(text);
    if (leading) {
      const exact = selectableAccounts.find(acc => String(acc.code || "").toLowerCase() === leading.toLowerCase());
      if (exact) return String(exact.id);
    }
    const q = normalize(text);
    const matches = selectableAccounts.filter(acc =>
      String(acc.code || "").toLowerCase().includes(q) ||
      String(acc.name || "").toLowerCase().includes(q) ||
      resolveAccountName(acc, accountNameOverrides ?? null).toLowerCase().includes(q)
    );
    return matches.length === 1 ? String(matches[0].id) : undefined;
  };

  const amountOfRow = (row: CheckRow) => ((parseFloat(row.quantity || "1") || 0) * (parseFloat(row.amount || "0") || 0));

  // Always trust the visible bank-account text at save time. If the user typed
  // or picked a new bank but the hidden id state lagged, resolve from text.
  const resolveBankAccountIdForSave = (): string => {
    if (!bankAccount) return bankAccountId;
    const target = bankAccount.trim().toLowerCase();
    const exact = allAccounts.find(
      (a) => labelForAccount(a).toLowerCase() === target || `${a.code} - ${a.name}`.toLowerCase() === target
    );
    if (exact) return String(exact.id);
    const resolved = findAccountIdFromText(bankAccount);
    return resolved || bankAccountId;
  };

  const createNewCheck = () => {
    setIsViewingMode(false);
    setCurrentEntryIndex(-1);
    setCurrentCheckId(null);
    setActiveTab("other"); // Reset to default tab
    handleClear();
  };

  const navigateToPrevious = () => {
    // Navigate to older checks (right arrow, higher index)
    if (currentEntryIndex === -1 && filteredChecks.length > 0) {
      // From "New" state, load the most recent check
      setCurrentEntryIndex(0);
      loadCheckData(filteredChecks[0]);
    } else if (currentEntryIndex < filteredChecks.length - 1) {
      const newIndex = currentEntryIndex + 1;
      setCurrentEntryIndex(newIndex);
      loadCheckData(filteredChecks[newIndex]);
    }
  };

  const navigateToNext = () => {
    // Navigate to newer checks (left arrow, lower index)
    if (currentEntryIndex > 0) {
      const newIndex = currentEntryIndex - 1;
      setCurrentEntryIndex(newIndex);
      loadCheckData(filteredChecks[newIndex]);
    }
  };

  // Changes whenever another check (or a blank form) is shown, so a slow lookup can't label it.
  const shownCheckRef = useRef(0);

  // Label saved accounts missing from the loaded lists (turned off, or lists still loading)
  const fillMissingAccounts = async (check: any) => {
    const shown = shownCheckRef.current;
    const expenseAccountIds = (check.check_lines || [])
      .filter((l: any) => l.line_type !== 'job_cost').map((l: any) => l.account_id);
    const missing = [check.bank_account_id, ...expenseAccountIds]
      .filter((id) => id && !allAccounts.some(a => a.id === id));
    if (missing.length === 0) return;
    const saved = await fetchAccountsByIds(missing);
    if (shownCheckRef.current !== shown) return;
    const bank = saved.get(check.bank_account_id);
    if (bank) setBankAccount(prev => prev || labelForAccount(bank));
    setExpenseRows(rows => rows.map(r => {
      const acct = r.accountId && !r.account ? saved.get(r.accountId) : undefined;
      return acct ? { ...r, account: labelForAccount(acct) } : r;
    }));
  };

  const loadCheckData = (check: any) => {
    if (!check) return;
    shownCheckRef.current += 1;
    void fillMissingAccounts(check).catch((e) => console.error('Error loading check accounts:', e));
    
    setCurrentCheckId(check.id);
    setIsViewingMode(true);

    // Load existing attachments for this check
    setAttachments([]);
    if (check.id) {
      supabase
        .from('check_attachments')
        .select('id, file_name, file_path, file_size, content_type')
        .eq('check_id', check.id)
        .order('uploaded_at', { ascending: true })
        .then(({ data, error }) => {
          if (error) {
            console.error('Error loading check attachments:', error);
            return;
          }
          setAttachments((data ?? []) as CheckAttachment[]);
        });
    }
    
    setCheckDate(toDateLocal(check.check_date));
    setPayTo(check.pay_to || "");
    setPayToName(check.pay_to || "");
    setCheckNumber(check.check_number || "");
    
    // Set bank account display value and ID
    const bankAcct = allAccounts.find(a => a.id === check.bank_account_id);
    setBankAccount(bankAcct ? labelForAccount(bankAcct) : "");
    setBankAccountId(check.bank_account_id || "");
    
    setCompanyName(check.company_name || "Your Company Name");
    setCompanyAddress(check.company_address || "123 Business Street");
    setCompanyCityState(check.company_city_state || "City, State 12345");
    setBankName(check.bank_name || "Your Bank Name");
    setRoutingNumber(check.routing_number || "123456789");
    setAccountNumber(check.account_number || "1234567890");
    
    const jobCostLinesData: CheckRow[] = [];
    const expenseLinesData: CheckRow[] = [];
    
    (check.check_lines || []).forEach((line: any) => {
      let displayAccount = "";
      
      if (line.line_type === 'job_cost') {
        // Look up cost code and format as "code - name"
        const costCode = costCodes.find(cc => cc.id === line.cost_code_id);
        displayAccount = costCode ? `${costCode.code} - ${costCode.name}` : "";
      } else {
        // Look up account and format as "code - name"
        const account = allAccounts.find(a => a.id === line.account_id);
        displayAccount = account ? labelForAccount(account) : "";
      }
      
      const row: CheckRow = {
        id: line.id,
        account: displayAccount,
        accountId: line.line_type === 'job_cost' ? line.cost_code_id : line.account_id,
        project: line.project_id || "",
        projectId: line.project_id || "",
        quantity: "1",
        amount: line.amount?.toString() || "",
        memo: line.memo || "",
        lotId: line.lot_id || undefined
      };
      
      if (line.line_type === 'job_cost') {
        jobCostLinesData.push(row);
      } else {
        expenseLinesData.push(row);
      }
    });
    
    setJobCostRows(jobCostLinesData.length > 0 ? jobCostLinesData : [
      { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
    ]);
    setExpenseRows(expenseLinesData.length > 0 ? expenseLinesData : [
      { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
    ]);
    
    // Auto-select tab based on which rows have data
    const hasChartOfAccountsData = expenseLinesData.length > 0;
    const hasJobCostData = jobCostLinesData.length > 0;
    
    if (hasChartOfAccountsData) {
      setActiveTab("other"); // Chart of Accounts takes priority
    } else if (hasJobCostData) {
      setActiveTab("job-cost"); // Job Cost only
    } else {
      setActiveTab("other"); // Default to Chart of Accounts
    }
  };

  const handleCheckSelect = (check: any) => {
    // Find the index of the selected check in filteredChecks
    const index = filteredChecks.findIndex(c => c.id === check.id);
    if (index !== -1) {
      setCurrentEntryIndex(index);
      loadCheckData(check);
    }
  };

  const handleDelete = async () => {
    if (!currentCheckId) return;
    
    await deleteCheck.mutateAsync(currentCheckId);
    
    createNewCheck();
  };

  const resolveRowsForSave = (rows: CheckRow[], kind: 'job' | 'exp'): CheckRow[] => {
    return rows.map(row => {
      const amt = amountOfRow(row);
      let resolvedAccountId = row.accountId;
      if (amt > 0 && !resolvedAccountId) {
        resolvedAccountId = kind === 'job' ? findCostCodeIdFromText(row.account) : findAccountIdFromText(row.account);
      }
      return {
        ...row,
        accountId: resolvedAccountId,
        projectId: row.projectId || (projectId || ""),
      };
    });
  };

  const handleSaveAndClose = async () => {
    if (!validateCheckAmountMatchesLineItems()) {
      toast({
        title: "Validation Error",
        description: "Check amount must equal the total of all line items",
        variant: "destructive",
      });
      return;
    }

    if (!payTo) {
      toast({
        title: "Validation Error",
        description: "Please enter who the check is payable to",
        variant: "destructive",
      });
      return;
    }

    if (!bankAccountId) {
      toast({
        title: "Validation Error",
        description: "Please select a bank account",
        variant: "destructive",
      });
      return;
    }

    const resolvedJobCost = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExpense = resolveRowsForSave(expenseRows, 'exp');

    const invalidJobCost = resolvedJobCost.filter(row => !validateRowSelection(row));
    const invalidExpense = resolvedExpense.filter(row => !validateRowSelection(row));

    const errors: Record<string, boolean> = {};
    invalidJobCost.forEach(row => errors[row.id] = true);
    invalidExpense.forEach(row => errors[row.id] = true);
    setRowErrors(errors);

    if (invalidJobCost.length > 0 || invalidExpense.length > 0) {
      toast({
        title: "Validation Error",
        description: "For every line with an amount, select a cost code (Job Cost) or an expense account (Expense).",
        variant: "destructive",
      });
      return;
    }

    const allRows = [...resolvedJobCost, ...resolvedExpense].filter(row => row.accountId && amountOfRow(row) > 0);
    
    if (allRows.length === 0) {
      toast({
        title: "Validation Error",
        description: "Please add at least one line item with a cost code/account and amount.",
        variant: "destructive",
      });
      return;
    }

    const checkLines: CheckLineData[] = [
      ...resolvedJobCost
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: row.lotId || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: undefined
        }))
    ];

    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const resolvedBankAccountId = resolveBankAccountIdForSave();

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payToName || payTo,
      bank_account_id: resolvedBankAccountId,
      project_id: projectId || undefined,
      amount: checkAmount,
      company_name: companyName,
      company_address: companyAddress,
      company_city_state: companyCityState,
      bank_name: bankName
    };

    try {
      console.log('handleSaveAndClose - currentCheckId:', currentCheckId, 'isViewingMode:', isViewingMode);
      
      if (currentCheckId) {
        await updateCheck.mutateAsync({ 
          checkId: currentCheckId, 
          updates: {
            bank_account_id: checkData.bank_account_id,
            check_date: checkData.check_date,
            check_number: checkData.check_number,
            pay_to: checkData.pay_to,
            amount: checkData.amount
          },
          checkLines
        });
        toast({ title: "Success", description: "Check updated successfully" });
      } else if (isViewingMode) {
        // Safety check - if we're in viewing mode but currentCheckId is null, don't create duplicate
        console.error('SAFETY CHECK TRIGGERED: isViewingMode=true but currentCheckId is null!');
        toast({
          title: "Error",
          description: "Cannot save: Check ID not found. Please reload the check and try again.",
          variant: "destructive"
        });
        return;
      } else {
        await createCheck.mutateAsync({ checkData, checkLines });
        toast({ title: "Success", description: "Check created successfully" });
      }
      createNewCheck();
    } catch (error) {
      console.error('Error creating check:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save check",
        variant: "destructive",
      });
    }
  };

  const handleSaveAndNew = async () => {
    if (!validateCheckAmountMatchesLineItems()) {
      toast({
        title: "Validation Error",
        description: "Check amount must equal the total of all line items",
        variant: "destructive",
      });
      return;
    }

    if (!payTo) {
      toast({
        title: "Validation Error",
        description: "Please enter who the check is payable to",
        variant: "destructive",
      });
      return;
    }

    if (!bankAccountId) {
      toast({
        title: "Validation Error",
        description: "Please select a bank account",
        variant: "destructive",
      });
      return;
    }

    const resolvedJobCost = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExpense = resolveRowsForSave(expenseRows, 'exp');

    const invalidJobCost = resolvedJobCost.filter(row => !validateRowSelection(row));
    const invalidExpense = resolvedExpense.filter(row => !validateRowSelection(row));

    const errors: Record<string, boolean> = {};
    invalidJobCost.forEach(row => errors[row.id] = true);
    invalidExpense.forEach(row => errors[row.id] = true);
    setRowErrors(errors);

    if (invalidJobCost.length > 0 || invalidExpense.length > 0) {
      toast({
        title: "Validation Error",
        description: "For every line with an amount, select a cost code (Job Cost) or an expense account (Expense).",
        variant: "destructive",
      });
      return;
    }

    const allRows = [...resolvedJobCost, ...resolvedExpense].filter(row => row.accountId && amountOfRow(row) > 0);
    
    if (allRows.length === 0) {
      toast({
        title: "Validation Error",
        description: "Please add at least one line item with a cost code/account and amount.",
        variant: "destructive",
      });
      return;
    }

    const checkLines: CheckLineData[] = [
      ...resolvedJobCost
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: row.lotId || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: undefined
        }))
    ];

    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const resolvedBankAccountId = resolveBankAccountIdForSave();

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payToName || payTo,
      bank_account_id: resolvedBankAccountId,
      project_id: projectId || undefined,
      amount: checkAmount,
      company_name: companyName,
      company_address: companyAddress,
      company_city_state: companyCityState,
      bank_name: bankName
    };

    try {
      console.log('handleSaveAndNew - currentCheckId:', currentCheckId, 'isViewingMode:', isViewingMode);
      
      if (currentCheckId) {
        await updateCheck.mutateAsync({ 
          checkId: currentCheckId, 
          updates: {
            bank_account_id: checkData.bank_account_id,
            check_date: checkData.check_date,
            check_number: checkData.check_number,
            pay_to: checkData.pay_to,
            amount: checkData.amount
          },
          checkLines
        });
        toast({
          title: "Success",
          description: "Check updated successfully",
        });
        setCurrentCheckId(null);
        createNewCheck();
        return;
      } else if (isViewingMode) {
        // Safety check - if we're in viewing mode but currentCheckId is null, don't create duplicate
        console.error('SAFETY CHECK TRIGGERED: isViewingMode=true but currentCheckId is null!');
        toast({
          title: "Error",
          description: "Cannot save: Check ID not found. Please reload the check and try again.",
          variant: "destructive"
        });
        return;
      }
      
      const newCheck = await createCheck.mutateAsync({ checkData, checkLines });
      
      // Upload temporary attachments after check is created
      if (newCheck?.id && attachments.length > 0) {
        const tempAttachments = attachments.filter(att => !att.id && att.file);
        
        for (const tempAtt of tempAttachments) {
          if (tempAtt.file) {
            const timestamp = Date.now();
            const sanitizedName = tempAtt.file_name
              .replace(/\s+/g, '_')
              .replace(/[^\w.-]/g, '_')
              .replace(/_+/g, '_');
            const fileName = `${timestamp}_${sanitizedName}`;
            const filePath = `check-attachments/${newCheck.id}/${fileName}`;
            
            await supabase.storage.from('project-files').upload(filePath, tempAtt.file);
            
            await supabase.from('check_attachments').insert({
              check_id: newCheck.id,
              file_name: tempAtt.file_name,
              file_path: filePath,
              file_size: tempAtt.file_size,
              content_type: tempAtt.content_type,
              uploaded_by: (await supabase.auth.getUser()).data.user?.id
            });
          }
        }
      }
      
      toast({
        title: "Success",
        description: "Check saved successfully",
      });
      createNewCheck();
    } catch (error) {
      console.error('Error creating check:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save check",
        variant: "destructive",
      });
    }
  };

  const handleSaveEntry = async () => {
    if (!validateCheckAmountMatchesLineItems()) {
      toast({
        title: "Validation Error",
        description: "Check amount must equal the total of all line items",
        variant: "destructive",
      });
      return;
    }

    if (!payTo) {
      toast({
        title: "Validation Error",
        description: "Please enter who the check is payable to",
        variant: "destructive",
      });
      return;
    }

    if (!bankAccountId) {
      toast({
        title: "Validation Error",
        description: "Please select a bank account",
        variant: "destructive",
      });
      return;
    }

    const resolvedJobCost = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExpense = resolveRowsForSave(expenseRows, 'exp');

    const invalidJobCost = resolvedJobCost.filter(row => !validateRowSelection(row));
    const invalidExpense = resolvedExpense.filter(row => !validateRowSelection(row));

    const errors: Record<string, boolean> = {};
    invalidJobCost.forEach(row => errors[row.id] = true);
    invalidExpense.forEach(row => errors[row.id] = true);
    setRowErrors(errors);

    if (invalidJobCost.length > 0 || invalidExpense.length > 0) {
      toast({
        title: "Validation Error",
        description: "For every line with an amount, select a cost code (Job Cost) or an expense account (Expense).",
        variant: "destructive",
      });
      return;
    }

    const allRows = [...resolvedJobCost, ...resolvedExpense].filter(row => row.accountId && amountOfRow(row) > 0);
    
    if (allRows.length === 0) {
      toast({
        title: "Validation Error",
        description: "Please add at least one line item with a cost code/account and amount.",
        variant: "destructive",
      });
      return;
    }

    const checkLines: CheckLineData[] = [
      ...resolvedJobCost
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: row.lotId || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined,
          lot_id: undefined
        }))
    ];

    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const resolvedBankAccountId = resolveBankAccountIdForSave();

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payToName || payTo,
      bank_account_id: resolvedBankAccountId,
      project_id: projectId || undefined,
      amount: checkAmount,
      company_name: companyName,
      company_address: companyAddress,
      company_city_state: companyCityState,
      bank_name: bankName
    };

    try {
      if (currentCheckId) {
        await updateCheck.mutateAsync({ 
          checkId: currentCheckId, 
          updates: {
            bank_account_id: checkData.bank_account_id,
            check_date: checkData.check_date,
            check_number: checkData.check_number,
            pay_to: checkData.pay_to,
            amount: checkData.amount
          },
          checkLines
        });
        toast({ title: "Success", description: "Check updated successfully" });
      } else {
        const newCheck = await createCheck.mutateAsync({ checkData, checkLines });
        if (newCheck?.id) {
          setCurrentCheckId(newCheck.id);
          setIsViewingMode(true);
        }
        toast({ title: "Success", description: "Check saved successfully" });
      }
      // Stay on the same screen - don't navigate or clear
    } catch (error) {
      console.error('Error saving check:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save check",
        variant: "destructive",
      });
    }
  };

  const handleClear = () => {
    shownCheckRef.current += 1;
    setCheckDate(new Date());
    setPayTo("");
    setPayToName("");
    setCheckNumber(getNextCheckNumber());
    setBankAccount("");
    setBankAccountId("");
    setCompanyName("Your Company Name");
    setCompanyAddress("123 Business Street");
    setCompanyCityState("City, State 12345");
    setManualAmount("");
    setUseManualAmount(false);
    setRoutingNumber("123456789");
    setAccountNumber("1234567890");
    setBankName("Your Bank Name");
    setAttachments([]);
    setJobCostRows([{ id: "1", account: "", accountId: "", project: "", projectId: "", quantity: "1", amount: "", memo: "" }]);
    setExpenseRows([{ id: "1", account: "", accountId: "", project: "", projectId: "", quantity: "1", amount: "", memo: "" }]);
  };

  const recurringHydratedRef = useRef(false);
  useEffect(() => {
    if (!recurringEdit || recurringHydratedRef.current) return;
    if (!allAccounts.length || !costCodes.length) return;
    recurringHydratedRef.current = true;
    const t = recurringEdit.template;
    const td = t.template_data || {};
    loadCheckData({
      check_date: format(new Date(), 'yyyy-MM-dd'),
      pay_to: td.pay_to_name || td.pay_to || "",
      check_number: td.check_number || "",
      bank_account_id: td.bank_account_id,
      company_name: td.company_name,
      company_address: td.company_address,
      company_city_state: td.company_city_state,
      bank_name: td.bank_name,
      check_lines: [...(t.recurring_transaction_lines || [])].sort((a, b) => a.line_number - b.line_number),
    });
    setPayTo(td.pay_to || "");
    setPayToName(td.pay_to_name || td.pay_to || "");
    if (!td.bank_account_id && td.bank_account) setBankAccount(td.bank_account);
    setCurrentCheckId(null);
    setIsViewingMode(false);
    setAttachments([]);
  }, [recurringEdit, allAccounts, costCodes]);

  const saveRecurring = async () => {
    if (!recurringEdit) return;
    if (!bankAccountId) { toast({ title: "Bank account is required", variant: "destructive" }); return; }
    const mapRows = (rows: CheckRow[], type: "job_cost" | "expense") => rows.filter(r => parseFloat(r.amount) > 0).map((r, i) => ({
      line_type: type,
      ...(type === "job_cost" ? { cost_code_id: r.accountId } : { account_id: r.accountId }),
      project_id: r.projectId,
      lot_id: type === "job_cost" ? r.lotId : undefined,
      quantity: parseFloat(r.quantity || "1") || 1,
      amount: parseFloat(r.amount) || 0,
      memo: r.memo,
      line_number: i + 1,
    }));
    const lines = [...mapRows(jobCostRows, "job_cost"), ...mapRows(expenseRows, "expense")] as any[];
    if (lines.length === 0) { toast({ title: "Add at least one line with an amount", variant: "destructive" }); return; }
    const templateData = {
      pay_to: payTo, pay_to_name: payToName, bank_account_id: bankAccountId, bank_account: bankAccount,
      check_number: checkNumber, amount: parseFloat(calculateTotal()) || 0,
      company_name: companyName, company_address: companyAddress, company_city_state: companyCityState, bank_name: bankName,
    };
    await updateRecurring.mutateAsync({ id: recurringEdit.template.id, template_data: { ...(recurringEdit.template.template_data || {}), ...templateData }, lines });
    recurringEdit.onSaved();
  };

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <Card className="p-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b pb-4 mb-6">
              <div className="flex items-center gap-4">
                <h1 className="text-3xl font-bold">WRITE CHECKS</h1>
                {isTransactionLocked && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-md">
                    <Lock className="h-4 w-4 text-red-600" />
                    <span className="text-sm font-medium text-amber-700">
                      {isReconciled ? 'Reconciled' : 'Period Closed'}
                    </span>
                  </div>
                )}
              </div>
              
              <div className={recurringEdit ? "hidden" : "flex items-center gap-4"}>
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
                    onClick={createNewCheck}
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
                        onClick={navigateToPrevious}
                        size="sm"
                        variant="outline"
                        disabled={(currentEntryIndex >= filteredChecks.length - 1 && currentEntryIndex !== -1) || filteredChecks.length === 0}
                        className="h-10 w-10 p-0"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Older check</p>
                    </TooltipContent>
                  </Tooltip>
                  
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        onClick={navigateToNext}
                        size="sm"
                        variant="outline"
                        disabled={currentEntryIndex <= 0 || filteredChecks.length === 0}
                        className="h-10 w-10 p-0"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Newer check</p>
                    </TooltipContent>
                  </Tooltip>
                  
                  {currentCheckId && isViewingMode && !isDateLocked(format(checkDate, 'yyyy-MM-dd')) ? (
                    <DeleteButton
                      onDelete={handleDelete}
                      title="Delete Check"
                      description={`Are you sure you want to delete this check${payTo ? ` to ${payTo}` : ''}? This action cannot be undone.`}
                      size="sm"
                      variant="destructive"
                      isLoading={deleteCheck.isPending}
                      className="h-10 w-10"
                    />
                  ) : currentCheckId && isViewingMode && isDateLocked(format(checkDate, 'yyyy-MM-dd')) ? (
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
                      className="h-10 w-10 opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                
                <div className="flex items-center gap-2">
                  <Label htmlFor="checkDate" className="text-sm whitespace-nowrap">Date:</Label>
                  <DateInputPicker 
                    date={checkDate} 
                    onDateChange={setCheckDate}
                  />
                </div>
              </div>
            </div>


            {/* Main Form Fields - Matching Make Deposits Layout */}
            <div className="grid grid-cols-12 gap-2 p-3 !w-full">
              <div className={`col-span-3 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label htmlFor="bankAccount">Bank Account</Label>
                <AccountSearchInput
                  value={bankAccount}
                  onChange={(value) => {
                    if (!isTransactionLocked) {
                      setBankAccount(value);
                      const account = allAccounts.find(a => labelForAccount(a) === value || `${a.code} - ${a.name}` === value);
                      if (account) setBankAccountId(account.id);
                    }
                  }}
                  onAccountSelect={(account) => {
                    if (!isTransactionLocked) {
                      setBankAccount(labelForAccount(account));
                      setBankAccountId(account.id);
                    }
                  }}
                  placeholder="Select bank account..."
                  accountType="asset"
                  bankAccountsOnly={true}
                  projectId={projectId}
                  className="h-10"
                />
              </div>

              <div className={`col-span-5 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label htmlFor="payTo">Pay To</Label>
                <VendorSearchInput
                  value={payTo}
                  onChange={(v) => !isTransactionLocked && setPayTo(v)}
                  onCompanySelect={(company) => !isTransactionLocked && setPayToName(company.company_name)}
                  placeholder="Search or add vendor"
                  className="h-10"
                />
              </div>

              <div className="col-span-2">
                <Label htmlFor="checkNumber">Check #</Label>
                <Input
                  id="checkNumber"
                  value={checkNumber}
                  onChange={(e) => !isTransactionLocked && setCheckNumber(e.target.value)}
                  placeholder="Optional"
                  maxLength={10}
                  className="h-10"
                  readOnly={isTransactionLocked}
                />
              </div>

              <div className={`col-span-2 min-w-0 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
                <Label>Attachments</Label>
                <CheckAttachmentUpload
                  attachments={attachments}
                  onAttachmentsChange={setAttachments}
                  checkId={currentCheckId || undefined}
                  disabled={isTransactionLocked}
                />
              </div>
            </div>

            {/* Tabs Section - Matching Make Deposits */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <div className="grid grid-cols-12 gap-2 p-3">
                <div className="col-span-3">
                  <TabsList className="grid grid-cols-2 w-auto">
                    <TabsTrigger value="other">Chart of Accounts</TabsTrigger>
                    <TabsTrigger value="job-cost">Job Cost</TabsTrigger>
                  </TabsList>
                </div>
              </div>
              
              {/* Chart of Accounts Tab */}
              <TabsContent value="other" className="space-y-4">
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

                  {expenseRows.map((row) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                      <div className="col-span-3">
                        <AccountSearchInput
                          value={row.account}
                          onChange={(value) => updateExpenseRow(row.id, "account", value)}
                          onAccountSelect={(account) => {
                            updateExpenseRowFields(row.id, {
                              accountId: account.id,
                              account: labelForAccount(account),
                            });
                          }}
                          placeholder="Select account..."
                          projectId={projectId}
                          className={cn("h-10", rowErrors[row.id] && "border-red-500 border-2")}
                        />
                      </div>
                      <div className={showAccountAddressColumn ? "col-span-4" : "col-span-5"}>
                        <Input
                          value={row.memo}
                          onChange={(e) => updateExpenseRow(row.id, "memo", e.target.value)}
                          placeholder="Description..."
                          className="h-10"
                        />
                      </div>
                      <div className="col-span-1">
                        <Input
                          type="number"
                          step="0.01"
                          value={row.quantity ?? ""}
                          onChange={(e) => updateExpenseRow(row.id, "quantity", e.target.value)}
                          placeholder="1"
                          className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      <div className="col-span-1">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                          <CostInput
                            value={row.amount}
                            onChange={(value) => updateExpenseRow(row.id, "amount", value)}
                            className="h-10 pl-6"
                          />
                        </div>
                      </div>
                      <div className="col-span-1">
                        <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                          ${fmtMoney((parseFloat(row.quantity || "0") || 0) * (parseFloat(row.amount || "0") || 0))}
                        </div>
                      </div>
                      {showAccountAddressColumn && (
                        <div className="col-span-1">
                          <Select
                            value={row.lotId || ""}
                            onValueChange={(value) => updateExpenseRow(row.id, "lotId", value)}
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
                          <Trash2 className="h-4 w-4" />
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
                  ))}
                </div>
              </TabsContent>
              
              {/* Job Cost Tab */}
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

                  {jobCostRows.map((row) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                      <div className="col-span-3">
                        <CostCodeSearchInput
                          value={row.account}
                          onChange={(value) => updateJobCostRow(row.id, "account", value)}
                          onCostCodeSelect={(costCode) => {
                            updateJobCostRowFields(row.id, {
                              accountId: costCode.id,
                              account: `${costCode.code} - ${costCode.name}`,
                            });
                          }}
                          placeholder="Select cost code..."
                          className={cn("h-10", rowErrors[row.id] && "border-red-500 border-2")}
                        />
                      </div>
                      <div className={showAddressColumn ? "col-span-4" : "col-span-5"}>
                        <Input
                          value={row.memo}
                          onChange={(e) => updateJobCostRow(row.id, "memo", e.target.value)}
                          placeholder="Description..."
                          className="h-10"
                        />
                      </div>
                      <div className="col-span-1">
                        <Input
                          type="number"
                          step="0.01"
                          value={row.quantity ?? ""}
                          onChange={(e) => updateJobCostRow(row.id, "quantity", e.target.value)}
                          placeholder="1"
                          className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      <div className="col-span-1">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                          <CostInput
                            value={row.amount}
                            onChange={(value) => updateJobCostRow(row.id, "amount", value)}
                            className="h-10 pl-6"
                          />
                        </div>
                      </div>
                      <div className="col-span-1">
                        <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                          ${fmtMoney((parseFloat(row.quantity || "0") || 0) * (parseFloat(row.amount || "0") || 0))}
                        </div>
                      </div>
                      {showAddressColumn && (
                        <div className="col-span-1">
                          <Select
                            value={row.lotId || ""}
                            onValueChange={(value) => updateJobCostRow(row.id, "lotId", value)}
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
                          <Trash2 className="h-4 w-4" />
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
                  ))}
                </div>
              </TabsContent>
            </Tabs>
            
            <div className="p-3 bg-muted border rounded-lg">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <span className="text-base font-semibold">
                    Total: ${getDisplayAmount()}
                  </span>
                  {/* Print buttons */}
                  <div className="flex gap-1 border-l pl-3">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10"
                          onClick={() => setPrintPreviewOpen(true)}
                          disabled={!checkNumber || !payTo || parseFloat(calculateTotal()) <= 0}
                        >
                          <Printer className="h-4 w-4 mr-2" />
                          Print
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Print this check</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-10 w-10 p-0"
                          onClick={() => setPrintSettingsOpen(true)}
                        >
                          <Settings className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Print settings</TooltipContent>
                    </Tooltip>
                  </div>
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
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setMemorizeDialogOpen(true)} size="sm" className="h-10">
                      Memorize
                    </Button>
                    <Button variant="outline" onClick={handleClear} size="sm" className="h-10">
                      Clear
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={handleSaveAndNew}
                      disabled={createCheck.isPending}
                    >
                      {createCheck.isPending ? "Saving..." : "Save & New"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={handleSaveAndClose}
                      disabled={createCheck.isPending || updateCheck.isPending}
                    >
                      {createCheck.isPending || updateCheck.isPending ? "Saving..." : "Save & Close"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={handleSaveEntry}
                      disabled={createCheck.isPending || updateCheck.isPending}
                    >
                      {createCheck.isPending || updateCheck.isPending ? "Saving..." : "Save Entry"}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>
      
      <CheckSearchDialog
        open={searchDialogOpen}
        onOpenChange={setSearchDialogOpen}
        checks={filteredChecks}
        isLoading={checksLoading}
        isDateLocked={isDateLocked}
        onCheckSelect={handleCheckSelect}
        onDeleteCheck={async (checkId) => {
          await deleteCheck.mutateAsync(checkId);
        }}
      />

      {/* Check Print Preview Dialog */}
      <CheckPrintPreview
        open={printPreviewOpen}
        onOpenChange={setPrintPreviewOpen}
        checks={[{
          check_number: checkNumber || '0000',
          check_date: checkDate,
          pay_to: payTo || 'Payee Name',
          payee_address: companyAddress,
          amount: parseFloat(calculateTotal()) || 0,
          memo: '',
        }]}
        settings={printSettings}
        companyInfo={{
          name: companyName,
          address: companyAddress,
          city_state: companyCityState,
        }}
        bankInfo={{
          name: bankName,
        }}
        onOpenSettings={() => {
          setPrintPreviewOpen(false);
          setPrintSettingsOpen(true);
        }}
      />

      {/* Check Print Settings Dialog */}
      <CheckPrintSettingsDialog
        open={printSettingsOpen}
        onOpenChange={setPrintSettingsOpen}
        projectId={projectId}
      />

      {/* Memorize Dialog */}
      <MemorizeTransactionDialog
          projectId={projectId}
        open={memorizeDialogOpen}
        onOpenChange={setMemorizeDialogOpen}
        transactionType="check"
        templateData={{
          pay_to: payTo,
          pay_to_name: payToName,
          bank_account_id: bankAccountId,
          bank_account: bankAccount,
          check_number: checkNumber,
          amount: parseFloat(calculateTotal()) || 0,
          project_id: projectId,
          company_name: companyName,
          company_address: companyAddress,
          company_city_state: companyCityState,
          bank_name: bankName,
          memo: "",
        }}
        lines={[
          ...jobCostRows.filter(r => parseFloat(r.amount) > 0).map((r, i) => ({
            line_type: "job_cost" as const,
            cost_code_id: r.accountId,
            project_id: r.projectId,
            lot_id: r.lotId,
            quantity: parseFloat(r.quantity || "1") || 1,
            amount: parseFloat(r.amount) || 0,
            memo: r.memo,
            line_number: i + 1,
          })),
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
        ]}
        defaultName={payToName || payTo}
      />
    </TooltipProvider>
  );
}
