import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useUnsavedChangesContext } from "@/contexts/UnsavedChangesContext";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CostInput, fmtMoney } from "./MoneyCostInput";
import { Label } from "@/components/ui/label";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toDateLocal } from "@/utils/dateOnly";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AccountSearchInputInline } from "@/components/AccountSearchInputInline";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { DeleteButton } from "@/components/ui/delete-button";
import { format } from "date-fns";
import { CalendarIcon, Plus, Trash2, ChevronLeft, ChevronRight, Search, Lock, Divide } from "lucide-react";

import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { cn } from "@/lib/utils";
import { useProject } from "@/hooks/useProject";
import { useAccounts } from "@/hooks/useAccounts";
import { useProjectDefaultDepositAccountId } from "@/hooks/useProjectDefaultDepositAccountId";
import { useProjectExcludedAccountIds } from "@/hooks/useProjectExcludedAccountIds";
import { useProjectAccountNames, resolveAccountName } from "@/hooks/useProjectAccountNames";
import { useDeposits, DepositData, DepositLineData } from "@/hooks/useDeposits";
import { useProjectCheckSettings } from "@/hooks/useProjectCheckSettings";
import { toast } from "@/hooks/use-toast";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { useCostCodeSearch } from "@/hooks/useCostCodeSearch";
import { supabase } from "@/integrations/supabase/client";
import { useDepositAttachments } from "@/hooks/useDepositAttachments";
import { DepositAttachmentUpload, DepositAttachment } from "@/components/deposits/DepositAttachmentUpload";
import { DepositSearchDialog } from "@/components/deposits/DepositSearchDialog";
import { useLots } from "@/hooks/useLots";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DepositRow {
  id: string;
  account: string;
  accountId?: string;
  costCodeId?: string;
  project: string;
  projectId?: string;
  quantity?: string;
  amount: string;
  memo: string;
  lotId?: string;
}

interface MakeDepositsContentProps {
  projectId?: string;
  activeTab?: string;
}

