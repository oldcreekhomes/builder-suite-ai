import { jobCostLinesMissingLot, missingLotMessage } from '@/lib/billLotRequired';
import { fixSplitLineAmounts } from "@/lib/billLineMath";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { JobSearchInput } from "@/components/JobSearchInput";
import { format, addDays } from "date-fns";
import { CalendarIcon, Plus, Trash2, StickyNote, Divide } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { AccountSearchInput } from "@/components/AccountSearchInput";
import { useBills, BillData, BillLineData } from "@/hooks/useBills";
import { toast } from "@/hooks/use-toast";
import { BillAttachmentUpload, BillAttachment as BillPDFAttachment } from "@/components/BillAttachmentUpload";
import { supabase } from "@/integrations/supabase/client";
import { BillNotesDialog } from "./BillNotesDialog";
import { useQuery } from "@tanstack/react-query";
import { useLots } from "@/hooks/useLots";
import { useReferenceNumberValidation } from "@/hooks/useReferenceNumberValidation";
import { POSelectionDropdown, useShouldShowPOSelection } from "./POSelectionDropdown";
import { sanitizePoId } from "@/utils/poSentinelUtils";
import { useVendorPurchaseOrders } from "@/hooks/useVendorPurchaseOrders";
import { getBestPOLineMatch, POLineCandidate } from "@/utils/poLineMatching";
import { getEffectiveOwnerId } from "@/lib/getEffectiveOwnerId";

// Normalize terms from any format to standardized dropdown values
function normalizeTermsForUI(terms: string | null | undefined): string {
  if (!terms) return 'net-30';
  
  // Already in correct format
  if (['net-15', 'net-30', 'net-60', 'due-on-receipt', 'paid-at-purchase'].includes(terms)) {
    return terms;
  }
  
  // Try to normalize
  const normalized = terms.toLowerCase().trim();
  if (normalized.includes('15')) return 'net-15';
  if (normalized.includes('60')) return 'net-60';
  if (normalized.includes('receipt') || normalized.includes('cod')) return 'due-on-receipt';
  
  // Default to net-30
  return 'net-30';
}

interface ExpenseRow {
  id: string;
  account: string;
  accountId?: string;
  project: string;
  projectId?: string;
  lotId?: string;
  purchaseOrderId?: string;
  purchaseOrderLineId?: string;
  quantity: string;
  amount: string;
  memo: string;
  poConfidence?: number;
}

