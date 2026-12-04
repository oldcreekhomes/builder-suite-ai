import React, { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { CalendarIcon, FileDown, ChevronDown, ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { LotSelector } from "@/components/budget/LotSelector";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { pdf } from "@react-pdf/renderer";
import { AccountsPayablePdfDocument, APAgingBill } from "./pdf/AccountsPayablePdfDocument";
import { useToast } from "@/hooks/use-toast";
import { BillFilesCell } from "@/components/bills/BillFilesCell";
import { fetchAllRows, batchedIn } from "@/lib/supabasePaginate";

interface BillAttachment {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  content_type: string;
}

interface AccountsPayableContentProps {
  projectId?: string;
  onHeaderActionChange?: (actions: React.ReactNode) => void;
  asOfDate: Date;
  onAsOfDateChange: (date: Date) => void;
}

interface BillWithVendor {
  id: string;
  bill_date: string;
  reference_number: string | null;
  due_date: string | null;
  total_amount: number;
  amount_paid: number;
  vendor: { company_name: string } | null;
  bill_lines: { lot_id: string | null; amount: number }[];
  bill_attachments: BillAttachment[];
}

export function AccountsPayableContent({ projectId, onHeaderActionChange, asOfDate, onAsOfDateChange }: AccountsPayableContentProps) {
  const { user, session, loading: authLoading } = useAuth();
  const [selectedLotId, setSelectedLotId] = useState<string | null>("__total__");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedBuckets, setExpandedBuckets] = useState<Set<string>>(new Set(['1-30', '31-60', '61-90', '>90']));
  const { toast } = useToast();

  // Fetch project address for PDF export
  const { data: projectData } = useQuery({
    queryKey: ['project-address', projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('address')
        .eq('id', projectId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!projectId,
  });

  // Fetch lot name for PDF
  const { data: lotData } = useQuery({
    queryKey: ['lot-name', selectedLotId],
    queryFn: async () => {
      if (!selectedLotId || selectedLotId === '__total__') return null;
      const { data, error } = await supabase
        .from('project_lots')
        .select('lot_name, lot_number')
        .eq('id', selectedLotId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!selectedLotId,
  });

  // Fetch outstanding bills — derived directly from the A/P general ledger,
  // matching the exact source-of-truth pattern used by the Balance Sheet
  // and the Account Detail (2010) dialog.
  const { data: billsResult, isLoading, error } = useQuery({
    queryKey: ['ap-aging-v3', projectId, selectedLotId, format(asOfDate, 'yyyy-MM-dd')],
    queryFn: async (): Promise<{ bills: BillWithVendor[]; glNet: number; missingBills: any[]; ledgerOnly: any[] }> => {
      if (!projectId) {
        throw new Error("Project ID is required for A/P Aging report");
      }

      const asOfDateStr = format(asOfDate, 'yyyy-MM-dd');

      // Step 0: Resolve the project's owner, then resolve the EXACT A/P account id
      // for that owner. This matches AccountDetailDialog/BalanceSheet exactly and
      // eliminates "wrong 2010 row" classes of bugs.
      const { data: project, error: projErr } = await supabase
        .from('projects')
        .select('owner_id')
        .eq('id', projectId)
        .single();
      if (projErr) throw projErr;
      const projectOwnerId = (project as any)?.owner_id as string | undefined;

      let apAccountId: string | null = null;
      if (projectOwnerId) {
        const { data: settings } = await supabase
          .from('accounting_settings')
          .select('ap_account_id')
          .eq('owner_id', projectOwnerId)
          .maybeSingle();
        apAccountId = (settings as any)?.ap_account_id ?? null;

        // Fallback: pick the 2010 account belonging to the project owner
        if (!apAccountId) {
          const { data: ownerAp } = await supabase
            .from('accounts')
            .select('id')
            .eq('code', '2010')
            .eq('owner_id', projectOwnerId)
            .maybeSingle();
          apAccountId = (ownerAp as any)?.id ?? null;
        }
      }

      if (!apAccountId) {
        return { bills: [], glNet: 0, missingBills: [], ledgerOnly: [] };
      }

      // Step 1: Pull A/P journal lines for the EXACT A/P account id, project-scoped,
      // up to as-of, with the canonical reversal filter (same as Balance Sheet/Account Detail).
      const apJournalLines = await fetchAllRows<any>(() =>
        supabase
          .from('journal_entry_lines')
          .select('debit, credit, journal_entries!inner(source_id, source_type, entry_date, reversed_at, reversed_by_id, is_reversal)')
          .eq('account_id', apAccountId)
          .eq('project_id', projectId)
          .lte('journal_entries.entry_date', asOfDateStr)
          .eq('journal_entries.is_reversal', false)
          .is('journal_entries.reversed_by_id', null)
          .or(`reversed_at.is.null,reversed_at.gt.${asOfDateStr}`, { referencedTable: 'journal_entries' })
      );

      // Net G/L on A/P (project-scoped) — must equal Balance Sheet 2010 / detail dialog total.
      let glNet = 0;
      const openBySource: Record<string, number> = {};
      apJournalLines.forEach((l: any) => {
        const credit = l.credit || 0;
        const debit = l.debit || 0;
        glNet += credit - debit;
        // Supabase embedded relation may come back as object OR array depending on cardinality
        const je = Array.isArray(l.journal_entries) ? l.journal_entries[0] : l.journal_entries;
        const srcId = je?.source_id;
        if (srcId) {
          openBySource[srcId] = (openBySource[srcId] || 0) + (credit - debit);
        }
      });

      // Step 2: Resolve bill metadata for every source_id that the ledger touched
      // (both `bill` and `bill_payment` source types reference the bill id as source_id).
      const sourceIds = Object.keys(openBySource);
      if (sourceIds.length === 0) {
        return { bills: [], glNet, missingBills: [], ledgerOnly: [] };
      }

      const ledgerBills = await batchedIn<any>(
        (chunk) => supabase
          .from('bills')
          .select('id, bill_date, reference_number, due_date, total_amount, amount_paid, reversed_by_id, is_reversal, vendor:companies!vendor_id(company_name)')
          .in('id', chunk),
        sourceIds
      );

      // Step 3: If a bill in the ledger has been reversed/replaced, its successor
      // bill (same reference_number, not reversed) is the active row to display.
      const billById: Record<string, any> = {};
      ledgerBills.forEach(b => { billById[b.id] = b; });

      const reversedRefs = ledgerBills
        .filter(b => b.reversed_by_id !== null && b.is_reversal === false && b.reference_number)
        .map(b => b.reference_number as string);

      const successorByRef: Record<string, any> = {};
      if (reversedRefs.length > 0) {
        const successors = await batchedIn<any>(
          (chunk) => supabase
            .from('bills')
            .select('id, bill_date, reference_number, due_date, total_amount, amount_paid, vendor:companies!vendor_id(company_name)')
            .eq('project_id', projectId)
            .in('reference_number', chunk)
            .eq('is_reversal', false)
            .is('reversed_by_id', null),
          Array.from(new Set(reversedRefs))
        );
        successors.forEach(s => { successorByRef[s.reference_number] = s; });
      }

      // Build the displayable bill list: one entry per active bill with its
      // ledger-derived open balance.
      const openByDisplayBill: Record<string, { bill: any; open: number }> = {};
      Object.entries(openBySource).forEach(([sourceId, value]) => {
        const ledgerBill = billById[sourceId];
        if (!ledgerBill) return; // ledger references a missing bill — surfaced below
        let displayBill = ledgerBill;
        if (ledgerBill.reversed_by_id !== null && ledgerBill.is_reversal === false) {
          const successor = ledgerBill.reference_number ? successorByRef[ledgerBill.reference_number] : null;
          if (successor) displayBill = successor;
        }
        const existing = openByDisplayBill[displayBill.id] || { bill: displayBill, open: 0 };
        existing.open += value;
        openByDisplayBill[displayBill.id] = existing;
      });

      // Diagnostics: bills the ledger references but we couldn't find,
      // and bills present in the ledger but excluded from display.
      const missingBills = sourceIds
        .filter(id => !billById[id])
        .map(id => ({ id, open: openBySource[id] }));

      const ledgerOnly = Object.entries(openBySource)
        .filter(([id]) => billById[id] && !openByDisplayBill[ (billById[id].reversed_by_id !== null && billById[id].is_reversal === false && successorByRef[billById[id].reference_number]?.id) || id ])
        .map(([id, v]) => ({ id, open: v }));

      // Step 4: Pull bill_lines + attachments for the active display bills only.
      const displayBillIds = Object.keys(openByDisplayBill);
      const [billLines, billAttachments] = await Promise.all([
        batchedIn<any>(
          (chunk) => supabase
            .from('bill_lines')
            .select('id, bill_id, lot_id, amount')
            .in('bill_id', chunk),
          displayBillIds
        ),
        batchedIn<any>(
          (chunk) => supabase
            .from('bill_attachments')
            .select('id, bill_id, file_name, file_path, file_size, content_type')
            .in('bill_id', chunk),
          displayBillIds
        ),
      ]);

      const linesByBill: Record<string, any[]> = {};
      billLines.forEach(l => {
        if (!l.bill_id) return;
        (linesByBill[l.bill_id] = linesByBill[l.bill_id] || []).push(l);
      });
      const attachmentsByBill: Record<string, BillAttachment[]> = {};
      billAttachments.forEach(a => {
        if (!a.bill_id) return;
        (attachmentsByBill[a.bill_id] = attachmentsByBill[a.bill_id] || []).push(a);
      });

      // Step 5: Build the enriched bill objects, where total_amount/amount_paid
      // are reconstructed so that (total_amount - amount_paid) === ledger open.
      let enriched: BillWithVendor[] = Object.values(openByDisplayBill).map(({ bill, open }) => ({
        id: bill.id,
        bill_date: bill.bill_date,
        reference_number: bill.reference_number,
        due_date: bill.due_date,
        total_amount: bill.total_amount,
        amount_paid: bill.total_amount - open,
        vendor: bill.vendor,
        bill_lines: linesByBill[bill.id] || [],
        bill_attachments: attachmentsByBill[bill.id] || [],
      }));

      const isLotView = selectedLotId && selectedLotId !== '__total__';
      if (isLotView) {
        enriched = enriched
          .filter(bill => {
            const lotLines = bill.bill_lines?.filter(
              line => line.lot_id === selectedLotId || line.lot_id === null
            ) || [];
            return lotLines.length > 0;
          })
          .map(bill => {
            const lotAmount = (bill.bill_lines || [])
              .filter(line => line.lot_id === selectedLotId || line.lot_id === null)
              .reduce((sum, line) => sum + line.amount, 0);
            const ratio = bill.total_amount > 0 ? lotAmount / bill.total_amount : 0;
            const openEffective = bill.total_amount - bill.amount_paid;
            return {
              ...bill,
              total_amount: lotAmount,
              amount_paid: lotAmount - openEffective * ratio,
            };
          });
      }

      enriched = enriched.filter(bill => {
        const openBalance = bill.total_amount - bill.amount_paid;
        return Math.abs(openBalance) >= 0.005;
      });

      const displaySum = enriched.reduce((s, b) => s + (b.total_amount - b.amount_paid), 0);
      console.debug('[AP Aging v3]', {
        asOfDate: asOfDateStr,
        projectId,
        apAccountId,
        glNet: Number(glNet.toFixed(2)),
        displaySum: Number(displaySum.toFixed(2)),
        diff: Number((glNet - displaySum).toFixed(2)),
        sourceCount: sourceIds.length,
        displayedCount: enriched.length,
        missingBills,
        ledgerOnly,
      });

      return { bills: enriched, glNet, missingBills, ledgerOnly };
    },
    enabled: !!user && !!session && !authLoading && !!projectId && (!!selectedLotId || selectedLotId === '__total__'),
  });

  const billsData = billsResult?.bills;
  const glNet = billsResult?.glNet ?? 0;

  // Calculate aging and group into buckets
  const agingBuckets = useMemo(() => {
    const buckets: {
      '1-30': APAgingBill[];
      '31-60': APAgingBill[];
      '61-90': APAgingBill[];
      '>90': APAgingBill[];
    } = {
      '1-30': [],
      '31-60': [],
      '61-90': [],
      '>90': [],
    };

    if (!billsData) return buckets;

    const asOfTime = asOfDate.getTime();

    billsData.forEach(bill => {
      const billDate = new Date(bill.bill_date + 'T00:00:00');
      const diffTime = asOfTime - billDate.getTime();
      const aging = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const openBalance = bill.total_amount - bill.amount_paid;

      const agingBill: APAgingBill & { attachments?: BillAttachment[] } = {
        id: bill.id,
        billDate: bill.bill_date,
        referenceNumber: bill.reference_number,
        vendorName: bill.vendor?.company_name || 'Unknown Vendor',
        dueDate: bill.due_date,
        aging,
        openBalance,
        attachments: bill.bill_attachments || [],
      };

      if (aging >= 0 && aging <= 30) {
        buckets['1-30'].push(agingBill);
      } else if (aging >= 31 && aging <= 60) {
        buckets['31-60'].push(agingBill);
      } else if (aging >= 61 && aging <= 90) {
        buckets['61-90'].push(agingBill);
      } else if (aging > 90) {
        buckets['>90'].push(agingBill);
      }
      // Bills with aging < 1 (future dated or same day) are excluded
    });

    // Sort each bucket by bill date
    Object.values(buckets).forEach(bucket => {
      bucket.sort((a, b) => a.aging - b.aging);
    });

    return buckets;
  }, [billsData, asOfDate]);

  const grandTotal = useMemo(() => {
    return Object.values(agingBuckets).flat().reduce((sum, bill) => sum + bill.openBalance, 0);
  }, [agingBuckets]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    const [year, month, day] = dateString.split('-');
    return `${month}/${day}/${year}`;
  };

  const handleBucketToggle = (bucket: string) => {
    setExpandedBuckets(prev => {
      const newSet = new Set(prev);
      if (newSet.has(bucket)) {
        newSet.delete(bucket);
      } else {
        newSet.add(bucket);
      }
      return newSet;
    });
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    
    try {
      const lotName = selectedLotId === '__total__' ? 'Total' : lotData ? (lotData.lot_name || `Lot ${lotData.lot_number}`) : undefined;

      const blob = await pdf(
        <AccountsPayablePdfDocument
          projectAddress={projectData?.address}
          lotName={lotName}
          asOfDate={format(asOfDate, 'yyyy-MM-dd')}
          agingBuckets={agingBuckets}
          grandTotal={grandTotal}
        />
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `AP_Aging_Report-${format(asOfDate, 'yyyy-MM-dd')}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      toast({
        title: "PDF exported successfully",
        description: "Your A/P aging report has been downloaded",
      });
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast({
        title: "PDF export failed",
        description: error instanceof Error ? error.message : "An error occurred while generating the PDF",
        variant: "destructive",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const bucketLabels: Record<string, string> = {
    '1-30': '1 - 30 Days',
    '31-60': '31 - 60 Days',
    '61-90': '61 - 90 Days',
    '>90': 'Over 90 Days',
  };

  const totalBillCount = Object.values(agingBuckets).flat().length;

  // Emit controls to header via bridge - MUST be before early returns
  React.useEffect(() => {
    if (onHeaderActionChange && projectId) {
      onHeaderActionChange(
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-auto justify-start text-left font-normal">
                <CalendarIcon className="mr-2 h-4 w-4" />
                As of {format(asOfDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                 mode="single"
                 selected={asOfDate}
                 defaultMonth={asOfDate}
                 onSelect={(date) => date && onAsOfDateChange(date)}
                 initialFocus
                className="pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
          <Button 
            onClick={handleExportPdf} 
            variant="outline"
            size="sm"
            disabled={isExportingPdf || totalBillCount === 0}
          >
            <FileDown className="h-4 w-4 mr-2" />
            {isExportingPdf ? 'Exporting...' : 'Export PDF'}
          </Button>
          <LotSelector
            projectId={projectId}
            selectedLotId={selectedLotId}
            onSelectLot={setSelectedLotId}
            showTotal
          />
        </div>
      );
      return () => onHeaderActionChange(null);
    }
  }, [onHeaderActionChange, projectId, asOfDate, onAsOfDateChange, isExportingPdf, totalBillCount, selectedLotId]);

  const hasHeaderBridge = !!onHeaderActionChange;

  if (!projectId) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">Please select a project to view A/P aging report.</p>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="space-y-4">
        <div className="space-y-2 p-4">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <p className="text-destructive">Error loading A/P aging data.</p>
        <p className="text-sm text-muted-foreground mt-2">
          {(error as Error)?.message || 'An unexpected error occurred'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hasHeaderBridge && (
        <div className="flex items-center justify-end mb-4">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-auto justify-start text-left font-normal">
                <CalendarIcon className="mr-2 h-4 w-4" />
                As of {format(asOfDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                 mode="single"
                 selected={asOfDate}
                 defaultMonth={asOfDate}
                 onSelect={(date) => date && onAsOfDateChange(date)}
                 initialFocus
                className="pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2 p-4">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      ) : (
        <>
          {!hasHeaderBridge && (
            <div className="flex items-center justify-end mb-4">
              <div className="flex items-center gap-2">
                <Button 
                  onClick={handleExportPdf} 
                  variant="outline" 
                  disabled={isExportingPdf || totalBillCount === 0}
                >
                  <FileDown className="h-4 w-4 mr-2" />
                  {isExportingPdf ? 'Exporting...' : 'Export PDF'}
                </Button>
                <LotSelector
                  projectId={projectId}
                  selectedLotId={selectedLotId}
                  onSelectLot={setSelectedLotId}
                  showTotal
                />
              </div>
            </div>
          )}
          {totalBillCount === 0 ? (
            <p className="text-muted-foreground text-center py-8">
              No outstanding bills found for the selected criteria.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 w-52 pl-8"
                  />
                </div>
              </div>
              {(Object.entries(agingBuckets) as [keyof typeof agingBuckets, APAgingBill[]][]).map(([bucketKey, allBills]) => {
                const q = searchQuery.trim().toLowerCase();
                const bills = q
                  ? allBills.filter(b => [b.vendorName, b.referenceNumber, b.openBalance.toFixed(2), formatCurrency(b.openBalance)]
                      .filter(Boolean).join(' ').toLowerCase().includes(q))
                  : allBills;
                if (bills.length === 0) return null;
                const bucketTotal = bills.reduce((sum, bill) => sum + bill.openBalance, 0);
                const isExpanded = expandedBuckets.has(bucketKey);

                return (
                  <Collapsible
                    key={bucketKey}
                    open={isExpanded}
                    onOpenChange={() => handleBucketToggle(bucketKey)}
                  >
                    <div className="border rounded-lg overflow-hidden">
                      <CollapsibleTrigger asChild>
                        <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50 transition-colors">
                          <div className="flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                            <span className="font-semibold">{bucketLabels[bucketKey]}</span>
                            <span className="text-muted-foreground text-sm">
                              ({bills.length} bill{bills.length !== 1 ? 's' : ''})
                            </span>
                          </div>
                          <span className="font-semibold">{formatCurrency(bucketTotal)}</span>
                        </div>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="border-t">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[11%]">Date</TableHead>
                                <TableHead className="w-[12%]">Num</TableHead>
                                <TableHead className="w-[24%]">Name</TableHead>
                                <TableHead className="w-[11%]">Due Date</TableHead>
                                <TableHead className="w-[10%] text-right">Aging</TableHead>
                                <TableHead className="w-[14%] pl-8">Files</TableHead>
                                <TableHead className="w-[18%] text-right">Open Balance</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {bills.map((bill) => {
                                const attachments = (bill as APAgingBill & { attachments?: BillAttachment[] }).attachments || [];
                                return (
                                <TableRow key={bill.id}>
                                  <TableCell>{formatDate(bill.billDate)}</TableCell>
                                  <TableCell className="max-w-0 truncate" title={bill.referenceNumber || undefined}>{bill.referenceNumber || '-'}</TableCell>
                                  <TableCell className="font-medium max-w-0 truncate" title={bill.vendorName}>{bill.vendorName}</TableCell>
                                  <TableCell>{formatDate(bill.dueDate)}</TableCell>
                                  <TableCell className="text-right">{bill.aging}</TableCell>
                                  <TableCell className="pl-8">
                                    {attachments.length > 0 ? (
                                      <BillFilesCell attachments={attachments} />
                                    ) : (
                                      <span className="text-xs text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right font-medium">
                                    {formatCurrency(bill.openBalance)}
                                  </TableCell>
                                </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
                );
              })}

              {/* Grand Total */}
              <div className="flex items-center justify-between p-4 bg-muted rounded-lg border-2 border-primary/20">
                <div className="flex flex-col">
                  <span className="font-bold text-lg">Total Outstanding</span>
                  <span className="text-xs text-muted-foreground font-normal">
                    Viewing: {selectedLotId === '__total__' || !selectedLotId
                      ? 'Total (all lots)'
                      : (lotData ? (lotData.lot_name || `Lot ${lotData.lot_number}`) : 'Lot')}
                  </span>
                </div>
                <span className="font-bold text-lg">{formatCurrency(grandTotal)}</span>
              </div>
              {selectedLotId === '__total__' && Math.abs(glNet - grandTotal) > 0.01 && (
                <div className="text-sm text-destructive px-4 font-medium">
                  Reconciliation difference vs G/L: {formatCurrency(glNet - grandTotal)} — A/P Aging does not match the General Ledger. Please contact support.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
