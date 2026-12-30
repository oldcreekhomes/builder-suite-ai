import { LotSplitButton } from '@/components/bills/LotSplitButton';
import { type SplitLot } from '@/lib/lotSplit';
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useUnsavedChangesContext } from "@/contexts/UnsavedChangesContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useProjectAccountNames, resolveAccountName } from "@/hooks/useProjectAccountNames";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { JobSearchInput } from "@/components/JobSearchInput";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/components/ui/delete-button";
import { useJournalEntries } from "@/hooks/useJournalEntries";
import { CalendarIcon, Plus, Trash2, CheckCircle, AlertCircle, ChevronLeft, ChevronRight, Search, Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toDateLocal } from "@/utils/dateOnly";
import { useClosedPeriodCheck } from "@/hooks/useClosedPeriodCheck";
import { JournalEntryAttachmentUpload, JournalEntryAttachment } from "@/components/journal/JournalEntryAttachmentUpload";
import { JournalEntrySearchDialog } from "@/components/journal/JournalEntrySearchDialog";
import { supabase } from "@/integrations/supabase/client";
import { useLots } from "@/hooks/useLots";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useJournalEntryAttachments } from "@/hooks/useJournalEntryAttachments";

interface JournalLine {
  id: string;
  line_type: 'expense' | 'job_cost';
  account_id?: string;
  account_display?: string; // For displaying the formatted account text
  cost_code_id?: string;
  cost_code_display?: string; // For displaying the formatted cost code text
  debit: string;
  credit: string;
  memo: string;
  lot_id?: string;
}

interface JournalEntryFormProps {
  projectId?: string;
  activeTab?: string;
}