export function ManualBillEntry() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [billDate, setBillDate] = useState<Date>(new Date());
  const [billDueDate, setBillDueDate] = useState<Date>();
  // Split vendor into UUID (for queries/saving) and display name (for UI)
  const [vendorId, setVendorId] = useState<string>("");
  const [vendorName, setVendorName] = useState<string>("");
  const [terms, setTerms] = useState<string>("net-30");
  const [jobCostRows, setJobCostRows] = useState<ExpenseRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "", amount: "", memo: "" }
  ]);
  const [expenseRows, setExpenseRows] = useState<ExpenseRow[]>([
    { id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "", amount: "", memo: "" }
  ]);
  const [savedBillId, setSavedBillId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<BillPDFAttachment[]>([]);
  const [internalNotes, setInternalNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  
  const { createBill } = useBills();
  const { lots } = useLots(projectId);
  const showAddressColumn = lots.length > 1;
  // Addresses belong only to job-cost lines; account lines never carry or split by an address.
  const showAccountAddressColumn = false;
  const { checkDuplicate } = useReferenceNumberValidation();
  // Use vendorId (UUID) for PO selection logic
  const showPOSelection = useShouldShowPOSelection(projectId, vendorId);
  
  // Fetch vendor POs for auto-selection when cost code changes
  const { data: vendorPOs } = useVendorPurchaseOrders(projectId, vendorId);

  // Use separate cache key to avoid collision with full table data
  const { data: companies } = useQuery({
    queryKey: ['companies-dropdown'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('companies')
        .select('id, company_name')
        .is('archived_at', null);
      if (error) throw error;
      return data;
    }
  });

  // Calculate due date when bill date or terms change
  useEffect(() => {
    if (billDate && terms) {
      let daysToAdd = 0;
      switch (terms) {
        case "net-15":
          daysToAdd = 15;
          break;
        case "net-30":
          daysToAdd = 30;
          break;
        case "net-60":
          daysToAdd = 60;
          break;
        case "paid-at-purchase":
        case "due-on-receipt":
          daysToAdd = 0;
          break;
        default:
          daysToAdd = 30;
      }
      setBillDueDate(addDays(billDate, daysToAdd));
    }
  }, [billDate, terms]);

  // Set initial due date
  useEffect(() => {
    const today = new Date();
    setBillDueDate(addDays(today, 30));
  }, []);

  // Auto-populate terms when vendor is selected
  useEffect(() => {
    const fetchVendorTerms = async () => {
      if (!vendorId) return;
      
      const { data: company } = await supabase
        .from('companies')
        .select('terms')
        .eq('id', vendorId)
        .single();
      
      if (company?.terms) {
        setTerms(normalizeTermsForUI(company.terms));
      }
    };
    
    fetchVendorTerms();
  }, [vendorId]);

  // Fallback: fetch vendor name when vendorId is set but vendorName is empty
  // This ensures the Vendor field and PO panel stay consistent even on odd selection flows
  useEffect(() => {
    const fetchVendorName = async () => {
      if (!vendorId || vendorName) return; // Only fetch if vendorId exists and name is missing
      
      const { data: company } = await supabase
        .from('companies')
        .select('company_name')
        .eq('id', vendorId)
        .single();
      
      if (company?.company_name) {
        setVendorName(company.company_name);
      }
    };
    
    fetchVendorName();
  }, [vendorId, vendorName]);

  const addJobCostRow = () => {
    const newRow: ExpenseRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "",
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

  const updateJobCostRow = (id: string, field: keyof ExpenseRow, value: string) => {
    setJobCostRows(jobCostRows.map(row => 
      row.id === id ? { ...row, [field]: value } : row
    ));
  };

  // Build PO line candidates for smart matching
  const allPOLineCandidates: POLineCandidate[] = (vendorPOs || []).flatMap(po =>
    po.line_items.map(line => ({
      id: line.id,
      purchase_order_id: po.id,
      description: line.description,
      cost_code_id: line.cost_code_id,
      cost_code_name: line.cost_code?.name || null,
      amount: line.amount,
      remaining: line.remaining,
    }))
  );

  // Smart match a job cost row to the best PO line
  const smartMatchRow = (row: ExpenseRow, costCodeId?: string): Partial<ExpenseRow> => {
    if (allPOLineCandidates.length === 0) return {};
    const match = getBestPOLineMatch(
      row.memo || '',
      parseFloat(row.amount) || 0,
      costCodeId || row.accountId,
      allPOLineCandidates,
      30
    );
    if (match) {
      return {
        purchaseOrderId: match.poId,
        purchaseOrderLineId: match.poLineId,
        poConfidence: match.confidence,
      };
    }
    return {};
  };

  const addExpenseRow = () => {
    const newRow: ExpenseRow = {
      id: Date.now().toString(),
      account: "",
      accountId: "",
      project: "",
      projectId: projectId || "",
      quantity: "",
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

  const updateExpenseRow = (id: string, field: keyof ExpenseRow, value: string) => {
    setExpenseRows(expenseRows.map(row => 
      row.id === id ? { ...row, [field]: value } : row
    ));
  };

  // Split a row evenly across all project lots
  const splitRowEvenly = (rowId: string, rowType: 'job_cost' | 'expense') => {
    const rows = rowType === 'job_cost' ? jobCostRows : expenseRows;
    const setRows = rowType === 'job_cost' ? setJobCostRows : setExpenseRows;
    
    const rowToSplit = rows.find(r => r.id === rowId);
    if (!rowToSplit || lots.length < 2) return;
    
    const originalAmount = parseFloat(rowToSplit.amount) || 0;
    const originalQty = parseFloat(rowToSplit.quantity) || 1;
    const totalValue = originalAmount * originalQty;
    
    // Calculate per-lot amount (penny-precise with remainder on last)
    const perLotAmount = Math.floor((totalValue / lots.length) * 100) / 100;
    const remainder = Math.round((totalValue - (perLotAmount * (lots.length - 1))) * 100) / 100;
    
    // Create new rows for each lot
    const newRows: ExpenseRow[] = lots.map((lot, index) => ({
      id: `${rowId}_split_${lot.id}`,
      account: rowToSplit.account,
      accountId: rowToSplit.accountId,
      project: rowToSplit.project,
      projectId: rowToSplit.projectId,
      lotId: lot.id,
      purchaseOrderId: rowToSplit.purchaseOrderId,
      quantity: '1',
      amount: index === lots.length - 1 
        ? remainder.toFixed(2) 
        : perLotAmount.toFixed(2),
      memo: rowToSplit.memo
    }));
    
    // Replace original row with split rows
    const rowIndex = rows.findIndex(r => r.id === rowId);
    const updatedRows = [
      ...rows.slice(0, rowIndex),
      ...newRows,
      ...rows.slice(rowIndex + 1)
    ];
    
    setRows(updatedRows);
    
    toast({
      title: "Row Split",
      description: `Split $${totalValue.toFixed(2)} evenly across ${lots.length} addresses`,
    });
  };

  const resolveCostCodeIdFromText = (
    text: string, 
    costCodes: Array<{ id: string; code: string; name: string }>
  ): string => {
    const trimmed = text.trim();
    if (!trimmed) return "";
    
    const code = trimmed.includes(" - ") 
      ? trimmed.split(" - ")[0].trim()
      : trimmed.includes(" ") 
      ? trimmed.split(" ")[0].trim()
      : trimmed;
    
    const normalized = trimmed.toLowerCase();
    
    const exactMatch = costCodes.find(cc => cc.code === code);
    if (exactMatch) return exactMatch.id;
    
    const caseInsensitiveMatch = costCodes.find(
      cc => cc.code.toLowerCase() === code.toLowerCase()
    );
    if (caseInsensitiveMatch) return caseInsensitiveMatch.id;
    
    const fullMatch = costCodes.find(
      cc => `${cc.code} - ${cc.name}`.toLowerCase() === normalized ||
            `${cc.code} ${cc.name}`.toLowerCase() === normalized
    );
    if (fullMatch) return fullMatch.id;
    
    return "";
  };

  const handleSave = async (mode: 'close' | 'new' | 'stay') => {
    if (isSubmitting) {
      console.log('Already submitting, ignoring duplicate request');
      return;
    }

    if (!vendorId) {
      toast({
        title: "Validation Error",
        description: "Please select a vendor",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    if (!projectId) {
      toast({
        title: "Validation Error",
        description: "Bills must be associated with a project. Please navigate to a specific project to enter bills.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(true);

    // Check for duplicate reference number (per-vendor uniqueness)
    const referenceNumber = (document.getElementById('refNo') as HTMLInputElement)?.value || "";
    if (referenceNumber.trim()) {
      const { isDuplicate, existingBill } = await checkDuplicate(referenceNumber, vendorId);
      if (isDuplicate && existingBill) {
        toast({
          title: "Duplicate Invoice Number",
          description: `Invoice #${referenceNumber} already exists for this vendor on project ${existingBill.projectName} (dated ${existingBill.billDate}).`,
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }
    }

    // Tenant-scope: resolve effective owner (own id for owners,
    // home_builder_id for any confirmed company member regardless of role).
    const effectiveOwnerId = await getEffectiveOwnerId();

    const { data: allCostCodes } = await supabase
      .from('cost_codes')
      .select('id, code, name')
      .eq('owner_id', effectiveOwnerId);

    const resolvedJobRows = jobCostRows.map(row => {
      if ((parseFloat(row.amount) || 0) > 0 && !row.accountId && row.account?.trim() && allCostCodes) {
        const id = resolveCostCodeIdFromText(row.account, allCostCodes);
        return id ? { ...row, accountId: id } : row;
      }
      return row;
    });

    setJobCostRows(resolvedJobRows);

    const invalidJobCostRows = resolvedJobRows.filter(row => 
      parseFloat(row.amount) > 0 && !row.accountId
    );
    
    if (invalidJobCostRows.length > 0) {
      toast({
        title: "Validation Error",
        description: "All job cost items must have a cost code selected. Please select a cost code from the dropdown.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }


    {
      const missingLot = jobCostLinesMissingLot(resolvedJobRows, lots.length);
      if (missingLot.length > 0) {
        toast({ title: "Lot required", description: missingLotMessage(missingLot), variant: "destructive" });
        setIsSubmitting(false);
        return;
      }
    }

    // Auto-resolve account IDs for expense rows (similar to cost code resolution)
    const { data: allAccounts } = await supabase
      .from('accounts')
      .select('id, code, name');

    const resolvedExpenseRows = expenseRows.map(row => {
      if ((parseFloat(row.amount) || 0) > 0 && !row.accountId && row.account?.trim() && allAccounts) {
        const trimmed = row.account.trim();
        const code = trimmed.includes(" - ") 
          ? trimmed.split(" - ")[0].trim()
          : trimmed.includes(" ") 
          ? trimmed.split(" ")[0].trim()
          : trimmed;
        
        const normalized = trimmed.toLowerCase();
        
        // Try exact match by code
        const exactMatch = allAccounts.find(acc => acc.code === code);
        if (exactMatch) return { ...row, accountId: exactMatch.id };
        
        // Try case-insensitive code match
        const caseInsensitiveMatch = allAccounts.find(
          acc => acc.code.toLowerCase() === code.toLowerCase()
        );
        if (caseInsensitiveMatch) return { ...row, accountId: caseInsensitiveMatch.id };
        
        // Try full text match
        const fullMatch = allAccounts.find(
          acc => `${acc.code} - ${acc.name}`.toLowerCase() === normalized ||
                 `${acc.code} ${acc.name}`.toLowerCase() === normalized
        );
        if (fullMatch) return { ...row, accountId: fullMatch.id };
      }
      return row;
    });

    setExpenseRows(resolvedExpenseRows);

    const invalidExpenseRows = resolvedExpenseRows.filter(row => 
      parseFloat(row.amount) > 0 && !row.accountId
    );
    
    if (invalidExpenseRows.length > 0) {
      toast({
        title: "Validation Error",
        description: "All expense items must have an account selected. Please select an account from the dropdown.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    // Auto-assign single lot ID for single-lot projects
    const singleLotId = lots.length === 1 ? lots[0]?.id : undefined;

    const billLines: BillLineData[] = fixSplitLineAmounts([
      ...resolvedJobRows
        .filter(row => row.accountId || row.amount)
        .map(row => ({
          line_type: 'job_cost' as const,
          cost_code_id: row.accountId || undefined,
          project_id: row.projectId || projectId || undefined,
          lot_id: row.lotId || singleLotId || undefined,
          purchase_order_id: sanitizePoId(row.purchaseOrderId),
          purchase_order_line_id: sanitizePoId(row.purchaseOrderLineId),
          quantity: parseFloat(row.quantity) || 1,
          unit_cost: parseFloat(row.amount) || 0,
          amount: (parseFloat(row.quantity) || 1) * (parseFloat(row.amount) || 0),
          memo: row.memo || undefined
        })),
      ...resolvedExpenseRows
        .filter(row => row.accountId || row.amount)
        .map(row => ({
          line_type: 'expense' as const,
          account_id: row.accountId || undefined,
          project_id: row.projectId || projectId || undefined,
          lot_id: undefined,
          purchase_order_id: sanitizePoId(row.purchaseOrderId),
          purchase_order_line_id: sanitizePoId(row.purchaseOrderLineId),
          quantity: parseFloat(row.quantity) || 1,
          unit_cost: parseFloat(row.amount) || 0,
          amount: (parseFloat(row.quantity) || 1) * (parseFloat(row.amount) || 0),
          memo: row.memo || undefined
        }))
    ] as any[]) as BillLineData[];

    if (billLines.length === 0) {
      toast({
        title: "Validation Error",
        description: "Please add at least one line item",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    let derivedProjectId = projectId;
    if (!projectId) {
      const lineProjectIds = billLines.map(line => line.project_id).filter(Boolean);
      if (lineProjectIds.length > 0 && lineProjectIds.every(id => id === lineProjectIds[0])) {
        derivedProjectId = lineProjectIds[0];
      }
    }

    if (!derivedProjectId) {
      toast({
        title: "Validation Error",
        description: "Bills must be associated with a project.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    const billData: BillData = {
      vendor_id: vendorId,
      project_id: derivedProjectId,
      bill_date: billDate.toISOString().split('T')[0],
      due_date: billDueDate?.toISOString().split('T')[0],
      terms,
      reference_number: (document.getElementById('refNo') as HTMLInputElement)?.value || undefined,
      notes: internalNotes || undefined
    };

    try {
      const bill = await createBill.mutateAsync({ billData, billLines });
      setSavedBillId(bill.id);

      if (vendorId && terms) {
        await supabase
          .from('companies')
          .update({ terms })
          .eq('id', vendorId);
      }

      if (attachments.length > 0) {
        for (const attachment of attachments) {
          if (attachment.id) continue;

          try {
            const timestamp = Date.now();
            const sanitizedName = attachment.file_name
              .replace(/\s+/g, '_')
              .replace(/[^\w.-]/g, '_')
              .replace(/_+/g, '_');
            const fileName = `${timestamp}_${sanitizedName}`;
            const filePath = `${bill.id}/${fileName}`;

            const { error: uploadError } = await supabase.storage
              .from('bill-attachments')
              .upload(filePath, attachment.file!);

            if (uploadError) {
              console.error('Upload error:', uploadError);
              continue;
            }

            await supabase
              .from('bill_attachments')
              .insert({
                bill_id: bill.id,
                file_name: attachment.file_name,
                file_path: filePath,
                file_size: attachment.file_size,
                content_type: attachment.content_type,
                uploaded_by: (await supabase.auth.getUser()).data.user?.id
              });
          } catch (error) {
            console.error('Error uploading attachment:', error);
          }
        }
      }

      toast({
        title: "Bill Saved",
        description: "Bill has been saved as draft",
      });
      
      if (mode === 'new') {
        handleClear();
      } else if (mode === 'close') {
        navigate(projectId ? `/project/${projectId}/accounting` : '/accounting');
      }
      // 'stay' mode: just show success toast, don't navigate or clear
    } catch (error) {
      console.error('Error saving bill:', error);
      toast({
        title: "Error",
        description: "Failed to save bill. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = () => {
    setBillDate(new Date());
    setBillDueDate(undefined);
    setVendorId("");
    setVendorName("");
    setTerms("net-30");
    setJobCostRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "", amount: "", memo: "" }]);
    setExpenseRows([{ id: "1", account: "", accountId: "", project: "", projectId: projectId || "", quantity: "", amount: "", memo: "" }]);
    setSavedBillId(null);
    setAttachments([]);
    setInternalNotes("");
    setIsSubmitting(false);
    
    const refNoInput = document.getElementById('refNo') as HTMLInputElement;
    if (refNoInput) refNoInput.value = '';
  };

  return (
    <Card>
      <CardContent className="space-y-6 pt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="vendor">Vendor</Label>
            <VendorSearchInput
              value={vendorId}
              displayValue={vendorName}
              onChange={(newVendorId) => {
                setVendorId(newVendorId);
              }}
              onCompanySelect={(company) => {
                setVendorName(company.company_name);
              }}
              placeholder="Search vendors..."
              className="w-full h-10"
            />
          </div>

          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !billDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {billDate ? format(billDate, "MM/dd/yyyy") : "Select date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={billDate}
                  onSelect={setBillDate}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label htmlFor="refNo">Reference No.</Label>
            <Input id="refNo" placeholder="Enter reference number" />
          </div>
        </div>


        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 space-y-2">
            <Label>Bill Due Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !billDueDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {billDueDate ? format(billDueDate, "MM/dd/yyyy") : "Select due date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={billDueDate}
                  onSelect={setBillDueDate}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="md:col-span-4 space-y-2">
            <Label htmlFor="terms">Terms</Label>
            <Select value={terms} onValueChange={setTerms}>
              <SelectTrigger>
                <SelectValue placeholder="Select terms" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="net-15">Net 15</SelectItem>
                <SelectItem value="net-30">Net 30</SelectItem>
                <SelectItem value="net-60">Net 60</SelectItem>
                <SelectItem value="due-on-receipt">On Receipt</SelectItem>
                <SelectItem value="paid-at-purchase">Paid at Purchase</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-2 space-y-2">
            <BillAttachmentUpload 
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              billId={savedBillId || undefined}
              disabled={isSubmitting}
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <Label>Internal Notes</Label>
            <Button
              type="button"
              variant="outline"
              className="w-full h-10"
              onClick={() => setNotesDialogOpen(true)}
              disabled={isSubmitting}
            >
              {internalNotes.trim() ? (
                <>
                  <StickyNote className="h-4 w-4 mr-2 text-yellow-600" />
                  View Notes
                </>
              ) : (
                "Add Internal Notes"
              )}
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-medium">Expenses</h3>
          
          <Tabs defaultValue="job-cost" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="job-cost">Job Cost</TabsTrigger>
              <TabsTrigger value="expense">Expense</TabsTrigger>
            </TabsList>
            
            <TabsContent value="job-cost" className="space-y-4">
              <div className="flex items-center justify-between">
                <Button onClick={addJobCostRow} size="sm" variant="outline">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Row
                </Button>
              </div>

                <div className="border rounded-lg overflow-hidden w-full">
                  <div className={cn(
                    "grid gap-2 p-3 bg-muted font-medium text-sm w-full", 
                    showAddressColumn ? "grid-cols-25" : "grid-cols-20"
                  )}>
                  <div className="col-span-5">Cost Code</div>
                  <div className="col-span-5">Description</div>
                  <div className="col-span-2">Quantity</div>
                  <div className="col-span-2">Cost</div>
                  <div className="col-span-2">Total</div>
                  {showAddressColumn && <div className="col-span-3">Address</div>}
                  <div className={showAddressColumn ? "col-span-4" : "col-span-3"}>Purchase Order</div>
                  {showAddressColumn && <div className="col-span-1"></div>}
                  <div className="col-span-1 text-right">Action</div>
                </div>

                {jobCostRows.map((row) => (
                  <div key={row.id} className={cn(
                    "grid gap-2 p-3 border-t w-full", 
                    showAddressColumn ? "grid-cols-25" : "grid-cols-20"
                  )}>
                    <div className="col-span-5">
                      <CostCodeSearchInput
                        vendorId={vendorId}
                        value={row.account}
                        onChange={(value) => updateJobCostRow(row.id, 'account', value)}
                        onCostCodeSelect={(costCode) => {
                          const updatedRow = { ...row, accountId: costCode.id, account: `${costCode.code} - ${costCode.name}` };
                          const poMatch = smartMatchRow(updatedRow, costCode.id);
                          setJobCostRows(prev => prev.map(r => 
                            r.id === row.id 
                              ? { ...r, accountId: costCode.id, account: `${costCode.code} - ${costCode.name}`, ...poMatch }
                              : r
                          ));
                        }}
                        placeholder="Cost Code"
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-5">
                      <Input
                        placeholder="Description"
                        value={row.memo}
                        onChange={(e) => updateJobCostRow(row.id, 'memo', e.target.value)}
                        onBlur={() => {
                          // Re-run smart matching when memo changes
                          if (!row.purchaseOrderId && allPOLineCandidates.length > 0) {
                            const poMatch = smartMatchRow(row);
                            if (poMatch.purchaseOrderId) {
                              setJobCostRows(prev => prev.map(r => r.id === row.id ? { ...r, ...poMatch } : r));
                            }
                          }
                        }}
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-2">
                      <Input 
                        type="number"
                        step="0.01"
                        placeholder="1"
                        value={row.quantity}
                        onChange={(e) => updateJobCostRow(row.id, 'quantity', e.target.value)}
                        className="h-8 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                        <Input 
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={row.amount}
                          onChange={(e) => updateJobCostRow(row.id, 'amount', e.target.value)}
                          onBlur={() => {
                            if (!row.purchaseOrderId && allPOLineCandidates.length > 0) {
                              const poMatch = smartMatchRow(row);
                              if (poMatch.purchaseOrderId) {
                                setJobCostRows(prev => prev.map(r => r.id === row.id ? { ...r, ...poMatch } : r));
                              }
                            }
                          }}
                          className="h-8 pl-6 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <div className="h-8 w-full flex items-center px-2 border rounded-md bg-muted text-sm font-medium">
                        ${((parseFloat(row.quantity) || 0) * (parseFloat(row.amount) || 0)).toFixed(2)}
                      </div>
                    </div>
                    {showAddressColumn && (
                      <div className="col-span-3">
                        <Select
                          value={row.lotId || ''}
                          onValueChange={(value) => updateJobCostRow(row.id, 'lotId', value)}
                        >
                          <SelectTrigger className="h-8 w-full">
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
                    <div className={showAddressColumn ? "col-span-4" : "col-span-3"}>
                      <POSelectionDropdown
                        projectId={projectId}
                        vendorId={vendorId}
                        value={row.purchaseOrderId}
                        purchaseOrderLineId={row.purchaseOrderLineId}
                        onChange={(poId, poLineId) => {
                          setJobCostRows(prev => prev.map(r => 
                            r.id === row.id 
                              ? { ...r, purchaseOrderId: poId || '', purchaseOrderLineId: poLineId || '', poConfidence: undefined }
                              : r
                          ));
                        }}
                        costCodeId={row.accountId}
                      />
                    </div>
                    {showAddressColumn && (
                      <div className="col-span-1 flex items-center justify-center">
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
                      </div>
                    )}
                    <div className="col-span-1 flex items-center justify-end">
                      <Button
                        onClick={() => removeJobCostRow(row.id)}
                        size="sm"
                        variant="destructive"
                        disabled={jobCostRows.length === 1}
                        className="h-8 w-8 p-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}

              </div>
              
              <div className="p-3 bg-muted border rounded-lg mt-4">
                <div className="flex justify-between items-center">
                  <div className={cn(
                    "text-base font-semibold",
                    jobCostRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0) < 0 && "text-green-600"
                  )}>
                    {jobCostRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0) < 0 ? 'Bill Credit Total:' : 'Job Cost Total:'} ${jobCostRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0).toFixed(2)}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={handleClear} size="sm" className="h-10">
                      Clear
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('new')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save & New"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('close')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save & Close"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('stay')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save Entry"}
                    </Button>
                  </div>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="expense" className="space-y-4">
              <div className="flex items-center justify-between">
                <Button onClick={addExpenseRow} size="sm" variant="outline">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Row
                </Button>
              </div>

              <div className="border rounded-lg overflow-hidden w-full">
                <div className={cn(
                  "grid gap-2 p-3 bg-muted font-medium text-sm w-full", 
                  showAccountAddressColumn ? "grid-cols-25" : "grid-cols-20"
                )}>
                  <div className="col-span-5">Account</div>
                  <div className="col-span-5">Description</div>
                  <div className="col-span-2">Quantity</div>
                  <div className="col-span-2">Cost</div>
                  <div className="col-span-2">Total</div>
                  {showAccountAddressColumn && <div className="col-span-3">Address</div>}
                  <div className={showAccountAddressColumn ? "col-span-4" : "col-span-3"}>Purchase Order</div>
                  {showAccountAddressColumn && <div className="col-span-1"></div>}
                  <div className="col-span-1 text-right">Action</div>
                </div>

                {expenseRows.map((row) => (
                  <div key={row.id} className={cn(
                    "grid gap-2 p-3 border-t w-full", 
                    showAccountAddressColumn ? "grid-cols-25" : "grid-cols-20"
                  )}>
                    <div className="col-span-5">
                      <AccountSearchInput
                        value={row.account || ""}
                        onChange={(value) => updateExpenseRow(row.id, 'account', value)}
                        onAccountSelect={(account) => {
                          updateExpenseRow(row.id, 'accountId', account.id);
                          updateExpenseRow(row.id, 'account', `${account.code} - ${account.name}`);
                        }}
                        placeholder="Select account"
                        projectId={row.projectId || undefined}
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-5">
                      <Input 
                        placeholder="Description"
                        value={row.memo}
                        onChange={(e) => updateExpenseRow(row.id, 'memo', e.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-2">
                      <Input 
                        type="number"
                        step="0.01"
                        placeholder="1"
                        value={row.quantity}
                        onChange={(e) => updateExpenseRow(row.id, 'quantity', e.target.value)}
                        className="h-8 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                        <Input 
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={row.amount}
                          onChange={(e) => updateExpenseRow(row.id, 'amount', e.target.value)}
                          className="h-8 pl-6 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center">
                      <div className="h-8 w-full flex items-center px-2 border rounded-md bg-muted text-sm font-medium">
                        ${((parseFloat(row.quantity) || 0) * (parseFloat(row.amount) || 0)).toFixed(2)}
                      </div>
                    </div>
                    {showAccountAddressColumn && (
                      <div className="col-span-3">
                        <Select
                          value={row.lotId || ''}
                          onValueChange={(value) => updateExpenseRow(row.id, 'lotId', value)}
                        >
                          <SelectTrigger className="h-8 w-full">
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
                    <div className={showAccountAddressColumn ? "col-span-4" : "col-span-3"}>
                      <POSelectionDropdown
                        projectId={projectId}
                        vendorId={vendorId}
                        value={row.purchaseOrderId}
                        purchaseOrderLineId={row.purchaseOrderLineId}
                        onChange={(poId, poLineId) => {
                          updateExpenseRow(row.id, 'purchaseOrderId', poId || '');
                          updateExpenseRow(row.id, 'purchaseOrderLineId', poLineId || '');
                        }}
                      />
                    </div>
                    {showAccountAddressColumn && (
                      <div className="col-span-1 flex items-center justify-center">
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
                      </div>
                    )}
                    <div className="col-span-1 flex items-center justify-end">
                      <Button
                        onClick={() => removeExpenseRow(row.id)}
                        size="sm"
                        variant="destructive"
                        disabled={expenseRows.length === 1}
                        className="h-8 w-8 p-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}

              </div>
              
              <div className="p-3 bg-muted border rounded-lg mt-4">
                <div className="flex justify-between items-center">
                  <div className={cn(
                    "text-base font-semibold",
                    expenseRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0) < 0 && "text-green-600"
                  )}>
                    {expenseRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0) < 0 ? 'Bill Credit Total:' : 'Expense Total:'} ${expenseRows.reduce((total, row) => {
                      const q = parseFloat(row.quantity) || 0;
                      const c = parseFloat(row.amount) || 0;
                      return total + Math.round(q * c * 100) / 100;
                    }, 0).toFixed(2)}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={handleClear} size="sm" className="h-10">
                      Clear
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('new')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save & New"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('close')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save & Close"}
                    </Button>
                    <Button
                      size="sm"
                      className="h-10"
                      onClick={() => handleSave('stay')}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Saving..." : "Save Entry"}
                    </Button>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

      </CardContent>

      <BillNotesDialog
        open={notesDialogOpen}
        onOpenChange={setNotesDialogOpen}
        billInfo={{
          vendor: vendorName || 'New Bill',
          amount: [...jobCostRows, ...expenseRows].reduce((sum, row) => {
            const amount = parseFloat(row.amount) || 0;
            const qty = parseFloat(row.quantity) || 1;
            return sum + (amount * qty);
          }, 0)
        }}
        initialValue={internalNotes}
        onSave={(notes) => setInternalNotes(notes)}
      />
    </Card>
  );
}
