import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DeleteButton } from "@/components/ui/delete-button";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { JobSearchInput } from "@/components/JobSearchInput";
import { format, addDays } from "date-fns";
import { CalendarIcon, Plus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useProjectExcludedAccountIds } from "@/hooks/useProjectExcludedAccountIds";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { AccountSearchInputInline } from "@/components/AccountSearchInputInline";
import { useProject } from "@/hooks/useProject";
import { useAccounts } from "@/hooks/useAccounts";
import { useProjectSearch } from "@/hooks/useProjectSearch";
import { useChecks, CheckData, CheckLineData } from "@/hooks/useChecks";
import { useProjectCheckSettings } from "@/hooks/useProjectCheckSettings";
import { toast } from "@/hooks/use-toast";
import { useCostCodeSearch } from "@/hooks/useCostCodeSearch";
import { UniversalFilePreviewProvider } from "@/components/files/UniversalFilePreviewProvider";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface CheckRow {
  id: string;
  account: string;
  accountId?: string; // For storing cost code/account UUID
  project: string;
  projectId?: string; // For storing project UUID
  quantity?: string;
  amount: string; // unit cost
  memo: string;
}

export default function WriteChecks() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [checkDate, setCheckDate] = useState<Date>(new Date());
  const [payTo, setPayTo] = useState<string>("");
  const [checkNumber, setCheckNumber] = useState<string>("");
  const [bankAccount, setBankAccount] = useState<string>("");
  
  // Navigation and viewing state
  const [currentEntryIndex, setCurrentEntryIndex] = useState<number>(-1);
  const [isViewingMode, setIsViewingMode] = useState(false);
  const [currentCheckId, setCurrentCheckId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  
  // Company information state
  const [companyName, setCompanyName] = useState<string>("Your Company Name");
  const [companyAddress, setCompanyAddress] = useState<string>("123 Business Street");
  const [companyCityState, setCompanyCityState] = useState<string>("City, State 12345");
  
  // Track validation errors for rows
  const [rowErrors, setRowErrors] = useState<Record<string, boolean>>({});
  
  // Manual amount override
  const [manualAmount, setManualAmount] = useState<string>("");
  const [useManualAmount, setUseManualAmount] = useState<boolean>(false);
  
  // Bank details state
  const [routingNumber, setRoutingNumber] = useState<string>("123456789");
  const [accountNumber, setAccountNumber] = useState<string>("1234567890");
  const [bankName, setBankName] = useState<string>("Your Bank Name");
  
  const [jobCostRows, setJobCostRows] = useState<CheckRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);
  const [expenseRows, setExpenseRows] = useState<CheckRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }
  ]);

  const { data: project } = useProject(projectId || "");
  const { accounts } = useAccounts();

  // Project-specific accounts (accounts.project_id = current project). useAccounts()
  // only returns global accounts, so project-scoped accounts must be merged in for
  // save-time text resolution.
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
  const { projects } = useProjectSearch();
  const { createCheck, updateCheck } = useChecks();
  const { costCodes } = useCostCodeSearch();
  const { 
    settings, 
    createOrUpdateSettings, 
    getNextCheckNumber,
    incrementCheckNumber 
  } = useProjectCheckSettings(projectId);

  // Fetch existing checks for navigation
  const { data: checks = [], isLoading: checksLoading } = useQuery({
    queryKey: ['checks', projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('checks')
        .select('*')
        .order('check_date', { ascending: false });
      
      if (error) throw error;
      return data || [];
    }
  });

  const filteredChecks = useMemo(() => {
    if (!projectId) return checks;
    return checks.filter(c => c.project_id === projectId);
  }, [checks, projectId]);

  const sortedChecks = useMemo(() => {
    return [...filteredChecks].sort((a, b) => 
      b.check_date.localeCompare(a.check_date)
    );
  }, [filteredChecks]);

  // Load saved settings when available
  useEffect(() => {
    if (settings) {
      if (settings.company_name) setCompanyName(settings.company_name);
      if (settings.company_address) setCompanyAddress(settings.company_address);
      if (settings.company_city_state) setCompanyCityState(settings.company_city_state);
    }
  }, [settings]);

  // Set default check number when settings load
  useEffect(() => {
    if (settings && !checkNumber) {
      setCheckNumber(getNextCheckNumber());
    }
  }, [settings, checkNumber, getNextCheckNumber]);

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
    // Clear error when user selects an account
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
    // Clear error when user selects an account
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

  // Navigation functions
  const createNewCheck = () => {
    setCurrentEntryIndex(-1);
    setIsViewingMode(false);
    setCurrentCheckId(null);
    setCheckDate(new Date());
    setPayTo("");
    setBankAccount("");
    setCheckNumber(getNextCheckNumber());
    handleClear();
  };

  const navigateToPrevious = () => {
    if (currentEntryIndex < sortedChecks.length - 1) {
      const newIndex = currentEntryIndex + 1;
      setCurrentEntryIndex(newIndex);
      // Load check data here if needed
    }
  };

  const navigateToNext = () => {
    if (currentEntryIndex > 0) {
      const newIndex = currentEntryIndex - 1;
      setCurrentEntryIndex(newIndex);
      // Load check data here if needed
    }
  };

  const handleDelete = async () => {
    if (!currentCheckId) return;
    // Implement delete logic here
    toast({
      title: "Info",
      description: "Delete functionality to be implemented",
    });
  };

  const calculateTotal = () => {
    const jobCostTotal = jobCostRows.reduce((total, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return total + q * c;
    }, 0);
    
    const expenseTotal = expenseRows.reduce((total, row) => {
      const q = parseFloat(row.quantity || "0") || 0;
      const c = parseFloat(row.amount) || 0;
      return total + q * c;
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
    
    // Allow for small floating-point differences (0.01)
    const difference = Math.abs(checkAmount - lineItemsTotal);
    return difference < 0.01;
  };

  // Validate a row has account/cost code selected if it has an amount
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
  // Helpers to resolve typed inputs to IDs and ensure project assignment
  const normalize = (s: string) => s.trim().toLowerCase();

  const extractLeadingCode = (text: string): string | null => {
    if (!text) return null;
    const trimmed = text.trim();
    // Prefer code before a dash (e.g., "2100 - Framing")
    const dashIdx = trimmed.indexOf("-");
    if (dashIdx > 0) {
      const left = trimmed.slice(0, dashIdx).trim();
      if (/^\d+[A-Za-z0-9.]*$/.test(left)) return left;
    }
    // Otherwise take leading alphanumerics (allow dots)
    const match = trimmed.match(/^[A-Za-z0-9.]+/);
    return match ? match[0] : null;
  };

  const findCostCodeIdFromText = (text: string | undefined): string | undefined => {
    if (!text) return undefined;
    const leading = extractLeadingCode(text);
    // First try exact code match
    if (leading) {
      const exact = costCodes.find(cc => cc.code.toLowerCase() === leading.toLowerCase());
      if (exact) return exact.id;
    }
    // Fallback: unique fuzzy match on code or name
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
      String(acc.code || "").toLowerCase().includes(q) || String(acc.name || "").toLowerCase().includes(q)
    );
    return matches.length === 1 ? String(matches[0].id) : undefined;
  };

  const amountOfRow = (row: CheckRow) => ((parseFloat(row.quantity || "1") || 0) * (parseFloat(row.amount || "0") || 0));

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

  // Save company settings
  const saveCompanySettings = async () => {
    try {
      await createOrUpdateSettings.mutateAsync({
        company_name: companyName,
        company_address: companyAddress,
        company_city_state: companyCityState,
        last_check_number: parseInt(checkNumber) || 0
      });
    } catch (error) {
      console.error('Error saving company settings:', error);
    }
  };

  const handleSaveAndClose = async () => {
    // Validate check amount matches line items total
    if (!validateCheckAmountMatchesLineItems()) {
      toast({
        title: "Validation Error",
        description: "Check amount must equal the total of all line items",
        variant: "destructive",
      });
      return;
    }

    // Validate required fields
    if (!payTo) {
      toast({
        title: "Validation Error",
        description: "Please enter who the check is payable to",
        variant: "destructive",
      });
      return;
    }

    if (!bankAccount) {
      toast({
        title: "Validation Error",
        description: "Please select a bank account",
        variant: "destructive",
      });
      return;
    }

    // Auto-resolve typed selections and ensure project assignment
    const resolvedJobCost = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExpense = resolveRowsForSave(expenseRows, 'exp');

    // Validate rows have proper selections
    const invalidJobCost = resolvedJobCost.filter(row => !validateRowSelection(row));
    const invalidExpense = resolvedExpense.filter(row => !validateRowSelection(row));

    // Mark invalid rows
    const errors: Record<string, boolean> = {};
    invalidJobCost.forEach(row => errors[row.id] = true);
    invalidExpense.forEach(row => errors[row.id] = true);
    setRowErrors(errors);

    if (invalidJobCost.length > 0) {
      toast({
        title: "Validation Error",
        description: "For every line with an amount, select a cost code (Job Cost) or an expense account (Expense).",
        variant: "destructive",
      });
      return;
    }

    if (invalidExpense.length > 0) {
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

    // Prepare check lines
    const checkLines: CheckLineData[] = [
      ...resolvedJobCost
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        }))
    ];

    // Use the check amount (manual or calculated)
    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payTo,
      bank_account_id: bankAccount,
      project_id: projectId || undefined,
      amount: checkAmount,
      company_name: companyName,
      company_address: companyAddress,
      company_city_state: companyCityState,
      bank_name: bankName
    };

    console.debug('Saving Check - Data:', checkData);
    console.debug('Saving Check - Lines:', checkLines);

    try {
      if (currentCheckId) {
        // Update existing check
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
      } else {
        // Create new check
        await createCheck.mutateAsync({ checkData, checkLines });
      }
      navigate(projectId ? `/project/${projectId}/accounting` : '/accounting');
    } catch (error) {
      console.error('Error saving check:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save check",
        variant: "destructive",
      });
    }
  };

  const handleSaveAndNew = async () => {
    // Validate check amount matches line items total
    if (!validateCheckAmountMatchesLineItems()) {
      toast({
        title: "Validation Error",
        description: "Check amount must equal the total of all line items",
        variant: "destructive",
      });
      return;
    }

    // Validate required fields
    if (!payTo) {
      toast({
        title: "Validation Error",
        description: "Please enter who the check is payable to",
        variant: "destructive",
      });
      return;
    }

    if (!bankAccount) {
      toast({
        title: "Validation Error",
        description: "Please select a bank account",
        variant: "destructive",
      });
      return;
    }

    // Auto-resolve typed selections and ensure project assignment
    const resolvedJobCost = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExpense = resolveRowsForSave(expenseRows, 'exp');

    // Validate rows have proper selections
    const invalidJobCost = resolvedJobCost.filter(row => !validateRowSelection(row));
    const invalidExpense = resolvedExpense.filter(row => !validateRowSelection(row));

    // Mark invalid rows
    const errors: Record<string, boolean> = {};
    invalidJobCost.forEach(row => errors[row.id] = true);
    invalidExpense.forEach(row => errors[row.id] = true);
    setRowErrors(errors);

    if (invalidJobCost.length > 0) {
      toast({
        title: "Validation Error",
        description: "For every line with an amount, select a cost code (Job Cost) or an expense account (Expense).",
        variant: "destructive",
      });
      return;
    }

    if (invalidExpense.length > 0) {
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

    // Prepare check lines
    const checkLines: CheckLineData[] = [
      ...resolvedJobCost
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        }))
    ];

    // Use the check amount (manual or calculated)
    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payTo,
      bank_account_id: bankAccount,
      project_id: projectId || undefined,
      amount: checkAmount,
      company_name: companyName,
      company_address: companyAddress,
      company_city_state: companyCityState,
      bank_name: bankName
    };

    console.debug('Saving Check - Data:', checkData);
    console.debug('Saving Check - Lines:', checkLines);

    try {
      if (currentCheckId) {
        // Update existing check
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
      } else {
        // Create new check
        await createCheck.mutateAsync({ checkData, checkLines });
      }
      toast({
        title: "Success",
        description: "Check saved successfully",
      });
      handleClear();
      setCurrentCheckId(null); // Reset to new check mode
      navigate(projectId ? `/project/${projectId}/accounting` : '/accounting');
    } catch (error) {
      console.error('Error saving check:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save check",
        variant: "destructive",
      });
    }
  };

  const handleSaveEntry = async () => {
    // Validate check amount matches line items total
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

    if (!bankAccount) {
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
          memo: row.memo || undefined
        })),
      ...resolvedExpense
        .filter(row => row.accountId && amountOfRow(row) > 0)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId,
          project_id: row.projectId || undefined,
          amount: amountOfRow(row),
          memo: row.memo || undefined
        }))
    ];

    const checkAmount = useManualAmount && manualAmount ? parseFloat(manualAmount) : parseFloat(calculateTotal());

    const checkData: CheckData = {
      check_number: checkNumber || undefined,
      check_date: checkDate.toISOString().split('T')[0],
      pay_to: payTo,
      bank_account_id: bankAccount,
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
      } else {
        const result = await createCheck.mutateAsync({ checkData, checkLines });
        if (result?.id) {
          setCurrentCheckId(result.id);
          setIsViewingMode(true);
        }
      }
      toast({
        title: "Success",
        description: "Check saved successfully",
      });
      // Stay on same screen - don't navigate or clear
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
    setCheckDate(new Date());
    setPayTo("");
    setCheckNumber(getNextCheckNumber());
    setBankAccount("");
    setCompanyName("Your Company Name");
    setCompanyAddress("123 Business Street");
    setCompanyCityState("City, State 12345");
    setManualAmount("");
    setUseManualAmount(false);
    setRoutingNumber("123456789");
    setAccountNumber("1234567890");
    setBankName("Your Bank Name");
    setJobCostRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
    setExpenseRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "1", amount: "", memo: "" }]);
  };

  // Computed form validity to enable/disable save actions
  const canSave = () => {
    const resolvedJob = resolveRowsForSave(jobCostRows, 'job');
    const resolvedExp = resolveRowsForSave(expenseRows, 'exp');
    const hasValidLine = [...resolvedJob, ...resolvedExp].some(r => r.accountId && amountOfRow(r) > 0);
    return Boolean(payTo) && Boolean(bankAccount) && hasValidLine;
  };

  return (
    <TooltipProvider>
      <SidebarProvider>
        <div className="min-h-screen flex w-full">
          <AppSidebar />
          <SidebarInset className="flex-1">
            <DashboardHeader 
              title="Write Checks" 
              subtitle="Create and manage check payments."
              projectId={projectId}
            />
            
            <div className="flex-1 p-4 space-y-4">
              <Card className="p-6">
                <div className="space-y-6">
                  {/* Header with Navigation - Matching Make Deposits */}
                  <div className="flex items-center justify-between border-b pb-4 mb-6">
                    <div className="flex items-center gap-4">
                      <h1 className="text-3xl font-bold">WRITE CHECKS</h1>
                    </div>
                    
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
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
                              disabled={currentEntryIndex >= sortedChecks.length - 1 || sortedChecks.length === 0}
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
                              disabled={currentEntryIndex <= 0 || sortedChecks.length === 0}
                              className="h-10 w-10 p-0"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Newer check</p>
                          </TooltipContent>
                        </Tooltip>
                        
                        {currentCheckId && isViewingMode ? (
                          <DeleteButton
                            onDelete={handleDelete}
                            title="Delete Check"
                            description="Are you sure you want to delete this check? This action cannot be undone."
                            size="sm"
                            variant="destructive"
                            isLoading={false}
                            className="h-10 w-10"
                          />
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
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn(
                                "justify-start text-left font-normal h-10 flex items-center",
                                !checkDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {checkDate ? format(checkDate, "PPP") : "Pick a date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="end">
                            <Calendar
                              mode="single"
                              selected={checkDate}
                              onSelect={(date) => date && setCheckDate(date)}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                  </div>

                  {/* Main Form Fields - Matching Make Deposits Layout */}
                  <div className="grid grid-cols-12 gap-2 p-3 !w-full">
                    <div className="col-span-3">
                      <Label htmlFor="bankAccount">Bank Account</Label>
                      <AccountSearchInput
                        value={bankAccount}
                        onChange={setBankAccount}
                        placeholder="Select bank account..."
                        accountType="asset"
                        bankAccountsOnly={true}
                        className="h-10"
                      />
                    </div>

                    <div className="col-span-5">
                      <Label htmlFor="payTo">Pay To</Label>
                      <VendorSearchInput
                        value={payTo}
                        onChange={setPayTo}
                        placeholder="Search or add vendor"
                        className="h-10"
                      />
                    </div>

                    <div className="col-span-2">
                      <Label htmlFor="checkNumber">Check #</Label>
                      <Input
                        id="checkNumber"
                        value={checkNumber}
                        onChange={(e) => setCheckNumber(e.target.value)}
                        placeholder="Optional"
                        maxLength={10}
                        className="h-10"
                      />
                    </div>

                    <div className="col-span-2 min-w-0">
                      <Label>Attachments</Label>
                      <div className="h-10 flex items-center">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10"
                        >
                          Add Files
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Tabs Section - Matching Make Deposits */}
                  <Tabs defaultValue="other" className="space-y-4">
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
                          <div className="col-span-5">Description</div>
                          <div className="col-span-1">Quantity</div>
                          <div className="col-span-1">Cost</div>
                          <div className="col-span-1">Total</div>
                          <div className="col-span-1 text-center">Action</div>
                        </div>

                        {expenseRows.map((row) => (
                          <div key={row.id} className="grid grid-cols-12 gap-2 p-3 border-t">
                            <div className="col-span-3">
                              <AccountSearchInputInline
                                value={row.account}
                                onChange={(value) => updateExpenseRow(row.id, "account", value)}
                                onAccountSelect={(account) => {
                                  updateExpenseRowFields(row.id, {
                                    accountId: account.id,
                                    account: `${account.code} - ${account.name}`,
                                  });
                                }}
                                placeholder="Select account..."
                                accountType="expense"
                                projectId={projectId}
                                className={cn("h-10", rowErrors[row.id] && "border-red-500 border-2")}
                              />
                            </div>
                            <div className="col-span-5">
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
                                value={row.quantity || "1"}
                                onChange={(e) => updateExpenseRow(row.id, "quantity", e.target.value)}
                                placeholder="1"
                                className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                            </div>
                            <div className="col-span-1">
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={row.amount}
                                  onChange={(e) => updateExpenseRow(row.id, "amount", e.target.value)}
                                  placeholder="0.00"
                                  className="h-10 pl-6 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                              </div>
                            </div>
                            <div className="col-span-1">
                              <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                                ${((parseFloat(row.quantity || "0") || 0) * (parseFloat(row.amount || "0") || 0)).toFixed(2)}
                              </div>
                            </div>
                            <div className="col-span-1 flex justify-center items-center gap-1">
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
                          <div className="col-span-5">Description</div>
                          <div className="col-span-1">Quantity</div>
                          <div className="col-span-1">Cost</div>
                          <div className="col-span-1">Total</div>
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
                            <div className="col-span-5">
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
                                value={row.quantity || "1"}
                                onChange={(e) => updateJobCostRow(row.id, "quantity", e.target.value)}
                                placeholder="1"
                                className="h-10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                            </div>
                            <div className="col-span-1">
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={row.amount}
                                  onChange={(e) => updateJobCostRow(row.id, "amount", e.target.value)}
                                  placeholder="0.00"
                                  className="h-10 pl-6 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                              </div>
                            </div>
                            <div className="col-span-1">
                              <div className="h-10 flex items-center justify-end px-3 bg-muted rounded-md font-medium">
                                ${((parseFloat(row.quantity || "0") || 0) * (parseFloat(row.amount || "0") || 0)).toFixed(2)}
                              </div>
                            </div>
                            <div className="col-span-1 flex justify-center items-center gap-1">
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
                  
                  {/* Total Section - Matching Make Deposits */}
                  <div className="p-3 bg-muted border rounded-lg">
                    <div className="flex justify-between items-center">
                      <div className="text-base font-semibold">
                        Total: ${getDisplayAmount()}
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={handleClear} size="sm" className="h-10">
                          Clear
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10"
                          onClick={handleSaveAndNew}
                          disabled={createCheck.isPending || !canSave()}
                        >
                          {createCheck.isPending ? "Saving..." : "Save & New"}
                        </Button>
                        <Button
                          size="sm"
                          className="h-10"
                          onClick={handleSaveAndClose}
                          disabled={createCheck.isPending || !canSave()}
                        >
                          {createCheck.isPending ? "Saving..." : "Save & Close"}
                        </Button>
                        <Button
                          size="sm"
                          className="h-10"
                          onClick={handleSaveEntry}
                          disabled={createCheck.isPending || updateCheck.isPending || !canSave()}
                        >
                          {createCheck.isPending || updateCheck.isPending ? "Saving..." : "Save Entry"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}