export const JournalEntryForm = ({ projectId, activeTab: parentActiveTab }: JournalEntryFormProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { createManualJournalEntry, updateManualJournalEntry, deleteManualJournalEntry, journalEntries, isLoading } = useJournalEntries();
  const { isDateLocked, latestClosedDate } = useClosedPeriodCheck(projectId);
  const { lots } = useLots(projectId);
  const { data: accountNameOverrides } = useProjectAccountNames(projectId);
  const showAddressColumn = lots.length > 1;
  const [entryDate, setEntryDate] = useState<Date>(new Date());
  const [description, setDescription] = useState("");
  const [activeTab, setActiveTab] = useState<'job_cost' | 'expense'>('job_cost');
  const [expenseLines, setExpenseLines] = useState<JournalLine[]>([
    { id: crypto.randomUUID(), line_type: 'expense', account_id: "", account_display: "", debit: "", credit: "", memo: "" },
  ]);

  useEffect(() => {
    if (!accountNameOverrides) return;
    setExpenseLines(lines => {
      let changed = false;
      const updated = lines.map(line => {
        if (!line.account_id || !line.account_display) return line;
        const override = accountNameOverrides.get(line.account_id);
        if (!override) return line;
        const sepIdx = line.account_display.indexOf(" - ");
        if (sepIdx === -1) return line;
        const next = `${line.account_display.slice(0, sepIdx)} - ${override}`;
        if (line.account_display === next) return line;
        changed = true;
        return { ...line, account_display: next };
      });
      return changed ? updated : lines;
    });
  }, [accountNameOverrides]);
  const [jobCostLines, setJobCostLines] = useState<JournalLine[]>([
    { id: crypto.randomUUID(), line_type: 'job_cost', cost_code_id: "", debit: "", credit: "", memo: "" },
  ]);
  const [currentEntryIndex, setCurrentEntryIndex] = useState<number>(-1); // -1 means new entry
  const [isViewingMode, setIsViewingMode] = useState(false);
  const [viewedEntryId, setViewedEntryId] = useState<string | null>(null);
  const [currentJournalEntryId, setCurrentJournalEntryId] = useState<string | null>(null);
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  
  // Draft ID for new entries - persists until entry is saved or form is reset
  const [draftId, setDraftId] = useState<string>(() => crypto.randomUUID());
  
  // Use the centralized attachment hook for reliable upload handling
  const {
    attachments,
    isLoading: attachmentsLoading,
    isUploading,
    uploadFiles,
    deleteFile,
    finalizePendingAttachments,
  } = useJournalEntryAttachments(currentJournalEntryId, draftId);

  // Filter entries by projectId if specified
  const filteredEntries = useMemo(() => {
    if (!projectId) {
      return journalEntries;
    }
    return journalEntries.filter(entry =>
      entry.lines?.some((line: any) => line.project_id === projectId)
    );
  }, [journalEntries, projectId]);

  console.debug('Journal Entry Navigation State:', {
    projectId,
    totalEntries: journalEntries.length,
    filteredEntries: filteredEntries.length,
    currentEntryIndex,
    isViewingMode
  });
  const hasInitializedRef = useRef(false);

  // Track initial state for unsaved changes detection
  const initialFormStateRef = useRef<string>("");
  
  const getFormStateSnapshot = useCallback(() => {
    return JSON.stringify({
      entryDate: entryDate.toISOString(),
      description,
      expenseLines: expenseLines.map(l => ({ account_id: l.account_id, debit: l.debit, credit: l.credit, memo: l.memo })),
      jobCostLines: jobCostLines.map(l => ({ cost_code_id: l.cost_code_id, debit: l.debit, credit: l.credit, memo: l.memo })),
    });
  }, [entryDate, description, expenseLines, jobCostLines]);

  const hasFormChanges = useCallback(() => {
    if (!initialFormStateRef.current) return false;
    const currentState = getFormStateSnapshot();
    return currentState !== initialFormStateRef.current;
  }, [getFormStateSnapshot]);

  // Update initial state when loading a journal entry or creating new
  useEffect(() => {
    const timer = setTimeout(() => {
      initialFormStateRef.current = getFormStateSnapshot();
    }, 100);
    return () => clearTimeout(timer);
  }, [currentJournalEntryId, isViewingMode]);

  // Determine if transaction is locked (reconciled lines OR closed period)
  const currentEntry = currentEntryIndex >= 0 ? filteredEntries[currentEntryIndex] : null;
  const hasReconciledLines = currentEntry?.lines?.some(
    (line: any) => line.reconciled || line.reconciliation_id
  );
  const isPeriodLocked = isViewingMode && isDateLocked(entryDate.toISOString().split('T')[0]);
  const isTransactionLocked = isViewingMode && (hasReconciledLines || isPeriodLocked);

  // Calculate position counter (includes "new" entry in count)
  const totalCount = isViewingMode ? filteredEntries.length : filteredEntries.length + 1;
  const currentPosition = isViewingMode ? filteredEntries.length - currentEntryIndex : filteredEntries.length + 1;

  // Format number with commas
  const formatNumber = (value: string | number): string => {
    if (!value) return "";
    const num = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(num)) return "";
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Remove commas from formatted number
  const parseFormattedNumber = (value: string): string => {
    return value.replace(/,/g, '');
  };

  // Helper to check if a line has a numeric amount
  const hasAmount = (line: JournalLine): boolean => {
    const debit = parseFloat(parseFormattedNumber(line.debit)) || 0;
    const credit = parseFloat(parseFormattedNumber(line.credit)) || 0;
    return debit > 0 || credit > 0;
  };

  // Helper to check if a line has required selection based on type
  const hasRequiredSelection = (line: JournalLine): boolean => {
    if (line.line_type === 'expense') {
      return !!line.account_id;
    } else {
      return !!line.cost_code_id;
    }
  };

  const totals = useMemo(() => {
    const allLines = [...expenseLines, ...jobCostLines];
    
    // Include ALL lines with amounts, regardless of whether they have selections
    const validLines = allLines.filter(line => hasAmount(line));
    
    const totalDebits = validLines.reduce((sum, line) => {
      const debit = parseFloat(parseFormattedNumber(line.debit)) || 0;
      return sum + debit;
    }, 0);

    const totalCredits = validLines.reduce((sum, line) => {
      const credit = parseFloat(parseFormattedNumber(line.credit)) || 0;
      return sum + credit;
    }, 0);

    const difference = totalDebits - totalCredits;
    const isBalanced = Math.abs(difference) < 0.01 && totalDebits > 0 && totalCredits > 0;

    // Count lines with amounts but missing required selections
    const missingSelections = validLines.filter(line => !hasRequiredSelection(line)).length;

    console.debug('Journal Entry Totals:', {
      totalDebits,
      totalCredits,
      difference,
      isBalanced,
      missingSelections,
      validLinesCount: validLines.length
    });

    return { totalDebits, totalCredits, difference, isBalanced, missingSelections };
  }, [expenseLines, jobCostLines]);

  // Register with unsaved changes context
  const { registerForm, unregisterForm } = useUnsavedChangesContext();

  useEffect(() => {
    const handleSaveForContext = async () => {
      await handleSubmit();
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

  const addExpenseLine = () => {
    setExpenseLines([...expenseLines, { 
      id: crypto.randomUUID(), 
      line_type: 'expense',
      account_id: "",
      account_display: "",
      debit: "", 
      credit: "", 
      memo: "" 
    }]);
  };

  const addJobCostLine = () => {
    setJobCostLines([...jobCostLines, { 
      id: crypto.randomUUID(), 
      line_type: 'job_cost',
      cost_code_id: "",
      cost_code_display: "",
      debit: "", 
      credit: "", 
      memo: "" 
    }]);
  };

  const removeExpenseLine = (id: string) => {
    if (expenseLines.length > 1) {
      setExpenseLines(expenseLines.filter(line => line.id !== id));
    } else {
      // Reset the line to empty if it's the last one
      setExpenseLines([{ id: crypto.randomUUID(), line_type: 'expense', account_id: "", account_display: "", debit: "", credit: "", memo: "" }]);
    }
  };

  const removeJobCostLine = (id: string) => {
    if (jobCostLines.length > 1) {
      setJobCostLines(jobCostLines.filter(line => line.id !== id));
    } else {
      // Reset the line to empty if it's the last one
      setJobCostLines([{ id: crypto.randomUUID(), line_type: 'job_cost', cost_code_id: "", cost_code_display: "", debit: "", credit: "", memo: "" }]);
    }
  };

  const splitJobCostLineEvenly = (id: string, selectedLots: SplitLot[], amounts: number[]) => {
    if (selectedLots.length === 0) return;
    const source = jobCostLines.find(l => l.id === id);
    if (!source) return;
    const debitVal = parseFloat(source.debit) || 0;
    const creditVal = parseFloat(source.credit) || 0;
    if (debitVal <= 0 && creditVal <= 0) return;
    const total = debitVal > 0 ? debitVal : creditVal;
    const isDebit = debitVal > 0;
    const newLines: JournalLine[] = selectedLots.map((lot, idx) => {
      const amt = amounts[idx].toFixed(2);
      return {
        id: crypto.randomUUID(),
        line_type: 'job_cost',
        cost_code_id: source.cost_code_id,
        cost_code_display: source.cost_code_display,
        debit: isDebit ? amt : "",
        credit: isDebit ? "" : amt,
        memo: source.memo,
        lot_id: lot.id,
      };
    });
    const i = jobCostLines.findIndex(l => l.id === id);
    setJobCostLines([
      ...jobCostLines.slice(0, i),
      ...newLines,
      ...jobCostLines.slice(i + 1),
    ]);
    toast({
      title: "Row Split",
      description: `Split $${total.toFixed(2)} evenly across ${selectedLots.length} addresses`,
    });
  };


  const updateExpenseLine = (id: string, field: keyof JournalLine, value: string) => {
    setExpenseLines(prev => prev.map(line => {
      if (line.id === id) {
        const updated = { ...line, [field]: value };
        
        // If updating debit, clear credit and vice versa
        if (field === "debit" && value) {
          updated.credit = "";
        } else if (field === "credit" && value) {
          updated.debit = "";
        }
        
        // Clear account_id when display is cleared
        if (field === "account_display" && !value) {
          updated.account_id = "";
        }
        
        return updated;
      }
      return line;
    }));
  };

  // Helper to update multiple expense line fields at once
  const updateExpenseLineFields = (id: string, updates: Partial<JournalLine>) => {
    setExpenseLines(prev => prev.map(line => 
      line.id === id ? { ...line, ...updates } : line
    ));
  };

  const updateJobCostLine = (id: string, field: keyof JournalLine, value: string) => {
    setJobCostLines(prev => prev.map(line => {
      if (line.id === id) {
        const updated = { ...line, [field]: value };
        
        // If updating debit, clear credit and vice versa
        if (field === "debit" && value) {
          updated.credit = "";
        } else if (field === "credit" && value) {
          updated.debit = "";
        }
        
        // Clear cost_code_id when display is cleared
        if (field === "cost_code_display" && !value) {
          updated.cost_code_id = "";
        }
        
        return updated;
      }
      return line;
    }));
  };

  // Helper to update multiple fields at once
  const updateJobCostLineFields = (id: string, updates: Partial<JournalLine>) => {
    setJobCostLines(prev => prev.map(line => 
      line.id === id ? { ...line, ...updates } : line
    ));
  };

  // Attachments are now loaded automatically by the useJournalEntryAttachments hook
  // when currentJournalEntryId changes

  // Load a journal entry into the form
  const loadJournalEntry = (entry: any) => {
    setCurrentJournalEntryId(entry.id);
    setEntryDate(toDateLocal(entry.entry_date));
    setDescription(entry.description || "");
    // Attachments are now loaded automatically by the useJournalEntryAttachments hook
    
    const expLines: JournalLine[] = [];
    const jobLines: JournalLine[] = [];
    
    entry.lines?.forEach((line: any) => {
      const formattedLine = {
        id: crypto.randomUUID(),
        line_type: line.cost_code_id ? 'job_cost' : 'expense' as 'expense' | 'job_cost',
        account_id: line.account_id || "",
        account_display: line.accounts
          ? `${line.accounts.code} - ${resolveAccountName({ id: line.account_id, name: line.accounts.name }, accountNameOverrides)}`
          : "",
        cost_code_id: line.cost_code_id || "",
        cost_code_display: line.cost_codes ? `${line.cost_codes.code} - ${line.cost_codes.name}` : "",
        debit: line.debit?.toString() || "",
        credit: line.credit?.toString() || "",
        memo: line.memo || "",
        lot_id: line.lot_id || "",
      };
      
      if (formattedLine.line_type === 'expense') {
        expLines.push(formattedLine);
      } else {
        jobLines.push(formattedLine);
      }
    });
    
    setExpenseLines(expLines.length > 0 ? expLines : [
      { id: crypto.randomUUID(), line_type: 'expense', account_id: "", account_display: "", debit: "", credit: "", memo: "" }
    ]);
    setJobCostLines(jobLines.length > 0 ? jobLines : [
      { id: crypto.randomUUID(), line_type: 'job_cost', cost_code_id: "", cost_code_display: "", debit: "", credit: "", memo: "" }
    ]);
    
    setIsViewingMode(true);
  };

  // Navigation handlers
  const goToPrevious = () => {
    // Navigate to older entries (right arrow)
    if (currentEntryIndex === -1 && filteredEntries.length > 0) {
      // From "New" state, load the most recent entry
      console.debug('Loading most recent entry from New state');
      setCurrentEntryIndex(0);
      loadJournalEntry(filteredEntries[0]);
    } else if (currentEntryIndex < filteredEntries.length - 1) {
      const newIndex = currentEntryIndex + 1;
      console.debug('Navigating to older entry:', newIndex);
      setCurrentEntryIndex(newIndex);
      loadJournalEntry(filteredEntries[newIndex]);
    }
  };

  const goToNext = () => {
    // Navigate to newer entries (left arrow)
    if (currentEntryIndex > 0) {
      const newIndex = currentEntryIndex - 1;
      console.debug('Navigating to newer entry:', newIndex);
      setCurrentEntryIndex(newIndex);
      loadJournalEntry(filteredEntries[newIndex]);
    }
  };

  const createNewEntry = () => {
    setCurrentEntryIndex(-1);
    setCurrentJournalEntryId(null);
    setIsViewingMode(false);
    setEntryDate(new Date());
    setDescription("");
    // Generate new draft ID for fresh attachment uploads
    setDraftId(crypto.randomUUID());
    setExpenseLines([{ id: crypto.randomUUID(), line_type: 'expense', account_id: "", account_display: "", debit: "", credit: "", memo: "" }]);
    setJobCostLines([{ id: crypto.randomUUID(), line_type: 'job_cost', cost_code_id: "", cost_code_display: "", debit: "", credit: "", memo: "" }]);
  };

  // Initialize only once: load most recent entry on first mount
  useEffect(() => {
    if (hasInitializedRef.current) return;
    if (!isLoading) {
      if (filteredEntries.length > 0) {
        console.debug('Initial load: loading most recent entry');
        setCurrentEntryIndex(0);
        loadJournalEntry(filteredEntries[0]);
      }
      hasInitializedRef.current = true;
    }
  }, [isLoading, filteredEntries.length]);

  // Keep currently viewed entry in sync by id without breaking "New" state
  useEffect(() => {
    if (isLoading) return;
    if (!isViewingMode) return;
    if (!currentJournalEntryId) return;

    const idx = filteredEntries.findIndex((e: any) => e.id === currentJournalEntryId);
    if (idx !== -1 && idx !== currentEntryIndex) {
      console.debug('Syncing viewed entry to index:', idx);
      setCurrentEntryIndex(idx);
      loadJournalEntry(filteredEntries[idx]);
    }
  }, [filteredEntries, isLoading, isViewingMode, currentJournalEntryId, currentEntryIndex]);

  // Reset to "new" mode when journal-entry tab becomes active
  useEffect(() => {
    if (parentActiveTab === 'journal-entry') {
      console.debug('Journal Entry tab activated, resetting to new entry mode');
      createNewEntry();
    }
  }, [parentActiveTab]);

  const handleDelete = async () => {
    if (!currentJournalEntryId) return;
    
    await deleteManualJournalEntry.mutateAsync(currentJournalEntryId);
    
    // After successful deletion, reset to new entry mode
    createNewEntry();
  };

  const isSavingRef = useRef(false);

  const handleSubmit = async (mode: 'close' | 'new' | 'stay' = 'new') => {
    // Prevent duplicate inserts from rapid/double clicks
    if (isSavingRef.current) {
      console.warn('Save already in progress, ignoring duplicate submit');
      return;
    }
    // Check for missing selections before submitting (safety check, button should be disabled)
    if (totals.missingSelections > 0) {
      console.warn('Cannot submit: Missing selections for lines with amounts');
      return;
    }
    isSavingRef.current = true;
    try {


    const allLines = [...expenseLines, ...jobCostLines];
    const journalLines = allLines
      .filter(line => hasAmount(line) && hasRequiredSelection(line))
      .map((line, index) => ({
        line_number: index + 1,
        line_type: line.line_type,
        account_id: line.line_type === 'expense' ? line.account_id : undefined,
        project_id: projectId || undefined,
        cost_code_id: line.line_type === 'job_cost' ? line.cost_code_id : undefined,
        lot_id: line.line_type === 'job_cost' ? line.lot_id : undefined,
        debit: parseFloat(parseFormattedNumber(line.debit)) || 0,
        credit: parseFloat(parseFormattedNumber(line.credit)) || 0,
        memo: line.memo || undefined,
      }));

    console.debug('Submitting journal entry with lines:', journalLines);

    if (currentJournalEntryId) {
      // Updating existing entry
      await updateManualJournalEntry.mutateAsync({
        journal_entry_id: currentJournalEntryId,
        entry_date: entryDate,
        description: description || undefined,
        lines: journalLines,
        project_id: projectId,
      });
    } else {
      // Creating new entry
      const newEntry = await createManualJournalEntry.mutateAsync({
        entry_date: entryDate,
        description: description || undefined,
        lines: journalLines,
        project_id: projectId,
      });

      // Finalize pending attachments (link draft uploads to the new entry)
      if (newEntry?.id) {
        await finalizePendingAttachments(newEntry.id);
      }

      // Latch onto the newly created entry so a second save updates it
      // instead of inserting another duplicate entry.
      if (mode === 'stay' && newEntry?.id) {
        setCurrentJournalEntryId(newEntry.id);
        setViewedEntryId(newEntry.id);
        setIsViewingMode(true);
      }
    }

    // Handle navigation based on mode
    if (mode === 'new') {
      createNewEntry();
    } else if (mode === 'close') {
      createNewEntry();
    }
    // 'stay' mode: just show success toast, don't navigate or clear
    } finally {
      isSavingRef.current = false;
    }
  };


  const isValid = totals.isBalanced && totals.missingSelections === 0;

  return (
    <TooltipProvider>
      <Card>
      <CardContent className="space-y-6 pt-6">
        {/* Header with Navigation - Matching Credit Cards */}
        <div className="flex items-center justify-between border-b pb-4 mb-6">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl font-bold">JOURNAL ENTRY</h1>
            {isTransactionLocked && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-md">
                <Lock className="h-4 w-4 text-red-600" />
                <span className="text-sm font-medium text-amber-700">
                  {hasReconciledLines ? 'Reconciled' : 'Period Closed'}
                </span>
              </div>
            )}
          </div>
          
            <div className="flex items-center gap-4">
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
                  onClick={createNewEntry}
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
                    disabled={(currentEntryIndex >= filteredEntries.length - 1 && currentEntryIndex !== -1) || filteredEntries.length === 0}
                    className="h-10 w-10 p-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Older entry</p>
                </TooltipContent>
              </Tooltip>
              
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    onClick={goToNext} 
                    size="sm" 
                    variant="outline" 
                    disabled={currentEntryIndex <= 0 || filteredEntries.length === 0}
                    className="h-10 w-10 p-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Newer entry</p>
                </TooltipContent>
              </Tooltip>
              
              {currentJournalEntryId && isViewingMode && !isDateLocked(entryDate.toISOString().split('T')[0]) ? (
                <DeleteButton
                  onDelete={handleDelete}
                  title="Delete Journal Entry"
                  description={`Are you sure you want to delete this journal entry${description ? ` "${description}"` : ''}? This will permanently delete the entry and all associated lines. This action cannot be undone.`}
                  size="sm"
                  variant="destructive"
                  isLoading={deleteManualJournalEntry.isPending}
                  className="h-10 w-10"
                />
              ) : currentJournalEntryId && isViewingMode && isDateLocked(entryDate.toISOString().split('T')[0]) ? (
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
                    date={entryDate} 
                    onDateChange={setEntryDate}
                  />
                </div>
          </div>
        </div>

        {/* Main Form Fields - Matching Make Deposits Layout */}
        <div className="grid grid-cols-12 gap-2 p-3 !w-full">
          <div className="col-span-8">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              placeholder="Entry description (optional)"
              value={description}
              onChange={(e) => !isTransactionLocked && setDescription(e.target.value)}
              className="h-10"
              readOnly={isTransactionLocked}
            />
          </div>

          <div className="col-span-2">
            <Label htmlFor="journalEntryNumber">Journal Entry #</Label>
            <Input
              id="journalEntryNumber"
              value={isViewingMode ? (filteredEntries.length - currentEntryIndex).toString() : (filteredEntries.length + 1).toString()}
              readOnly
              className="h-10 bg-muted"
            />
          </div>

          <div className="col-span-2 min-w-0">
            <Label>Attachments</Label>
            <JournalEntryAttachmentUpload
              attachments={attachments.map(a => ({
                id: a.id,
                file_name: a.file_name,
                file_path: a.file_path,
                file_size: a.file_size,
                content_type: a.content_type || '',
              }))}
              onAttachmentsChange={(newAttachments) => {
                // Handle file uploads through the hook
                // This is called when files are selected in the component
              }}
              journalEntryId={currentJournalEntryId || undefined}
              disabled={isTransactionLocked || isUploading}
              onFilesSelected={uploadFiles}
              onFileDelete={deleteFile}
            />
          </div>
        </div>

        {/* Tabs Section */}
        <div className="space-y-4">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'job_cost' | 'expense')}>
            <div className="grid grid-cols-12 gap-2 p-3">
              <div className="col-span-3">
                <TabsList className="grid grid-cols-2 w-auto">
                  <TabsTrigger value="job_cost">Job Cost</TabsTrigger>
                  <TabsTrigger value="expense">Chart of Accounts</TabsTrigger>
                </TabsList>
              </div>
            </div>

            {/* Job Cost Tab */}
            <TabsContent value="job_cost" className="space-y-4 mt-4">

              <div className="border rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left p-3 pr-0 font-medium" style={{ width: showAddressColumn ? '340px' : '400px' }}>Cost Code</th>
                        <th className="text-left p-3 pr-0 font-medium" style={{ width: '120px' }}>Debit</th>
                        <th className="text-left p-3 pr-0 font-medium" style={{ width: '120px' }}>Credit</th>
                        <th className="text-left p-3 pr-0 font-medium">Memo</th>
                        {showAddressColumn && <th className="text-left p-3 font-medium" style={{ width: '150px' }}>Address</th>}
                        {showAddressColumn && <th className="text-center p-3 font-medium w-12"></th>}
                        <th className="text-center p-3 font-medium w-12">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobCostLines.map((line, index) => (
                        <tr key={line.id} className={index % 2 === 0 ? "bg-background" : "bg-muted/30"}>
                          <td className="p-3 pr-0">
                            <CostCodeSearchInput
                              value={line.cost_code_display || ""}
                              onChange={(value) => updateJobCostLine(line.id, "cost_code_display", value)}
                              onCostCodeSelect={(costCode) => {
                                updateJobCostLineFields(line.id, {
                                  cost_code_id: costCode.id,
                                  cost_code_display: `${costCode.code} - ${costCode.name}`
                                });
                                console.debug('Cost code selected:', { id: costCode.id, display: `${costCode.code} - ${costCode.name}` });
                              }}
                              placeholder="Select cost code"
                              className="w-full"
                            />
                          </td>
                          <td className="p-3 pr-0">
                            <Input
                              type="text"
                              placeholder="0.00"
                              value={line.debit || ""}
                              onChange={(e) => {
                                const value = parseFormattedNumber(e.target.value);
                                if (value === "" || /^\d*\.?\d{0,2}$/.test(value)) {
                                  updateJobCostLine(line.id, "debit", value);
                                }
                              }}
                              onBlur={(e) => {
                                if (e.target.value && !isNaN(parseFloat(parseFormattedNumber(e.target.value)))) {
                                  updateJobCostLine(line.id, "debit", parseFormattedNumber(e.target.value));
                                }
                              }}
                              className="text-right"
                            />
                          </td>
                          <td className="p-3 pr-0">
                            <Input
                              type="text"
                              placeholder="0.00"
                              value={line.credit || ""}
                              onChange={(e) => {
                                const value = parseFormattedNumber(e.target.value);
                                if (value === "" || /^\d*\.?\d{0,2}$/.test(value)) {
                                  updateJobCostLine(line.id, "credit", value);
                                }
                              }}
                              onBlur={(e) => {
                                if (e.target.value && !isNaN(parseFloat(parseFormattedNumber(e.target.value)))) {
                                  updateJobCostLine(line.id, "credit", parseFormattedNumber(e.target.value));
                                }
                              }}
                              className="text-right"
                            />
                          </td>
                          <td className="p-3 pr-0">
                            <Input
                              placeholder="Line memo (optional)"
                              value={line.memo}
                              onChange={(e) => updateJobCostLine(line.id, "memo", e.target.value)}
                            />
                          </td>
                          {showAddressColumn && (
                            <td className="p-3">
                              <Select
                                value={line.lot_id || ""}
                                onValueChange={(value) => updateJobCostLineFields(line.id, { lot_id: value })}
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
                            </td>
                          )}
                          {showAddressColumn && (
                            <td className="py-3 px-2 text-center">
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span>
                                      <LotSplitButton lots={lots} total={(parseFloat(line.debit) || 0) || (parseFloat(line.credit) || 0)}
                                        selectedLotIds={line.lot_id ? [line.lot_id] : []}
                                        onSplit={(selected, amounts) => splitJobCostLineEvenly(line.id, selected, amounts)} />
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Split evenly across selected lots</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            </td>
                          )}
                          <td className="py-3 pl-2 pr-3">
                            <div className="flex justify-center items-center gap-1">
                              <Button
                                onClick={() => removeJobCostLine(line.id)}
                                size="sm"
                                variant="destructive"
                                disabled={jobCostLines.length === 1}
                                className="h-10 w-10 p-0"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                onClick={addJobCostLine}
                                size="sm"
                                variant="outline"
                                className="h-10 w-10 p-0"
                              >
                                +
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>

            {/* Expense Tab */}
            <TabsContent value="expense" className="space-y-4 mt-4">
              <div className="border rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left p-3 font-medium" style={{ width: '400px' }}>Account</th>
                        <th className="text-left p-3 font-medium" style={{ width: '120px' }}>Debit</th>
                        <th className="text-left p-3 font-medium" style={{ width: '120px' }}>Credit</th>
                        <th className="text-left p-3 font-medium">Memo</th>
                        <th className="text-center p-3 font-medium w-12">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenseLines.map((line, index) => (
                        <tr key={line.id} className={index % 2 === 0 ? "bg-background" : "bg-muted/30"}>
                          <td className="p-3">
                            <AccountSearchInput
                              value={line.account_display || ""}
                              onChange={(value) => updateExpenseLine(line.id, "account_display", value)}
                              onAccountSelect={(account) => {
                                const display = `${account.code} - ${resolveAccountName(account, accountNameOverrides ?? null)}`;
                                updateExpenseLineFields(line.id, {
                                  account_id: account.id,
                                  account_display: display
                                });
                                console.debug('Account selected:', { id: account.id, display });
                              }}
                              placeholder="Select account"
                              projectId={projectId}
                              className="w-full"
                            />
                          </td>
                          <td className="p-3">
                            <Input
                              type="text"
                              placeholder="0.00"
                              value={line.debit || ""}
                              onChange={(e) => {
                                const value = parseFormattedNumber(e.target.value);
                                if (value === "" || /^\d*\.?\d{0,2}$/.test(value)) {
                                  updateExpenseLine(line.id, "debit", value);
                                }
                              }}
                              onBlur={(e) => {
                                if (e.target.value && !isNaN(parseFloat(parseFormattedNumber(e.target.value)))) {
                                  updateExpenseLine(line.id, "debit", parseFormattedNumber(e.target.value));
                                }
                              }}
                              className="text-right"
                            />
                          </td>
                          <td className="p-3">
                            <Input
                              type="text"
                              placeholder="0.00"
                              value={line.credit || ""}
                              onChange={(e) => {
                                const value = parseFormattedNumber(e.target.value);
                                if (value === "" || /^\d*\.?\d{0,2}$/.test(value)) {
                                  updateExpenseLine(line.id, "credit", value);
                                }
                              }}
                              onBlur={(e) => {
                                if (e.target.value && !isNaN(parseFloat(parseFormattedNumber(e.target.value)))) {
                                  updateExpenseLine(line.id, "credit", parseFormattedNumber(e.target.value));
                                }
                              }}
                              className="text-right"
                            />
                          </td>
                          <td className="p-3 pr-0">
                            <Input
                              placeholder="Line memo (optional)"
                              value={line.memo}
                              onChange={(e) => updateExpenseLine(line.id, "memo", e.target.value)}
                            />
                          </td>
                  <td className="py-3 pl-2 pr-3">
                    <div className="flex justify-center items-center gap-1">
                      <Button
                        onClick={() => removeExpenseLine(line.id)}
                        size="sm"
                        variant="destructive"
                        disabled={expenseLines.length === 1}
                        className="h-10 w-10 p-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        onClick={addExpenseLine}
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 p-0"
                      >
                        +
                      </Button>
                    </div>
                  </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {/* Consolidated Footer - Totals and Action Buttons */}
          <div className="p-3 bg-muted border rounded-lg">
            <div className="flex justify-between items-center">
              {/* Left side: Totals with balance indicator */}
              <div className="flex items-center gap-4">
                <div className="text-base font-semibold">
                  Debits: ${formatNumber(totals.totalDebits)} | Credits: ${formatNumber(totals.totalCredits)}
                </div>
                {totals.isBalanced && totals.missingSelections === 0 ? (
                  <div className="flex items-center gap-1 text-green-600">
                    <CheckCircle className="h-4 w-4" />
                    <span className="text-sm font-medium">Balanced</span>
                  </div>
                ) : totals.missingSelections > 0 ? (
                  <div className="flex items-center gap-1 text-orange-600">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-sm font-medium">
                      Missing {totals.missingSelections} selection{totals.missingSelections > 1 ? 's' : ''}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-sm font-medium">
                      Diff: ${formatNumber(Math.abs(totals.difference))}
                    </span>
                  </div>
                )}
              </div>
              
              {/* Right side: Action buttons (or locked message) */}
              {isTransactionLocked ? (
                <div className="flex items-center gap-2 text-amber-700">
                  <Lock className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-medium">This entry cannot be edited</span>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={createNewEntry} size="sm" className="h-10">
                    Clear
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => handleSubmit('new')}
                    disabled={!isValid || createManualJournalEntry.isPending || updateManualJournalEntry.isPending}
                  >
                    {createManualJournalEntry.isPending || updateManualJournalEntry.isPending ? "Saving..." : "Save & New"}
                  </Button>
                  <Button
                    size="sm"
                    className="h-10"
                    onClick={() => handleSubmit('close')}
                    disabled={!isValid || createManualJournalEntry.isPending || updateManualJournalEntry.isPending}
                  >
                    {createManualJournalEntry.isPending || updateManualJournalEntry.isPending ? "Saving..." : "Save & Close"}
                  </Button>
                  <Button
                    size="sm"
                    className="h-10"
                    onClick={() => handleSubmit('stay')}
                    disabled={!isValid || createManualJournalEntry.isPending || updateManualJournalEntry.isPending}
                  >
                    {createManualJournalEntry.isPending || updateManualJournalEntry.isPending ? "Saving..." : "Save Entry"}
                  </Button>
                </div>
              )}
            </div>
          </div>

        </div>
      </CardContent>
    </Card>

    <JournalEntrySearchDialog
      open={searchDialogOpen}
      onOpenChange={setSearchDialogOpen}
      entries={filteredEntries}
      onSelectEntry={(entry) => {
        const entryIndex = filteredEntries.findIndex(e => e.id === entry.id);
        setCurrentEntryIndex(entryIndex);
        loadJournalEntry(entry);
        setSearchDialogOpen(false);
      }}
      onDeleteEntry={(entry) => {
        deleteManualJournalEntry.mutate(entry.id, {
          onSuccess: () => {
            setSearchDialogOpen(false);
          }
        });
      }}
      isDateLocked={isDateLocked}
      projectId={projectId}
    />
    </TooltipProvider>
  );
};