export function MakeDepositsContent({ projectId, activeTab: parentActiveTab }: MakeDepositsContentProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDateLocked, latestClosedDate } = useClosedPeriodCheck(projectId);
  const [depositDate, setDepositDate] = useState<Date>(new Date());
  const [depositSourceId, setDepositSourceId] = useState<string>("");
  const [depositSourceName, setDepositSourceName] = useState<string>("");
  const [bankAccount, setBankAccount] = useState<string>("");
  const [bankAccountId, setBankAccountId] = useState<string>("");
  const [checkNumber, setCheckNumber] = useState<string>("");
  const [activeTab, setActiveTab] = useState<string>("other");
  
  const [currentEntryIndex, setCurrentEntryIndex] = useState<number>(-1);
  const [isViewingMode, setIsViewingMode] = useState(false);
  const [currentDepositId, setCurrentDepositId] = useState<string | null>(null);
  const hasInitiallyLoaded = useRef(false);
  // Identifies the deposit on screen, so a slow bank lookup can't label a different one.
  const shownDepositIdRef = useRef<string | null>(null);
  
  // Attachments state
  const [attachments, setAttachments] = useState<DepositAttachment[]>([]);
  
  // Search dialog state
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  
  const [companyName, setCompanyName] = useState<string>("Your Company Name");
  const [companyAddress, setCompanyAddress] = useState<string>("123 Business Street");
  const [companyCityState, setCompanyCityState] = useState<string>("City, State 12345");
  
  const [routingNumber, setRoutingNumber] = useState<string>("123456789");
  const [accountNumber, setAccountNumber] = useState<string>("1234567890");
  const [bankName, setBankName] = useState<string>("Your Bank Name");
  
  const [revenueRows, setRevenueRows] = useState<DepositRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);
  
  const [otherRows, setOtherRows] = useState<DepositRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);

  const { data: project } = useProject(projectId || "");
  const { accounts: globalAccounts } = useAccounts();
  // useAccounts() only returns company-wide accounts; job-only banks come from here.
  const { data: projectScopedAccounts } = useQuery({
    queryKey: ['project-scoped-accounts', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('id, code, name, type, parent_id, subtype, project_id, is_active')
        .eq('is_active', true)
        .eq('project_id', projectId!)
        .order('code');
      if (error) throw error;
      return data ?? [];
    },
  });
  const accounts = useMemo(
    () => ([...(globalAccounts as any[]), ...((projectScopedAccounts as any[]) ?? [])]),
    [globalAccounts, projectScopedAccounts]
  );
  const { data: excludedAccountIds } = useProjectExcludedAccountIds(projectId);
  const defaultBankAccountId = useProjectDefaultDepositAccountId(projectId);
  const { data: accountNameOverrides } = useProjectAccountNames(projectId);
  const labelForAccount = (acct: { id: string; code: string; name: string }) =>
    `${acct.code} - ${resolveAccountName(acct, accountNameOverrides ?? null)}`;

  // Auto-fill the default bank account when starting a new deposit
  useEffect(() => {
    if (!isViewingMode && !bankAccountId && defaultBankAccountId) {
      const acct = accounts.find((a: any) => a.id === defaultBankAccountId);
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
  }, [isViewingMode, bankAccountId, defaultBankAccountId, accounts, accountNameOverrides]);

  useEffect(() => {
    if (!accountNameOverrides) return;
    if (bankAccountId) {
      const acct = accounts.find((a: any) => a.id === bankAccountId);
      if (acct) {
        const next = labelForAccount(acct);
        setBankAccount(prev => (prev && prev !== next ? next : prev));
      }
    }
    setOtherRows(rows => {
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
  }, [accountNameOverrides, accounts, bankAccountId]);
  const { createDeposit, deleteDeposit, updateDepositFull } = useDeposits();
  
  // Submit lock to prevent duplicate saves
  const [isSaving, setIsSaving] = useState(false);
  const { settings } = useProjectCheckSettings(projectId);
  const { costCodes } = useCostCodeSearch();
  const { lots } = useLots(projectId);
  const showAddressColumn = lots.length > 1;
  // Addresses belong only to job-cost lines; account lines never carry or split by an address.
  const showAccountAddressColumn = false;

  // Track initial state for unsaved changes detection
  const initialFormStateRef = useRef<string>("");
  
  const getFormStateSnapshot = useCallback(() => {
    return JSON.stringify({
      depositDate: depositDate.toISOString(),
      depositSourceId,
      bankAccountId,
      checkNumber,
      revenueRows: revenueRows.map(r => ({ accountId: r.accountId, amount: r.amount, memo: r.memo })),
      otherRows: otherRows.map(r => ({ accountId: r.accountId, amount: r.amount, memo: r.memo })),
    });
  }, [depositDate, depositSourceId, bankAccountId, checkNumber, revenueRows, otherRows]);

  const latestSnapshotRef = useRef(getFormStateSnapshot);
  latestSnapshotRef.current = getFormStateSnapshot;

  const hasFormChanges = useCallback(() => {
    if (!initialFormStateRef.current) return false;
    const currentState = getFormStateSnapshot();
    return currentState !== initialFormStateRef.current;
  }, [getFormStateSnapshot]);

  // Update initial state when loading a deposit or creating new
  useEffect(() => {
    const timer = setTimeout(() => {
      initialFormStateRef.current = latestSnapshotRef.current();
    }, 100);
    return () => clearTimeout(timer);
  }, [currentDepositId, isViewingMode]);

  const { data: deposits = [], isLoading: depositsLoading } = useQuery({
    queryKey: ['deposits'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('deposits')
        .select(`
          *,
          companies:company_id (id, company_name),
          deposit_lines (
            id,
            amount,
            memo,
            lot_id,
            account_id,
            line_type,
            project_lots:lot_id (id, lot_name, lot_number),
            accounts:account_id (id, code, name)
          )
        `)
        .eq('is_reversal', false)
        .is('reversed_at', null)
        .order('deposit_date', { ascending: false });
      
      if (error) throw error;
      return data || [];
    }
  });

  const filteredDeposits = useMemo(() => {
    if (!projectId) return deposits;
    return deposits.filter(d => d.project_id === projectId);
  }, [deposits, projectId]);

  const sortedDeposits = useMemo(() => {
    return [...filteredDeposits].sort((a, b) => 
      b.deposit_date.localeCompare(a.deposit_date)
    );
  }, [filteredDeposits]);

  const totalCount = sortedDeposits.length;
  const currentPosition = currentEntryIndex >= 0 ? currentEntryIndex + 1 : 0;

  // Determine if transaction is locked (reconciled OR closed period)
  const currentDeposit = currentEntryIndex >= 0 ? sortedDeposits[currentEntryIndex] : null;
  const isReconciled = currentDeposit?.reconciled || 
                       !!currentDeposit?.reconciliation_id || 
                       !!currentDeposit?.reconciliation_date;
  const isPeriodLocked = isViewingMode && isDateLocked(format(depositDate, 'yyyy-MM-dd'));
  const isTransactionLocked = isViewingMode && (isReconciled || isPeriodLocked);

  // Register with unsaved changes context
  const { registerForm, unregisterForm } = useUnsavedChangesContext();

  useEffect(() => {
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
  }, [registerForm, unregisterForm, hasFormChanges, getFormStateSnapshot]);

  useEffect(() => {
    if (settings) {
      if (settings.company_name) setCompanyName(settings.company_name);
      if (settings.company_address) setCompanyAddress(settings.company_address);
      if (settings.company_city_state) setCompanyCityState(settings.company_city_state);
    }
  }, [settings]);

  useEffect(() => {
    // Start with a fresh blank form by default; do not auto-load the most recent deposit.
    hasInitiallyLoaded.current = true;
  }, []);

  // Auto-load deposit from URL param (e.g., from Job Cost report)
  useEffect(() => {
    const depositId = searchParams.get('depositId');
    if (depositId && sortedDeposits.length > 0 && accounts.length > 0) {
      const deposit = sortedDeposits.find(d => d.id === depositId);
      if (deposit) {
        const index = sortedDeposits.indexOf(deposit);
        setCurrentEntryIndex(index);
        void loadDepositData(deposit);
        // Clear the param so it doesn't re-trigger
        searchParams.delete('depositId');
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [sortedDeposits, accounts, searchParams]);

  // Reset to new deposit when tab becomes active
  useEffect(() => {
    if (parentActiveTab === 'make-deposits') {
      hasInitiallyLoaded.current = true;
      createNewDeposit();
    }
  }, [parentActiveTab]);

  const loadDepositData = async (deposit: any) => {
    shownDepositIdRef.current = deposit.id;
    setCurrentDepositId(deposit.id);
    setIsViewingMode(true);
    setDepositDate(toDateLocal(deposit.deposit_date));
    setCheckNumber(deposit.check_number || "");
    
    // Always replace the previous deposit's bank, even when this one isn't in the loaded list
    const bankAcct = accounts.find(a => a.id === deposit.bank_account_id);
    setBankAccountId(deposit.bank_account_id || "");
    setBankAccount(bankAcct ? labelForAccount(bankAcct) : "");
    if (!bankAcct && deposit.bank_account_id) {
      const { data: savedBank } = await supabase
        .from('accounts')
        .select('id, code, name')
        .eq('id', deposit.bank_account_id)
        .maybeSingle();
      if (shownDepositIdRef.current !== deposit.id) return;
      if (savedBank) setBankAccount(labelForAccount(savedBank));
    }

    // Fetch company name if exists (using company_id now)
    if (deposit.company_id) {
      const { data: company } = await supabase
        .from('companies')
        .select('company_name')
        .eq('id', deposit.company_id)
        .single();
      
      if (company) {
        setDepositSourceName(company.company_name);
        setDepositSourceId(deposit.company_id);
      }
    } else {
      setDepositSourceName(deposit.memo || "");
      setDepositSourceId("");
    }
    
    // Fetch deposit lines
    const { data: depositLines, error } = await supabase
      .from('deposit_lines')
      .select('*')
      .eq('deposit_id', deposit.id)
      .order('line_number');
    
    if (error) {
      console.error('Error fetching deposit lines:', error);
      setRevenueRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
      setOtherRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
      return;
    }
    
    // Fetch attachments
    const { data: attachmentsData } = await supabase
      .from('deposit_attachments')
      .select('*')
      .eq('deposit_id', deposit.id);
    
    if (attachmentsData) {
      setAttachments(attachmentsData.map(att => ({
        id: att.id,
        file_name: att.file_name,
        file_path: att.file_path,
        file_size: att.file_size,
        content_type: att.content_type || ''
      })));
    }
    
    if (!depositLines || depositLines.length === 0) {
      setRevenueRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
      setOtherRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
      return;
    }
    
    // Fetch all projects if needed
    const projectIds = [...new Set(depositLines.map(l => l.project_id).filter(Boolean))];
    let projectsMap: Record<string, any> = {};
    if (projectIds.length > 0) {
      const { data: projects } = await supabase
        .from('projects')
        .select('*')
        .in('id', projectIds);
      if (projects) {
        projectsMap = Object.fromEntries(projects.map(p => [p.id, p]));
      }
    }
    
    // Map deposit lines to form rows
    const newRevenueRows: DepositRow[] = [];
    const newOtherRows: DepositRow[] = [];
    
    for (const line of depositLines) {
      const row: DepositRow = {
        id: line.id,
        account: "",
        accountId: line.account_id || "",
        costCodeId: line.cost_code_id || "",
        project: "",
        projectId: line.project_id || projectId || "",
        quantity: "1", // Deposits always use quantity of 1
        amount: String(line.amount || 0),
        memo: line.memo || "",
        lotId: line.lot_id || ""
      };
      
      // Set account display text
      if (line.line_type === 'customer_payment') {
        // This is a Job Cost line - find the cost code using cost_code_id
        const costCode = costCodes.find(cc => cc.id === line.cost_code_id);
        if (costCode) {
          row.account = `${costCode.code} - ${costCode.name}`;
        }
        newRevenueRows.push(row);
      } else {
        // This is a Chart of Accounts line - find the account (may be project-scoped)
        let account: any = accounts.find(a => a.id === line.account_id);
        if (!account && (line as any).accounts) {
          account = (line as any).accounts;
        }
        if (!account && line.account_id) {
          const { data: fetched } = await supabase
            .from('accounts')
            .select('id, code, name')
            .eq('id', line.account_id)
            .maybeSingle();
          if (fetched) account = fetched;
        }
        if (account) {
          row.account = labelForAccount(account);
        }
        newOtherRows.push(row);
      }
      
      // Set project display text
      if (line.project_id && projectsMap[line.project_id]) {
        row.project = projectsMap[line.project_id].name;
      }
    }
    
    // Set rows with at least one empty row as default
    setRevenueRows(newRevenueRows.length > 0 ? newRevenueRows : [{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
    setOtherRows(newOtherRows.length > 0 ? newOtherRows : [{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
    
    // Auto-select tab based on which rows have data
    const hasChartOfAccountsData = newOtherRows.length > 0;
    const hasJobCostData = newRevenueRows.length > 0;
    
    if (hasChartOfAccountsData) {
      setActiveTab("other"); // Chart of Accounts takes priority
    } else if (hasJobCostData) {
      setActiveTab("revenue"); // Job Cost only
    } else {
      setActiveTab("other"); // Default to Chart of Accounts
    }
  };

  const handleDepositSelect = (deposit: any) => {
    // Find the index of the selected deposit in sortedDeposits
    const index = sortedDeposits.findIndex(d => d.id === deposit.id);
    if (index !== -1) {
      setCurrentEntryIndex(index);
      void loadDepositData(deposit);
    }
  };

  const navigateToPrevious = () => {
    if (currentEntryIndex < sortedDeposits.length - 1) {
      const newIndex = currentEntryIndex + 1;
      setCurrentEntryIndex(newIndex);
      void loadDepositData(sortedDeposits[newIndex]);
    }
  };

  const navigateToNext = () => {
    if (currentEntryIndex > 0) {
      const newIndex = currentEntryIndex - 1;
      setCurrentEntryIndex(newIndex);
      void loadDepositData(sortedDeposits[newIndex]);
    }
  };

  const createNewDeposit = () => {
    hasInitiallyLoaded.current = true;
    setCurrentEntryIndex(-1);
    setIsViewingMode(false);
    shownDepositIdRef.current = null;
    setCurrentDepositId(null);
    setDepositDate(new Date());
    setDepositSourceId("");
    setDepositSourceName("");
    const defaultBank = defaultBankAccountId
      ? accounts.find((a: any) => a.id === defaultBankAccountId)
      : null;
    setBankAccount(defaultBank ? labelForAccount(defaultBank) : "");
    setBankAccountId(defaultBank?.id ?? "");
    setCheckNumber("");
    setActiveTab("other"); // Reset to default tab
    handleClear();
  };

  const handleDelete = async () => {
    if (!currentDepositId) return;
    
    await deleteDeposit.mutateAsync(currentDepositId);
    
    if (sortedDeposits.length > 1) {
      const newIndex = Math.max(0, currentEntryIndex - 1);
      setCurrentEntryIndex(newIndex);
      if (sortedDeposits[newIndex]) {
        void loadDepositData(sortedDeposits[newIndex]);
      }
    } else {
      createNewDeposit();
    }
  };

  const addRevenueRow = () => {
    const newRow: DepositRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "1",
      amount: "",
      memo: ""
    };
    setRevenueRows([...revenueRows, newRow]);
  };

  const removeRevenueRow = (id: string) => {
    if (revenueRows.length > 1) {
      setRevenueRows(revenueRows.filter(row => row.id !== id));
    }
  };

  const updateRevenueRow = (id: string, field: keyof DepositRow, value: string) => {
    setRevenueRows(prev => prev.map(row => 
      row.id === id ? { ...row, [field]: value } : row
    ));
  };

  const addOtherRow = () => {
    const newRow: DepositRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "1",
      amount: "",
      memo: ""
    };
    setOtherRows([...otherRows, newRow]);
  };

  const removeOtherRow = (id: string) => {
    if (otherRows.length > 1) {
      setOtherRows(otherRows.filter(row => row.id !== id));
    }
  };

  const updateOtherRow = (id: string, field: keyof DepositRow, value: string) => {
    setOtherRows(prev => prev.map(row => 
      row.id === id ? { ...row, [field]: value } : row
    ));
  };

  // Split a row evenly across all project lots
  const splitRowEvenly = (rowId: string, rowType: 'revenue' | 'other') => {
    const rows = rowType === 'revenue' ? revenueRows : otherRows;
    const setRows = rowType === 'revenue' ? setRevenueRows : setOtherRows;

    const rowToSplit = rows.find(r => r.id === rowId);
    if (!rowToSplit || lots.length < 2) return;

    const originalAmount = parseFloat(rowToSplit.amount) || 0;
    const originalQty = parseFloat(rowToSplit.quantity || "1") || 1;
    const totalValue = originalAmount * originalQty;
    if (totalValue <= 0) return;

    const perLotAmount = Math.floor((totalValue / lots.length) * 100) / 100;
    const remainder = Math.round((totalValue - (perLotAmount * (lots.length - 1))) * 100) / 100;

    const newRows: DepositRow[] = lots.map((lot, index) => ({
      id: `${rowId}_split_${lot.id}`,
      account: rowToSplit.account,
      accountId: rowToSplit.accountId,
      costCodeId: rowToSplit.costCodeId,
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
      ...rows.slice(rowIndex + 1),
    ];

    setRows(updatedRows);

    toast({
      title: "Row Split",
      description: `Split $${fmtMoney(totalValue)} evenly across ${lots.length} addresses`,
    });
  };

  const handleClear = () => {
    setRevenueRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
    setOtherRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
    setCheckNumber("");
    setAttachments([]);
  };

  const calculateTotal = () => {
    const revenueTotal = revenueRows.reduce((sum, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return sum + q * c;
    }, 0);
    
    const otherTotal = otherRows.reduce((sum, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return sum + q * c;
    }, 0);
    
    return (revenueTotal + otherTotal).toFixed(2);
  };

  const getDisplayAmount = () => {
    const amount = calculateTotal();
    return parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    const selectableAccounts = accounts.filter(acc => !excludedAccountIds?.has(acc.id));
    const displayNameOf = (acc: any) =>
      (accountNameOverrides?.get(acc.id) ?? acc.name ?? "") as string;
    const leading = extractLeadingCode(text);
    if (leading) {
      const exact = selectableAccounts.find(acc => String(acc.code || "").toLowerCase() === leading.toLowerCase());
      if (exact) return String(exact.id);
    }
    const q = normalize(text);
    // Try exact match against "code - displayName", "code - baseName", or display/base name
    const exactFull = selectableAccounts.find(acc => {
      const code = String(acc.code || "");
      const disp = displayNameOf(acc);
      const base = String(acc.name || "");
      return (
        normalize(`${code} - ${disp}`) === q ||
        normalize(`${code} - ${base}`) === q ||
        normalize(disp) === q ||
        normalize(base) === q
      );
    });
    if (exactFull) return String(exactFull.id);
    const matches = selectableAccounts.filter(acc =>
      String(acc.code || "").toLowerCase().includes(q) ||
      String(acc.name || "").toLowerCase().includes(q) ||
      displayNameOf(acc).toLowerCase().includes(q)
    );
    return matches.length === 1 ? String(matches[0].id) : undefined;
  };

  const amountOfRow = (row: DepositRow) => ((parseFloat(row.quantity || "1") || 0) * (parseFloat(row.amount || "0") || 0));

  const resolveRowsForSave = (rows: DepositRow[], kind: 'revenue' | 'other'): DepositRow[] => {
    return rows.map(row => {
      const amt = amountOfRow(row);
      let resolvedAccountId = row.accountId;
      let resolvedCostCodeId = row.costCodeId;
      if (amt > 0) {
        if (kind === 'revenue' && !resolvedCostCodeId) {
          resolvedCostCodeId = findCostCodeIdFromText(row.account);
        } else if (kind === 'other' && !resolvedAccountId) {
          resolvedAccountId = findAccountIdFromText(row.account);
        }
      }
      return {
        ...row,
        accountId: resolvedAccountId,
        costCodeId: resolvedCostCodeId,
        projectId: row.projectId || (projectId || ""),
      };
    });
  };

  const handleSave = useCallback(async (mode: boolean | 'stay' = false) => {
    // Prevent duplicate saves
    if (isSaving) {
      console.log('Save already in progress, ignoring');
      return;
    }
    
    setIsSaving(true);
    
    try {
      if (!depositSourceName) {
        toast({
          title: "Validation Error",
          description: "Please enter who the deposit is from",
          variant: "destructive",
        });
        return;
      }

      let resolvedBankAccountId = bankAccountId;
      if (!resolvedBankAccountId && bankAccount) {
        resolvedBankAccountId = findAccountIdFromText(bankAccount) || "";
      }

      if (!resolvedBankAccountId) {
        toast({
          title: "Validation Error",
          description: "Please select a bank account from the dropdown",
          variant: "destructive",
        });
        return;
      }

      const resolvedRevenueRows = resolveRowsForSave(revenueRows, 'revenue');
      const resolvedOtherRows = resolveRowsForSave(otherRows, 'other');

      const allRows = [...resolvedRevenueRows, ...resolvedOtherRows];
      const validRows = allRows.filter(row => (row.accountId || row.costCodeId) && amountOfRow(row) > 0);

      if (validRows.length === 0) {
        toast({
          title: "Validation Error",
          description: "Please select at least one account from the dropdown and enter an amount greater than zero",
          variant: "destructive",
        });
        return;
      }

      const chartLines: DepositLineData[] = resolvedOtherRows
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'revenue' as const,
          account_id: row.accountId!,
          project_id: row.projectId || projectId || undefined,
          lot_id: undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        }));

      const jobCostLines: DepositLineData[] = resolvedRevenueRows
        .filter(row => row.costCodeId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'customer_payment' as const,
          cost_code_id: row.costCodeId!,
          project_id: row.projectId || projectId || undefined,
          lot_id: row.lotId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        }));
      
      const rawLines: DepositLineData[] = [...chartLines, ...jobCostLines];

      const depositAmount = parseFloat(calculateTotal());

      // Cent-precise: round each line to whole cents and push any remainder onto the last line
      const targetCents = Math.round(depositAmount * 100);
      const depositLines: DepositLineData[] = rawLines.map((line) => ({
        ...line,
        amount: Math.round(line.amount * 100) / 100,
      }));
      if (depositLines.length > 0) {
        const linesCents = depositLines.reduce((sum, l) => sum + Math.round(l.amount * 100), 0);
        const diff = targetCents - linesCents;
        if (diff !== 0) {
          const last = depositLines[depositLines.length - 1];
          last.amount = Math.round(last.amount * 100 + diff) / 100;
        }
      }


      const depositData: DepositData = {
        deposit_date: depositDate.toISOString().split('T')[0],
        bank_account_id: resolvedBankAccountId,
        project_id: projectId || undefined,
        amount: depositAmount,
        memo: depositSourceName,
        company_id: depositSourceId || undefined,
        check_number: checkNumber || undefined,
        company_name: companyName,
        company_address: companyAddress,
        company_city_state: companyCityState,
        bank_name: bankName,
        routing_number: routingNumber,
        account_number: accountNumber
      };

      let resultDepositId: string;

      // If we're editing an existing deposit, UPDATE it; otherwise CREATE new
      if (currentDepositId && isViewingMode) {
        console.log('Updating existing deposit:', currentDepositId);
        await updateDepositFull.mutateAsync({ 
          depositId: currentDepositId, 
          depositData, 
          depositLines 
        });
        resultDepositId = currentDepositId;
      } else {
        console.log('Creating new deposit');
        const result = await createDeposit.mutateAsync({ depositData, depositLines });
        resultDepositId = result.id;
        
        // After successful create, set the deposit as current so subsequent saves update it
        setCurrentDepositId(resultDepositId);
        setIsViewingMode(true);
      }
      
      // Upload any temporary attachments
      for (const attachment of attachments.filter(a => a.file && !a.id)) {
        if (attachment.file) {
          const timestamp = Date.now();
          const sanitizedName = attachment.file.name
            .replace(/\s+/g, '_')
            .replace(/[^\w.-]/g, '_')
            .replace(/_+/g, '_');
          const fileName = `${timestamp}_${sanitizedName}`;
          const filePath = `deposit-attachments/${resultDepositId}/${fileName}`;

          await supabase.storage
            .from('project-files')
            .upload(filePath, attachment.file);

          await supabase
            .from('deposit_attachments')
            .insert([{
              deposit_id: resultDepositId,
              file_name: attachment.file.name,
              file_path: filePath,
              file_size: attachment.file.size,
              content_type: attachment.file.type,
              uploaded_by: (await supabase.auth.getUser()).data.user?.id
            }]);
        }
      }
      
      if (mode === true) {
        // Save & New
        createNewDeposit();
      } else if (mode === 'stay') {
        // Save Entry - stay on the screen
        toast({
          title: "Success",
          description: "Deposit saved successfully",
        });
      } else {
        // Save & Close — clear and stay on the same tab
        createNewDeposit();
      }
    } catch (error) {
      console.error('Error saving deposit:', error);
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, depositSourceName, bankAccountId, bankAccount, revenueRows, otherRows, projectId, depositDate, depositSourceId, checkNumber, companyName, companyAddress, companyCityState, bankName, routingNumber, accountNumber, currentDepositId, isViewingMode, attachments, createDeposit, updateDepositFull, navigate, createNewDeposit, accounts, excludedAccountIds]);

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <Card className="p-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b pb-4 mb-6">
              <div className="flex items-center gap-4">
                <h1 className="text-3xl font-bold">MAKE DEPOSITS</h1>
                {isTransactionLocked && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-md">
                    <Lock className="h-4 w-4 text-red-600" />
                    <span className="text-sm font-medium text-amber-700">
                      {isReconciled ? 'Reconciled' : 'Period Closed'}
                    </span>
                  </div>
                )}
              </div>
                <div className="flex items-center gap-4">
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
                      onClick={createNewDeposit}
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
                          disabled={currentEntryIndex >= sortedDeposits.length - 1 || sortedDeposits.length === 0}
                          className="h-10 w-10 p-0"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Older deposit</p>
                      </TooltipContent>
                    </Tooltip>
                    
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          onClick={navigateToNext}
                          size="sm"
                          variant="outline"
                          disabled={currentEntryIndex <= 0 || sortedDeposits.length === 0}
                          className="h-10 w-10 p-0"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Newer deposit</p>
                      </TooltipContent>
                    </Tooltip>
                    
                    {currentDepositId && isViewingMode && !isDateLocked(format(depositDate, 'yyyy-MM-dd')) ? (
                      <DeleteButton
                        onDelete={handleDelete}
                        title="Delete Deposit"
                        description="Are you sure you want to delete this deposit? This action cannot be undone."
                        size="sm"
                        variant="destructive"
                        isLoading={deleteDeposit.isPending}
                        className="h-10 w-10"
                      />
                    ) : currentDepositId && isViewingMode && isDateLocked(format(depositDate, 'yyyy-MM-dd')) ? (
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
                    <Label htmlFor="depositDate" className="text-sm whitespace-nowrap">Date:</Label>
                    <DateInputPicker 
                      date={depositDate} 
                      onDateChange={setDepositDate}
                    />
                  </div>
                </div>
              </div>

            {/* Search Input Box - Same as Manage Bills */}

          <div className="grid grid-cols-12 gap-2 p-3 !w-full">
            <div className={`col-span-3 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
              <Label htmlFor="bankAccount">Deposit To (Bank Account)</Label>
              <AccountSearchInput
                value={bankAccount}
                onChange={(value) => {
                  if (!isTransactionLocked) {
                    setBankAccount(value);
                    const acct = accounts.find(a => labelForAccount(a) === value || `${a.code} - ${a.name}` === value);
                    if (acct) setBankAccountId(acct.id);
                    else if (!value) setBankAccountId("");
                  }
                }}
                onAccountSelect={(account) => {
                  if (!isTransactionLocked) {
                    setBankAccountId(account.id);
                    setBankAccount(labelForAccount(account));
                  }
                }}
                accountType="asset"
                bankAccountsOnly={true}
                projectId={projectId}
                placeholder="Select bank account..."
                className="h-10"
              />
            </div>

            <div className={`col-span-5 ${isTransactionLocked ? 'pointer-events-none' : ''}`}>
              <Label htmlFor="receivedFrom">Received From</Label>
              <VendorSearchInput
                value={depositSourceId}
                displayValue={depositSourceName}
                onChange={(companyId) => {
                  if (!isTransactionLocked) setDepositSourceId(companyId);
                }}
                onCompanySelect={(company) => {
                  if (!isTransactionLocked) setDepositSourceName(company.company_name);
                }}
                placeholder="Search subcontractors or vendors"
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
              <DepositAttachmentUpload
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                depositId={currentDepositId || undefined}
                disabled={isTransactionLocked}
              />
            </div>

          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <div className="grid grid-cols-12 gap-2 p-3">
              <div className="col-span-3">
                <TabsList className="grid grid-cols-2 w-auto">
                  <TabsTrigger value="other">Chart of Accounts</TabsTrigger>
                  <TabsTrigger value="revenue">Job Cost</TabsTrigger>
                </TabsList>
              </div>
            </div>
              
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

                {otherRows.map((row) => (
                  <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                    <div className="col-span-3">
                      <AccountSearchInputInline
                        value={row.account}
                        onChange={(value) => {
                          updateOtherRow(row.id, "account", value);
                          if (!value) {
                            updateOtherRow(row.id, "accountId", "");
                          }
                        }}
                        onAccountSelect={(account) => {
                          updateOtherRow(row.id, "accountId", account.id);
                          updateOtherRow(row.id, "account", labelForAccount(account));
                        }}
                        placeholder="Select account..."
                        projectId={projectId}
                        className="h-10"
                      />
                    </div>
                    <div className={showAccountAddressColumn ? "col-span-4" : "col-span-5"}>
                      <Input
                        value={row.memo}
                        onChange={(e) => updateOtherRow(row.id, "memo", e.target.value)}
                        placeholder="Description..."
                        className="h-10"
                      />
                    </div>
                    <div className="col-span-1">
                      <Input
                        type="number"
                        step="0.01"
                        value={row.quantity ?? ""}
                        onChange={(e) => updateOtherRow(row.id, "quantity", e.target.value)}
                        placeholder="1"
                        className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                    <div className="col-span-1">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                        <CostInput
                            value={row.amount}
                            onChange={(value) => updateOtherRow(row.id, "amount", value)}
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
                          onValueChange={(value) => updateOtherRow(row.id, "lotId", value)}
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
                        <Button
                          type="button"
                          onClick={() => splitRowEvenly(row.id, 'other')}
                          size="sm"
                          variant="ghost"
                          disabled={!!row.lotId || (parseFloat(row.amount || "0") || 0) <= 0}
                          className="h-10 w-10 p-0"
                          title="Split evenly across all lots"
                        >
                          <Divide className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        onClick={() => removeOtherRow(row.id)}
                        size="sm"
                        variant="destructive"
                        disabled={otherRows.length === 1}
                        className="h-10 w-10 p-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        onClick={addOtherRow}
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
            
            <TabsContent value="revenue" className="space-y-4">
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

                {revenueRows.map((row) => (
                  <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                    <div className="col-span-3">
                      <CostCodeSearchInput
                        value={row.account}
                        onChange={(value) => {
                          updateRevenueRow(row.id, "account", value);
                          if (!value) {
                            updateRevenueRow(row.id, "accountId", "");
                          }
                        }}
                        onCostCodeSelect={(costCode) => {
                          updateRevenueRow(row.id, "accountId", costCode.id);
                          updateRevenueRow(row.id, "account", `${costCode.code} - ${costCode.name}`);
                        }}
                        placeholder="Select cost code..."
                        className="h-10"
                      />
                    </div>
                    <div className={showAddressColumn ? "col-span-4" : "col-span-5"}>
                      <Input
                        value={row.memo}
                        onChange={(e) => updateRevenueRow(row.id, "memo", e.target.value)}
                        placeholder="Description..."
                        className="h-10"
                      />
                    </div>
                    <div className="col-span-1">
                      <Input
                        type="number"
                        step="0.01"
                        value={row.quantity ?? ""}
                        onChange={(e) => updateRevenueRow(row.id, "quantity", e.target.value)}
                        placeholder="1"
                        className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                    <div className="col-span-1">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                        <CostInput
                            value={row.amount}
                            onChange={(value) => updateRevenueRow(row.id, "amount", value)}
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
                          onValueChange={(value) => updateRevenueRow(row.id, "lotId", value)}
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
                        <Button
                          type="button"
                          onClick={() => splitRowEvenly(row.id, 'revenue')}
                          size="sm"
                          variant="ghost"
                          disabled={!!row.lotId || (parseFloat(row.amount || "0") || 0) <= 0}
                          className="h-10 w-10 p-0"
                          title="Split evenly across all lots"
                        >
                          <Divide className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        onClick={() => removeRevenueRow(row.id)}
                        size="sm"
                        variant="destructive"
                        disabled={revenueRows.length === 1}
                        className="h-10 w-10 p-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        onClick={addRevenueRow}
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
              <div className="text-base font-semibold">
                Total: ${getDisplayAmount()}
              </div>
              {isTransactionLocked ? (
                <div className="flex items-center gap-2 text-amber-700">
                  <Lock className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-medium">This transaction cannot be edited</span>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleClear} size="sm" className="h-10">
                    Clear
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave(true)}
                    disabled={isSaving || createDeposit.isPending || updateDepositFull.isPending}
                  >
                    {isSaving ? "Saving..." : "Save & New"}
                  </Button>
                  <Button
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave(false)}
                    disabled={isSaving || createDeposit.isPending || updateDepositFull.isPending}
                  >
                    {isSaving ? "Saving..." : "Save & Close"}
                  </Button>
                  <Button
                    size="sm"
                    className="h-10"
                    onClick={() => handleSave('stay')}
                    disabled={isSaving || createDeposit.isPending || updateDepositFull.isPending}
                  >
                    {isSaving ? "Saving..." : "Save Entry"}
                  </Button>
                </div>
              )}
            </div>
          </div>
          </div>
        </Card>
    </div>
    
    <DepositSearchDialog
      open={searchDialogOpen}
      onOpenChange={setSearchDialogOpen}
      deposits={sortedDeposits}
      isLoading={depositsLoading}
      isDateLocked={isDateLocked}
      onDepositSelect={handleDepositSelect}
      onDeleteDeposit={async (depositId) => {
        await deleteDeposit.mutateAsync(depositId);
      }}
    />
    </TooltipProvider>
  );
}
