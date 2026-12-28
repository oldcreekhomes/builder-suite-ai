import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { getFileIcon, getFileIconColor } from "@/components/bidding/utils/fileIconUtils";
import { useUniversalFilePreviewContext } from "@/components/files/UniversalFilePreviewProvider";
import { useBudgetSubcategories } from "@/hooks/useBudgetSubcategories";
import { useBudgetBidSelection } from "@/hooks/useBudgetBidSelection";
import { bidPerLotAmount, resolveBidAllocationMode } from "@/lib/bidAllocation";
import { useBudgetSourceUpdate } from "@/hooks/useBudgetSourceUpdate";
import { useHistoricalProjects, parseHistoricalKey } from "@/hooks/useHistoricalProjects";
import { useHistoricalActualCosts } from "@/hooks/useHistoricalActualCosts";
import { useMultipleHistoricalCosts } from "@/hooks/useMultipleHistoricalCosts";
import { BudgetDetailsPurchaseOrderTab } from "@/components/budget/BudgetDetailsPurchaseOrderTab";
import { useState, useEffect, useMemo, useRef } from "react";
import { format } from "date-fns";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type CostCode = Tables<'cost_codes'>;
type BudgetItem = Tables<'project_budgets'> & {
  cost_codes: CostCode;
  unit_price?: number;
};
type BudgetRowLike = Pick<Tables<'project_budgets'>, 'lot_id' | 'quantity' | 'unit_price'>;

// Shared with EditCostCodeDialog (Estimating). Alphabetical by code.
const MANUAL_UNIT_OPTIONS = [
  { value: 'CY', label: 'CY' },
  { value: 'EA', label: 'EA' },
  { value: 'LF', label: 'LF' },
  { value: 'SF', label: 'SF' },
  { value: 'SY', label: 'SY' },
] as const;

interface BudgetDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  budgetItem: BudgetItem & { cost_codes: CostCode };
  projectId: string;
  currentSelectedBidId?: string | null;
  onBidSelected: (bidId: string | null) => void;
  isLocked?: boolean;
  lotCount?: number;
}

const toCents = (value: number | null | undefined) => Math.round((value ?? 0) * 100);

const fromCents = (value: number) => value / 100;

const getBudgetRowTotalCents = (row: BudgetRowLike) => {
  const quantity = row.quantity ?? 1;
  const unitPrice = row.unit_price ?? 0;
  return toCents(quantity * unitPrice);
};

const getPreferredLotRows = <TRow extends Pick<Tables<'project_budgets'>, 'lot_id'>>(rows: TRow[]) => {
  const lotRows = rows.filter((row) => row.lot_id !== null);
  return lotRows.length > 0 ? lotRows : rows;
};

export function BudgetDetailsModal({
  isOpen,
  onClose,
  budgetItem,
  projectId,
  currentSelectedBidId,
  onBidSelected,
  isLocked = false,
  lotCount = 1,
}: BudgetDetailsModalProps) {
  const costCode = budgetItem.cost_codes;
  const { openProposalFile } = useUniversalFilePreviewContext();
  
  // Estimate tab state and logic
  const { 
    subcategories, 
    selections,
    toggleSubcategory, 
    updateQuantity,
    calculatedTotal,
    isReady: isEstimateReady
  } = useBudgetSubcategories(budgetItem.id, costCode.id, projectId);
  
  const hasSubcategories = subcategories.length > 0;
  
  // Historical tab state and hooks
  const { data: historicalProjects = [] } = useHistoricalProjects(isOpen);
  const [selectedHistoricalProjectId, setSelectedHistoricalProjectId] = useState<string | null>(() => {
    if (budgetItem.budget_source !== 'historical') return null;
    const pid = (budgetItem as any).historical_project_id;
    const lid = (budgetItem as any).historical_lot_id;
    if (!pid) return null;
    return lid ? `${pid}::${lid}` : pid;
  });
  const parsedHistorical = selectedHistoricalProjectId ? parseHistoricalKey(selectedHistoricalProjectId) : null;
  const { data: historicalCosts, isSuccess: historicalLoaded, isPlaceholderData: historicalStale } = useHistoricalActualCosts(parsedHistorical?.projectId || null, parsedHistorical?.lotId);

  // Amount already saved on this budget row (used as a fallback so the dialog
  // always agrees with the budget table).
  const savedHistoricalAmount =
    budgetItem.budget_source === 'historical'
      ? Math.round(((budgetItem.quantity || 0) * (budgetItem.unit_price || 0)) * 100) / 100
      : 0;

  // Legacy rows stored only the source project id even when that project keeps
  // its actual costs per lot. Those keys match no dropdown option, so resolve
  // them to the correct project+lot entry.
  const lotCandidateKeys = useMemo(() => {
    if (!selectedHistoricalProjectId) return [] as string[];
    if (selectedHistoricalProjectId.includes('::')) return [] as string[];
    if (historicalProjects.some((p: any) => p.id === selectedHistoricalProjectId)) return [] as string[];
    return historicalProjects
      .filter((p: any) => p.projectId === selectedHistoricalProjectId)
      .map((p: any) => p.id);
  }, [selectedHistoricalProjectId, historicalProjects]);

  const { data: lotCandidateCosts = {} } = useMultipleHistoricalCosts(lotCandidateKeys);

  useEffect(() => {
    if (lotCandidateKeys.length === 0) return;
    const match = lotCandidateKeys.find(
      (key) => Math.round(((lotCandidateCosts as any)[key]?.[costCode.code] || 0) * 100) / 100 === savedHistoricalAmount,
    );
    const resolved = match || lotCandidateKeys[0];
    if (resolved && resolved !== selectedHistoricalProjectId) {
      setSelectedHistoricalProjectId(resolved);
    }
  }, [lotCandidateKeys, lotCandidateCosts, savedHistoricalAmount, costCode.code, selectedHistoricalProjectId]);

  // Determine initial tab based on budget_source
  const getInitialTab = () => {
    if (budgetItem.budget_source) {
      const source = budgetItem.budget_source;
      if (source === 'actual' || source === 'vendor-bid' || source === 'manual' || source === 'purchase-orders' || source === 'historical') {
        return source;
      }
      if (source === 'estimate') {
        return 'estimate';
      }
    }
    return 'estimate';
  };

  const [activeTab, setActiveTab] = useState(getInitialTab());

  // PO tab - query PO count/total for this cost code (lazy: only when PO tab is active)
  const { data: poData, isFetching: isPoFetching } = useQuery({
    queryKey: ['budget-purchase-orders-summary', projectId, costCode.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_purchase_orders')
        .select('id, total_amount')
        .eq('project_id', projectId)
        .eq('cost_code_id', costCode.id)
        .eq('status', 'approved');
      if (error) throw error;
      const total = (data || []).reduce((sum, po) => sum + (po.total_amount || 0), 0);
      return { count: data?.length || 0, total };
    },
    enabled: isOpen && !!projectId && !!costCode.id && activeTab === 'purchase-orders',
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (prev) => prev,
  });

  // Actual tab - query real costs from journal entry lines (lazy: only when Actual tab is active)
  const { data: actualCostData, isLoading: isActualLoading } = useQuery({
    queryKey: ['budget-actual-costs', projectId, costCode.id, budgetItem.lot_id],
    queryFn: async () => {
      const { data: settings } = await supabase
        .from('accounting_settings')
        .select('wip_account_id')
        .single();

      if (!settings?.wip_account_id) return { lines: [], total: 0 };

      let query = supabase
        .from('journal_entry_lines')
        .select(`
          debit, credit, memo,
          journal_entries!inner(entry_date, description, reversed_by_id)
        `)
        .eq('account_id', settings.wip_account_id)
        .eq('project_id', projectId)
        .eq('cost_code_id', costCode.id)
        .eq('is_reversal', false)
        .is('journal_entries.reversed_by_id', null);

      if (budgetItem.lot_id) {
        query = query.eq('lot_id', budgetItem.lot_id);
      }

      const { data: lines } = await query;

      const total = (lines || []).reduce((sum, l) => sum + ((l.debit || 0) - (l.credit || 0)), 0);
      return { lines: lines || [], total };
    },
    enabled: !!projectId && !!costCode.id && isOpen && activeTab === 'actual',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (prev) => prev,
  });


  const [editingQuantityId, setEditingQuantityId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');

  // Vendor Bid tab state and logic
  const { availableBids, bidsReady, selectBid, isLoading: isBidLoading } = useBudgetBidSelection(projectId, costCode.id);
  const [selectedBidId, setSelectedBidId] = useState<string | null>(currentSelectedBidId || null);

  // Manual tab state - store as strings to allow empty inputs
  const [manualQuantityInput, setManualQuantityInput] = useState<string>(budgetItem.quantity?.toString() || '');
  const [manualUnitPriceInput, setManualUnitPriceInput] = useState<string>(budgetItem.unit_price?.toString() || '');
  const [allocationMode, setAllocationMode] = useState<'full' | 'per-lot'>('full');
  const [manualAllocationMode, setManualAllocationMode] = useState<'full' | 'per-lot'>('full');
  const [poAllocationMode, setPoAllocationMode] = useState<'full' | 'per-lot'>('full');
  const [poAllocationAmount, setPoAllocationAmount] = useState<number>(0);
  const manualHydrationKeyRef = useRef<string | null>(null);

  // Manual sub-lines state — multi-row breakouts
  type ManualLine = {
    tempId: string;
    id?: string;
    notes: string;
    unitOfMeasure: string;
    unitPriceInput: string;
    quantityInput: string;
  };
  const newManualLine = (overrides: Partial<ManualLine> = {}): ManualLine => ({
    tempId: `tmp-${Math.random().toString(36).slice(2, 10)}`,
    notes: '',
    unitOfMeasure: '',
    unitPriceInput: '',
    quantityInput: '1',
    ...overrides,
  });
  const [manualLines, setManualLines] = useState<ManualLine[]>([newManualLine()]);
  const manualLinesHydrationKeyRef = useRef<string | null>(null);

  // Budget source update hook
  const { updateSource, isUpdating } = useBudgetSourceUpdate(projectId);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Open on the saved Full amount / Divide by lots choice. Keyed on the saved bid only,
  // so picking another vendor or a background refresh never flips the user's choice.
  const savedBidPrice = availableBids.find(b => b.id === currentSelectedBidId)?.price || 0;
  const savedBidMode = resolveBidAllocationMode(
    budgetItem.budget_source === 'vendor-bid' ? budgetItem.bid_allocation_mode : null,
    (budgetItem.quantity ?? 1) * (budgetItem.unit_price ?? 0),
    savedBidPrice,
    lotCount,
  );
  useEffect(() => {
    if (isOpen) setAllocationMode(savedBidMode);
  }, [isOpen, savedBidMode]);

  // Infer manual allocation mode by summing all sibling lot rows
  const { data: siblingRows } = useQuery({
    queryKey: ['budget-siblings-manual', projectId, costCode.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_budgets')
        .select('id, lot_id, unit_price, quantity, manual_allocation_mode')
        .eq('project_id', projectId)
        .eq('cost_code_id', costCode.id);
      if (error) throw error;
      return ((data as any[]) || []);
    },
    enabled: isOpen && lotCount > 1 && budgetItem.budget_source === 'manual',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (prev) => prev,
  });

  // Saved mode (explicit user choice from a previous Apply) — primary source of truth
  const savedManualMode = useMemo<'full' | 'per-lot' | null>(() => {
    const fromItem = (budgetItem as any).manual_allocation_mode;
    if (fromItem === 'full' || fromItem === 'per-lot') return fromItem;
    const fromSiblings = (siblingRows || [])
      .map((r: any) => r.manual_allocation_mode)
      .find((m: any) => m === 'full' || m === 'per-lot');
    return (fromSiblings as 'full' | 'per-lot' | undefined) ?? null;
  }, [budgetItem, siblingRows]);

  const manualFallbackState = useMemo(() => ({
    quantityInput: budgetItem.quantity?.toString() || '',
    unitPriceInput: budgetItem.unit_price?.toString() || '',
    allocationMode: (savedManualMode ?? 'full') as 'full' | 'per-lot',
  }), [budgetItem.quantity, budgetItem.unit_price, savedManualMode]);

  const manualInitialState = useMemo(() => {
    if (budgetItem.budget_source !== 'manual' || lotCount <= 1 || !siblingRows?.length) {
      return manualFallbackState;
    }

    const candidateRows = getPreferredLotRows(siblingRows);

    if (candidateRows.length < 2) {
      return manualFallbackState;
    }

    const reconstructedTotalCents = candidateRows.reduce((sum, row) => sum + getBudgetRowTotalCents(row), 0);

    if (reconstructedTotalCents <= 0) {
      return manualFallbackState;
    }

    const basePerLotCents = Math.floor(reconstructedTotalCents / lotCount);
    const remainderPerLotCents = reconstructedTotalCents - basePerLotCents * (lotCount - 1);

    const matchesSplitPattern = candidateRows.every((row) => {
      const rowTotalCents = getBudgetRowTotalCents(row);
      return rowTotalCents === basePerLotCents || rowTotalCents === remainderPerLotCents;
    });

    // Saved mode wins over inference. Only fall back to math inference when no saved mode exists.
    let mode: 'full' | 'per-lot';
    if (savedManualMode) {
      mode = savedManualMode;
    } else if (matchesSplitPattern) {
      mode = 'per-lot';
    } else {
      return manualFallbackState;
    }

    return {
      quantityInput: '1',
      unitPriceInput: fromCents(reconstructedTotalCents).toString(),
      allocationMode: mode,
    };
  }, [budgetItem.budget_source, lotCount, manualFallbackState, siblingRows, savedManualMode]);

  useEffect(() => {
    if (!isOpen) {
      manualHydrationKeyRef.current = null;
      return;
    }

    const needsSiblingRows = budgetItem.budget_source === 'manual' && lotCount > 1;

    if (needsSiblingRows && siblingRows === undefined) {
      const fallbackKey = `${budgetItem.id}:fallback`;
      if (manualHydrationKeyRef.current === fallbackKey) return;

      setManualQuantityInput(manualFallbackState.quantityInput);
      setManualUnitPriceInput(manualFallbackState.unitPriceInput);
      setManualAllocationMode(manualFallbackState.allocationMode);
      manualHydrationKeyRef.current = fallbackKey;
      return;
    }

    const hydrationKey = `${budgetItem.id}:resolved:${manualInitialState.allocationMode}:${manualInitialState.unitPriceInput}:${savedManualMode ?? 'none'}`;
    if (manualHydrationKeyRef.current === hydrationKey) return;

    setManualQuantityInput(manualInitialState.quantityInput);
    setManualUnitPriceInput(manualInitialState.unitPriceInput);
    setManualAllocationMode(manualInitialState.allocationMode);
    manualHydrationKeyRef.current = hydrationKey;
  }, [
    isOpen,
    budgetItem.id,
    budgetItem.budget_source,
    lotCount,
    siblingRows,
    manualFallbackState,
    manualInitialState,
    savedManualMode,
  ]);

  // Hydrate manual sub-lines from project_budget_manual_lines (true source of truth)
  const { data: manualLineRows } = useQuery({
    queryKey: ['budget-manual-lines', projectId, costCode.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_budget_manual_lines' as any)
        .select('id, description, notes, unit_price, quantity, sort_order, unit_of_measure')
        .eq('project_id', projectId)
        .eq('cost_code_id', costCode.id)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: isOpen,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (!isOpen) {
      manualLinesHydrationKeyRef.current = null;
      return;
    }
    if (manualLineRows === undefined) return;
    // Wait for sibling rows so we can correctly reconcile per-lot vs full storage
    if (budgetItem.budget_source === 'manual' && lotCount > 1 && siblingRows === undefined) return;

    const hydrationKey = `${budgetItem.id}:lines`;
    if (manualLinesHydrationKeyRef.current === hydrationKey) return;

    if (manualLineRows.length > 0) {
      // Reconcile: if sub-lines were stored as per-lot values, scale them back to full amount.
      // The reconstructed total from project_budgets sibling rows is the source of truth.
      let scaleFactor = 1;
      if (
        budgetItem.budget_source === 'manual' &&
        lotCount > 1 &&
        manualInitialState.allocationMode === 'per-lot'
      ) {
        const linesTotalCents = manualLineRows.reduce((sum: number, row: any) => {
          const up = Number(row.unit_price) || 0;
          const q = Number(row.quantity) || 0;
          return sum + Math.round(up * q * 100);
        }, 0);
        const reconstructedFullCents = Math.round(
          (parseFloat(manualInitialState.unitPriceInput) || 0) * 100
        );
        if (
          linesTotalCents > 0 &&
          reconstructedFullCents > 0 &&
          // sub-lines look like per-lot values (lines × lotCount ≈ full total)
          Math.abs(linesTotalCents * lotCount - reconstructedFullCents) <= lotCount * 2 &&
          // and they don't already match the full total
          Math.abs(linesTotalCents - reconstructedFullCents) > lotCount * 2
        ) {
          scaleFactor = lotCount;
        }
      }

      setManualLines(
        manualLineRows.map((row: any) => ({
          tempId: `db-${row.id}`,
          id: row.id,
          notes: row.notes ?? '',
          unitOfMeasure: row.unit_of_measure ?? '',
          unitPriceInput: ((Number(row.unit_price) || 0) * scaleFactor).toString(),
          quantityInput: row.quantity?.toString() ?? '1',
        }))
      );
    } else {
      // Seed single line from existing reconstructed manual total
      setManualLines([
        newManualLine({
          unitPriceInput: manualInitialState.unitPriceInput,
          quantityInput: manualInitialState.quantityInput || '1',
        }),
      ]);
    }
    manualLinesHydrationKeyRef.current = hydrationKey;
  }, [isOpen, budgetItem.id, budgetItem.budget_source, lotCount, manualLineRows, siblingRows, manualInitialState, costCode.name]);

  useEffect(() => {
    setSelectedBidId(currentSelectedBidId || null);
  }, [currentSelectedBidId]);

  useEffect(() => {
    setActiveTab(getInitialTab());
  }, [budgetItem.budget_source]);

  // Reset historical project selection when dialog opens
  useEffect(() => {
    if (isOpen && budgetItem.budget_source === 'historical') {
      const pid = (budgetItem as any).historical_project_id;
      const lid = (budgetItem as any).historical_lot_id;
      setSelectedHistoricalProjectId(pid ? (lid ? `${pid}::${lid}` : pid) : null);
    }
  }, [isOpen, budgetItem.budget_source]);

  const formatCurrency = (value: number | null | undefined) => {
    if (!value) return '$0.00';
    return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  };

  const truncateUnit = (unit: string | null | undefined) => {
    if (!unit) return '';
    const unitMap: Record<string, string> = {
      'square-feet': 'SF', 'linear-feet': 'LF', 'cubic-yard': 'CY',
      'square-yard': 'SY', 'lump-sum': 'LS', 'each': 'EA', 'hour': 'HR', 'month': 'MO'
    };
    return unitMap[unit] || unit;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'won': return 'bg-green-100 text-green-800 border-green-200';
      case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'lost': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const handleQuantityEdit = (subcategoryId: string, currentQuantity: number) => {
    setEditingQuantityId(subcategoryId);
    setEditingValue(currentQuantity?.toString() || '0');
  };

  const handleQuantityBlur = (subcategory: BudgetItem) => {
    const newQuantity = parseFloat(editingValue) || 0;
    updateQuantity(subcategory.id, subcategory.cost_codes.id, newQuantity);
    setEditingQuantityId(null);
  };

  const handleQuantityKeyDown = (e: React.KeyboardEvent, subcategory: BudgetItem) => {
    if (e.key === 'Enter') {
      handleQuantityBlur(subcategory);
    } else if (e.key === 'Escape') {
      setEditingQuantityId(null);
    }
  };

  // Per-lot calculation
  const selectedBidPrice = selectedBidId ? (availableBids.find(b => b.id === selectedBidId)?.price || 0) : 0;
  const hasMultipleLots = lotCount > 1;
  const perLotAmount = hasMultipleLots && selectedBidPrice > 0
    ? bidPerLotAmount(selectedBidPrice, lotCount)
    : selectedBidPrice;
  const displayAmount = hasMultipleLots && allocationMode === 'per-lot' ? perLotAmount : selectedBidPrice;
  // Manual total = sum of all sub-lines (cent-precise)
  const manualLineTotalsCents = manualLines.map((line) => {
    const qty = parseFloat(line.quantityInput) || 0;
    const price = parseFloat(line.unitPriceInput) || 0;
    return toCents(qty * price);
  });
  const manualTotalCents = manualLineTotalsCents.reduce((sum, c) => sum + c, 0);
  const manualTotalAmount = fromCents(manualTotalCents);
  const manualPerLotAmount = hasMultipleLots && manualTotalCents > 0
    ? fromCents(Math.floor(manualTotalCents / lotCount))
    : manualTotalAmount;
  const manualDisplayAmount = hasMultipleLots && manualAllocationMode === 'per-lot'
    ? manualPerLotAmount
    : manualTotalAmount;

  // Historical cost for current cost code
  const rawHistoricalCostForCode = historicalCosts?.mapByCode[costCode.code] || 0;
  // Only fall back to the amount already saved on the budget row when the user is
  // still looking at the exact source saved on the row — otherwise switching to a
  // different historical project would re-save the stale amount.
  const savedHistoricalKey = (() => {
    const pid = (budgetItem as any).historical_project_id;
    const lid = (budgetItem as any).historical_lot_id;
    if (budgetItem.budget_source !== 'historical' || !pid) return null;
    return lid ? `${pid}::${lid}` : pid;
  })();
  const isSavedHistoricalSelection =
    !!savedHistoricalKey && savedHistoricalKey === selectedHistoricalProjectId;
  const historicalCostForCode =
    rawHistoricalCostForCode > 0
      ? rawHistoricalCostForCode
      : (isSavedHistoricalSelection ? savedHistoricalAmount : 0);

  // Apply saves the total on screen, $0 included, so it waits until that total has really loaded.
  const canApplyTab =
    activeTab === 'estimate' ? isEstimateReady
    : activeTab === 'vendor-bid' ? bidsReady
    : activeTab === 'purchase-orders' ? !!poData && !isPoFetching && (poData.total === 0 || poAllocationAmount > 0)
    : activeTab === 'historical' ? !!selectedHistoricalProjectId && historicalLoaded && !historicalStale
    : activeTab !== 'actual'; // Actual is view-only

  const handleApply = async () => {
    if (isLocked) return;
    
    if (activeTab === 'actual') {
      onClose();
      return;
    }
    
    const source = activeTab as 'estimate' | 'vendor-bid' | 'manual' | 'purchase-orders' | 'historical';
    
    if (source === 'vendor-bid') {
      const shouldDivide = hasMultipleLots && !!selectedBidId && allocationMode === 'per-lot';
      selectBid(
        { 
          budgetItemId: budgetItem.id, 
          bidId: selectedBidId, 
          allocationMode: shouldDivide ? 'per-lot' : 'full',
          lotCount: shouldDivide ? lotCount : undefined, 
          bidTotal: selectedBidPrice,
        },
        {
          onSuccess: () => {
            updateSource({
              budgetItemId: budgetItem.id,
              source: 'vendor-bid',
            });
            onBidSelected(selectedBidId);
            onClose();
          }
        }
      );
    } else if (source === 'manual') {
      const shouldDivide = hasMultipleLots && manualAllocationMode === 'per-lot';

      // Persist manual sub-lines to project_budget_manual_lines
      try {
        // Resolve owner_id from project
        const { data: projectRow, error: projErr } = await supabase
          .from('projects')
          .select('owner_id')
          .eq('id', projectId)
          .single();
        if (projErr) throw projErr;
        const ownerId = (projectRow as any)?.owner_id;
        if (!ownerId) throw new Error('Could not determine project owner');

        // Delete removed lines
        const existingIds = (manualLineRows || []).map((r: any) => r.id);
        const keptIds = manualLines.filter((l) => l.id).map((l) => l.id as string);
        const toDelete = existingIds.filter((id: string) => !keptIds.includes(id));
        if (toDelete.length > 0) {
          const { error: delErr } = await supabase
            .from('project_budget_manual_lines' as any)
            .delete()
            .in('id', toDelete);
          if (delErr) throw delErr;
        }

        // Split into updates (existing rows with id) and inserts (new rows without id).
        // Mixing them in a single upsert causes PostgREST to send id:null for new rows,
        // violating the NOT NULL constraint (DB default gen_random_uuid() won't fire).
        const updates: any[] = [];
        const inserts: any[] = [];
        const insertIndexMap: number[] = []; // track which manualLines indices are new
        manualLines.forEach((line, idx) => {
          const qty = parseFloat(line.quantityInput) || 0;
          const price = parseFloat(line.unitPriceInput) || 0;
          const base = {
            owner_id: ownerId,
            project_id: projectId,
            cost_code_id: costCode.id,
            description: costCode.name,
            unit_of_measure: line.unitOfMeasure || null,
            notes: line.notes || null,
            unit_price: price,
            quantity: qty,
            sort_order: idx,
          };
          if (line.id) {
            updates.push({ id: line.id, ...base });
          } else {
            const newId = (typeof crypto !== 'undefined' && crypto.randomUUID)
              ? crypto.randomUUID()
              : undefined;
            inserts.push(newId ? { id: newId, ...base } : base);
            insertIndexMap.push(idx);
          }
        });

        if (updates.length > 0) {
          const { error: upErr } = await supabase
            .from('project_budget_manual_lines' as any)
            .upsert(updates, { onConflict: 'id' });
          if (upErr) throw upErr;
        }

        if (inserts.length > 0) {
          const { data: insertedRows, error: insErr } = await supabase
            .from('project_budget_manual_lines' as any)
            .insert(inserts)
            .select('id');
          if (insErr) throw insErr;
          // Sync new ids back into local state so subsequent Applies update instead of re-insert
          if (insertedRows && insertedRows.length === insertIndexMap.length) {
            setManualLines((prev) => {
              const next = [...prev];
              insertIndexMap.forEach((mlIdx, i) => {
                if (next[mlIdx]) next[mlIdx] = { ...next[mlIdx], id: (insertedRows[i] as any).id };
              });
              return next;
            });
          }
        }

        queryClient.invalidateQueries({ queryKey: ['budget-manual-lines', projectId, costCode.id] });
      } catch (error: any) {
        console.error('Error saving manual sub-lines:', error);
        toast({ title: "Error", description: error?.message || "Failed to save manual lines", variant: "destructive" });
        return;
      }

      if (shouldDivide && lotCount > 1) {
        const perLotCents = Math.floor(manualTotalCents / lotCount);
        const perLot = fromCents(perLotCents);
        const lastLotAmount = fromCents(manualTotalCents - perLotCents * (lotCount - 1));

        try {
          const { data: allBudgetItems, error: allError } = await supabase
            .from('project_budgets')
            .select('id, lot_id')
            .eq('project_id', projectId)
            .eq('cost_code_id', costCode.id)
            .order('lot_id', { ascending: true });

          if (allError) throw allError;

          if (allBudgetItems && allBudgetItems.length > 0) {
            for (let i = 0; i < allBudgetItems.length; i++) {
              const amount = i === allBudgetItems.length - 1 ? lastLotAmount : perLot;
              const { error: updateError } = await supabase
                .from('project_budgets')
                .update({ unit_price: amount, quantity: 1, budget_source: 'manual', manual_allocation_mode: 'per-lot' } as any)
                .eq('id', allBudgetItems[i].id);
              if (updateError) throw updateError;
            }
          }

          queryClient.invalidateQueries({ queryKey: ['project-budgets', projectId] });
          queryClient.invalidateQueries({ queryKey: ['job-costs'] });
          queryClient.invalidateQueries({ queryKey: ['budget-siblings-manual', projectId, costCode.id] });
          queryClient.invalidateQueries({ queryKey: ['budget-manual-lines', projectId, costCode.id] });
          toast({ title: "Budget source updated", description: `Now using Manual for this budget item` });
        } catch (error: any) {
          console.error('Error saving manual per-lot:', error);
          toast({ title: "Error", description: error?.message || "Failed to save manual allocation", variant: "destructive" });
        }
      } else {
        // Full-amount mode: write the full total to all sibling rows and persist mode='full'
        try {
          const { data: allBudgetItems, error: allError } = await supabase
            .from('project_budgets')
            .select('id, lot_id')
            .eq('project_id', projectId)
            .eq('cost_code_id', costCode.id);
          if (allError) throw allError;

          if (allBudgetItems && allBudgetItems.length > 0) {
            for (const row of allBudgetItems) {
              const { error: updateError } = await supabase
                .from('project_budgets')
                .update({
                  unit_price: manualTotalAmount,
                  quantity: 1,
                  budget_source: 'manual',
                  manual_allocation_mode: 'full',
                } as any)
                .eq('id', row.id);
              if (updateError) throw updateError;
            }
          }

          queryClient.invalidateQueries({ queryKey: ['project-budgets', projectId] });
          queryClient.invalidateQueries({ queryKey: ['job-costs'] });
          queryClient.invalidateQueries({ queryKey: ['budget-siblings-manual', projectId, costCode.id] });
          queryClient.invalidateQueries({ queryKey: ['budget-manual-lines', projectId, costCode.id] });
          toast({ title: "Budget source updated", description: `Now using Manual for this budget item` });
        } catch (error: any) {
          console.error('Error saving manual full:', error);
          toast({ title: "Error", description: error?.message || "Failed to save manual allocation", variant: "destructive" });
        }
      }
      onClose();
    } else if (source === 'purchase-orders') {
      const shouldDivide = hasMultipleLots && poAllocationMode === 'per-lot';
      updateSource({
        budgetItemId: budgetItem.id,
        source: 'purchase-orders',
        manualQuantity: 1,
        manualUnitPrice: shouldDivide && poData?.total ? poAllocationAmount : (poData?.total || 0),
        poAllocationMode: shouldDivide ? 'per-lot' : 'full',
      });
      onClose();
    } else if (source === 'historical') {
      if (selectedHistoricalProjectId) {
        const parsed = parseHistoricalKey(selectedHistoricalProjectId);
        updateSource({
          budgetItemId: budgetItem.id,
          source: 'historical',
          historicalProjectId: parsed.projectId,
          historicalLotId: parsed.lotId,
          manualUnitPrice: historicalCostForCode,
          manualQuantity: 1,
        });
      }
      onClose();
    } else if (source === 'estimate') {
      try {
        const selectionsToUpsert = subcategories.map(sub => ({
          project_budget_id: budgetItem.id,
          cost_code_id: sub.cost_codes.id,
          included: selections[sub.cost_codes.id] !== false,
        }));

        if (selectionsToUpsert.length > 0) {
          const { error: selectionsError } = await supabase
            .from('budget_subcategory_selections')
            .upsert(selectionsToUpsert, { onConflict: 'project_budget_id,cost_code_id' });

          if (selectionsError) throw selectionsError;
        }

        const includedCostCodeIds = subcategories
          .filter(sub => selections[sub.cost_codes.id] !== false)
          .map(sub => sub.cost_codes.id);

        if (includedCostCodeIds.length > 0) {
          const { data: existingRows, error: existingErr } = await supabase
            .from('project_budgets')
            .select('id, cost_code_id')
            .eq('project_id', projectId)
            .in('cost_code_id', includedCostCodeIds);

          if (existingErr) throw existingErr;

          const childBudgetItems = subcategories
            .filter(sub => selections[sub.cost_codes.id] !== false)
            .map(sub => {
              const qty = Number.isFinite(parseFloat(String(sub.quantity))) ? parseFloat(String(sub.quantity)) : 1;
              const price = Number.isFinite(parseFloat(String(sub.unit_price))) ? parseFloat(String(sub.unit_price)) : 0;
              return { project_id: projectId, cost_code_id: sub.cost_codes.id, quantity: qty, unit_price: price };
            });

          const existingCodeIds = new Set((existingRows || []).map((row) => row.cost_code_id));
          for (const child of childBudgetItems.filter((c) => existingCodeIds.has(c.cost_code_id))) {
            const { error: updateError } = await supabase
              .from('project_budgets')
              .update({ quantity: child.quantity, unit_price: child.unit_price })
              .eq('project_id', projectId)
              .eq('cost_code_id', child.cost_code_id);
            if (updateError) throw updateError;
          }

          const newChildItems = childBudgetItems.filter((c) => !existingCodeIds.has(c.cost_code_id));
          if (newChildItems.length > 0) {
            const { error: insertError } = await supabase.from('project_budgets').insert(newChildItems);
            if (insertError) throw insertError;
          }
        }

        updateSource({ budgetItemId: budgetItem.id, source: 'estimate', estimateTotal: calculatedTotal });

        queryClient.invalidateQueries({ queryKey: ['all-budget-subcategories', projectId] });
        queryClient.invalidateQueries({ queryKey: ['budget-subcategories', projectId, costCode.id] });
        queryClient.invalidateQueries({ queryKey: ['project-budgets', projectId] });
        queryClient.invalidateQueries({ queryKey: ['job-costs'] });

        onClose();
      } catch (error: any) {
        console.error('Error saving estimate:', error);
        toast({ title: "Error", description: error?.message || "Failed to save estimate selections", variant: "destructive" });
      }
    } else {
      updateSource({ budgetItemId: budgetItem.id, source });
      onClose();
    }
  };

  const calculateEstimateTotal = () => calculatedTotal;

  const hasChanges = () => {
    const currentSource = budgetItem.budget_source || 'estimate';
    return currentSource !== activeTab;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            Budget Details
          </DialogTitle>
          <div className="text-sm text-muted-foreground">
            {costCode.code} - {costCode.name}
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="justify-start">
            <TabsTrigger value="actual">Actual</TabsTrigger>
            <TabsTrigger value="estimate">Estimate</TabsTrigger>
            <TabsTrigger value="historical">Historical</TabsTrigger>
            <TabsTrigger value="manual">Manual</TabsTrigger>
            <TabsTrigger value="purchase-orders">Purchase Orders</TabsTrigger>
            <TabsTrigger value="vendor-bid">Vendor Bid</TabsTrigger>
          </TabsList>

          {/* Actual Tab */}
          <TabsContent value="actual" className="flex-1 overflow-auto mt-4">
            <div className="space-y-4">
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isActualLoading ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground text-sm py-6">
                          Loading costs...
                        </TableCell>
                      </TableRow>
                    ) : !actualCostData?.lines?.length ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground text-sm py-6">
                          No costs to date
                        </TableCell>
                      </TableRow>
                    ) : (
                      [...actualCostData.lines]
                        .sort((a, b) => {
                          const dateA = (a.journal_entries as any)?.entry_date || '';
                          const dateB = (b.journal_entries as any)?.entry_date || '';
                          return dateA.localeCompare(dateB);
                        })
                        .map((line, idx) => {
                          const je = line.journal_entries as any;
                          const amount = (line.debit || 0) - (line.credit || 0);
                          return (
                            <TableRow key={idx}>
                              <TableCell className="text-sm">
                                {je?.entry_date ? format(new Date(je.entry_date + 'T00:00:00'), 'MM/dd/yyyy') : '—'}
                              </TableCell>
                              <TableCell className="text-sm">
                                {line.memo || je?.description || '—'}
                              </TableCell>
                              <TableCell className="text-sm text-right font-medium">
                                {formatCurrency(amount)}
                              </TableCell>
                            </TableRow>
                          );
                        })
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="flex justify-between items-center pt-2 border-t">
                <span className="text-sm font-medium">Total Actual:</span>
                <span className="text-sm font-semibold">
                  {formatCurrency(actualCostData?.total || 0)}
                </span>
              </div>
            </div>
          </TabsContent>

          {/* Estimate Tab */}
          <TabsContent value="estimate" className="flex-1 overflow-auto mt-4">
            {!hasSubcategories ? (
              <div className="space-y-4">
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm text-muted-foreground">
                    No estimate subcategories available for this cost code.
                  </p>
                </div>
                <div className="flex justify-between items-center pt-2 border-t">
                  <span className="text-sm font-medium">Total Budget:</span>
                  <span className="text-sm font-semibold">$0.00</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12"></TableHead>
                        <TableHead>Cost Code</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Unit Price</TableHead>
                        <TableHead className="text-center">Unit</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subcategories.map((subcategory) => {
                        const isSelected = selections[subcategory.cost_codes.id] !== false;
                        const quantity = parseFloat(subcategory.quantity?.toString() || '0');
                        const unitPrice = parseFloat(subcategory.unit_price?.toString() || '0');
                        const subtotal = quantity * unitPrice;

                        return (
                          <TableRow 
                            key={subcategory.id} 
                            className={isSelected ? 'bg-muted' : ''}
                          >
                            <TableCell>
                              <Checkbox
                                checked={isSelected}
                                disabled={isLocked}
                                onCheckedChange={(checked) => !isLocked && toggleSubcategory(subcategory.cost_codes.id, checked as boolean)}
                              />
                            </TableCell>
                            <TableCell className="text-sm">{subcategory.cost_codes?.code}</TableCell>
                            <TableCell className="text-sm">{subcategory.cost_codes?.name}</TableCell>
                            <TableCell className="text-sm">
                              {formatCurrency(unitPrice)}
                            </TableCell>
                            <TableCell className="text-sm text-center">
                              {truncateUnit(subcategory.cost_codes?.unit_of_measure)}
                            </TableCell>
                            <TableCell className="text-sm">
                              {editingQuantityId === subcategory.id && !isLocked ? (
                                <Input
                                  type="number"
                                  value={editingValue}
                                  onChange={(e) => setEditingValue(e.target.value)}
                                  onBlur={() => handleQuantityBlur(subcategory)}
                                  onKeyDown={(e) => handleQuantityKeyDown(e, subcategory)}
                                  className="w-20 h-8"
                                  autoFocus
                                />
                              ) : (
                                <span
                                  className={isLocked ? "" : "cursor-text hover:bg-muted rounded px-2 py-1"}
                                  onClick={() => !isLocked && handleQuantityEdit(subcategory.id, quantity)}
                                >
                                  {quantity}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {formatCurrency(subtotal)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex justify-between items-center pt-2 border-t">
                  <span className="text-sm font-medium">Total Budget:</span>
                  <span className="text-sm font-semibold">
                    {formatCurrency(calculateEstimateTotal())}
                  </span>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Vendor Bid Tab */}
          <TabsContent value="vendor-bid" className="flex-1 overflow-auto mt-4">
            {availableBids.length === 0 ? (
              <div className="space-y-4">
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm text-muted-foreground">
                    No bids available for this cost code yet.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    You can still enter manual pricing in the budget table.
                  </p>
                </div>
                <div className="flex justify-between items-center pt-2 border-t">
                  <span className="text-sm font-medium">Total Budget:</span>
                  <span className="text-sm font-semibold">$0.00</span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12"></TableHead>
                        <TableHead>Cost Code</TableHead>
                        <TableHead>Vendor</TableHead>
                        <TableHead>Proposal</TableHead>
                        <TableHead>Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {availableBids.map((bid) => {
                        const subtotal = bid.price || 0;
                        
                        return (
                          <TableRow 
                            key={bid.id}
                            className={`${isLocked ? '' : 'cursor-pointer'} ${
                              selectedBidId === bid.id ? 'bg-muted' : ''
                            }`}
                            onClick={() => !isLocked && setSelectedBidId(bid.id)}
                          >
                            <TableCell>
                              <Checkbox
                                checked={selectedBidId === bid.id}
                                disabled={isLocked}
                                onCheckedChange={(checked) => !isLocked && checked && setSelectedBidId(bid.id)}
                              />
                            </TableCell>
                            <TableCell className="text-sm">{costCode.code}</TableCell>
                            <TableCell className="text-sm">
                              {bid.companies?.company_name || 'Unknown Company'}
                            </TableCell>
                            <TableCell className="text-sm">
                              {bid.proposals && bid.proposals.length > 0 ? (
                                <div className="flex items-center space-x-2">
                                  {bid.proposals.map((fileName, idx) => {
                                    const IconComponent = getFileIcon(fileName);
                                    const iconColorClass = getFileIconColor(fileName);
                                    return (
                                      <Tooltip key={idx}>
                                        <TooltipTrigger asChild>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openProposalFile(fileName);
                                            }}
                                            className={`${iconColorClass} transition-colors p-1 hover:scale-110`}
                                          >
                                            <IconComponent className="h-4 w-4" />
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <p>View {fileName.split('.').pop()?.toUpperCase()} file - {fileName}</p>
                                        </TooltipContent>
                                      </Tooltip>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {formatCurrency(subtotal)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {/* Allocation Mode Toggle */}
                {hasMultipleLots && selectedBidId && selectedBidPrice > 0 && (
                  <div className="border rounded-lg bg-muted/50 p-3 space-y-2">
                    <div className="text-sm font-medium">Allocation Mode</div>
                    <RadioGroup
                      value={allocationMode}
                      onValueChange={(val) => setAllocationMode(val as 'full' | 'per-lot')}
                      className="grid grid-cols-2 gap-3"
                    >
                      <label htmlFor="alloc-full" className={`flex items-center gap-2 rounded-md border p-2.5 cursor-pointer transition-colors ${allocationMode === 'full' ? 'border-primary bg-primary/5' : 'border-border'}`}>
                        <RadioGroupItem value="full" id="alloc-full" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium">Full amount</div>
                          <div className="text-xs text-muted-foreground">{formatCurrency(selectedBidPrice)}</div>
                        </div>
                      </label>
                      <label htmlFor="alloc-per-lot" className={`flex items-center gap-2 rounded-md border p-2.5 cursor-pointer transition-colors ${allocationMode === 'per-lot' ? 'border-primary bg-primary/5' : 'border-border'}`}>
                        <RadioGroupItem value="per-lot" id="alloc-per-lot" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium">Divide by {lotCount} lots</div>
                          <div className="text-xs text-muted-foreground">{formatCurrency(selectedBidPrice)} ÷ {lotCount} = {formatCurrency(perLotAmount)}/lot</div>
                        </div>
                      </label>
                    </RadioGroup>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 border-t">
                  <span className="text-sm font-medium">
                    {hasMultipleLots && selectedBidId && allocationMode === 'per-lot' ? 'Total Budget (per lot):' : 'Total Budget:'}
                  </span>
                  <span className="text-sm font-semibold">
                    {selectedBidId 
                      ? formatCurrency(displayAmount)
                      : '$0.00'
                    }
                  </span>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Manual Tab */}
          <TabsContent value="manual" className="flex-1 overflow-auto mt-4">
            <div className="space-y-4">
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-left">Notes</TableHead>
                      <TableHead className="text-left w-32">Unit Price</TableHead>
                      <TableHead className="text-center w-16">Unit</TableHead>
                      <TableHead className="text-left w-24">Quantity</TableHead>
                      <TableHead className="text-left w-32">Total</TableHead>
                      <TableHead className="w-12 text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {manualLines.map((line, idx) => {
                      const qty = parseFloat(line.quantityInput) || 0;
                      const price = parseFloat(line.unitPriceInput) || 0;
                      const lineTotal = qty * price;
                      return (
                        <TableRow key={line.tempId}>
                          <TableCell className="text-sm">
                            <Input
                              type="text"
                              value={line.notes}
                              onChange={(e) =>
                                setManualLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, notes: e.target.value } : l))
                                )
                              }
                              className="h-8 min-w-[140px]"
                              placeholder="Notes…"
                              disabled={isLocked}
                              readOnly={isLocked}
                            />
                          </TableCell>
                          <TableCell className="text-sm">
                            <Input
                              type="number"
                              value={line.unitPriceInput}
                              onChange={(e) =>
                                setManualLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, unitPriceInput: e.target.value } : l))
                                )
                              }
                              className="w-24 h-8"
                              disabled={isLocked}
                              readOnly={isLocked}
                            />
                          </TableCell>
                          <TableCell className="text-sm text-center whitespace-nowrap w-16">
                            <Select
                              value={line.unitOfMeasure || undefined}
                              onValueChange={(value) =>
                                setManualLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, unitOfMeasure: value } : l))
                                )
                              }
                              disabled={isLocked}
                            >
                              <SelectTrigger className="h-8 w-full px-2">
                                <SelectValue placeholder="—" />
                              </SelectTrigger>
                              <SelectContent>
                                {MANUAL_UNIT_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-sm">
                            <Input
                              type="number"
                              value={line.quantityInput}
                              onChange={(e) =>
                                setManualLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, quantityInput: e.target.value } : l))
                                )
                              }
                              className="w-20 h-8"
                              disabled={isLocked}
                              readOnly={isLocked}
                            />
                          </TableCell>
                          <TableCell className="text-sm font-medium text-left whitespace-nowrap">
                            {formatCurrency(lineTotal)}
                          </TableCell>
                          <TableCell className="text-center">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 mx-auto"
                                  disabled={isLocked}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() =>
                                    setManualLines((prev) => {
                                      const next = [...prev];
                                      next.splice(idx + 1, 0, newManualLine());
                                      return next;
                                    })
                                  }
                                >
                                  Add Row
                                </DropdownMenuItem>
                                {manualLines.length > 1 && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() =>
                                      setManualLines((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                  >
                                    Delete Row
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {/* Manual Allocation Mode Toggle */}
              {hasMultipleLots && manualTotalAmount > 0 && (
                <div className="border rounded-lg bg-muted/50 p-3 space-y-2">
                  <div className="text-sm font-medium">Allocation Mode</div>
                  <RadioGroup
                    value={manualAllocationMode}
                    onValueChange={(val) => setManualAllocationMode(val as 'full' | 'per-lot')}
                    className="grid grid-cols-2 gap-3"
                  >
                    <label htmlFor="manual-alloc-full" className={`flex items-center gap-2 rounded-md border p-2.5 cursor-pointer transition-colors ${manualAllocationMode === 'full' ? 'border-primary bg-primary/5' : 'border-border'}`}>
                      <RadioGroupItem value="full" id="manual-alloc-full" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium">Full amount</div>
                        <div className="text-xs text-muted-foreground">{formatCurrency(manualTotalAmount)}</div>
                      </div>
                    </label>
                    <label htmlFor="manual-alloc-per-lot" className={`flex items-center gap-2 rounded-md border p-2.5 cursor-pointer transition-colors ${manualAllocationMode === 'per-lot' ? 'border-primary bg-primary/5' : 'border-border'}`}>
                      <RadioGroupItem value="per-lot" id="manual-alloc-per-lot" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium">Divide by {lotCount} lots</div>
                        <div className="text-xs text-muted-foreground">{formatCurrency(manualTotalAmount)} ÷ {lotCount} = {formatCurrency(manualPerLotAmount)}/lot</div>
                      </div>
                    </label>
                  </RadioGroup>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t">
                <span className="text-sm font-medium">
                  {hasMultipleLots && manualAllocationMode === 'per-lot' ? 'Total Budget (per lot):' : 'Total Budget:'}
                </span>
                <span className="text-sm font-semibold">
                  {formatCurrency(manualDisplayAmount)}
                </span>
              </div>
            </div>
          </TabsContent>

          {/* Purchase Orders Tab */}
          <TabsContent value="purchase-orders" className="flex-1 overflow-auto mt-4">
            {activeTab === 'purchase-orders' && (
              <BudgetDetailsPurchaseOrderTab 
                projectId={projectId} 
                costCodeId={costCode.id} 
                lotCount={lotCount}
                isLocked={isLocked}
                budgetItemUnitPrice={budgetItem.unit_price}
                savedAllocationMode={budgetItem.budget_source === 'purchase-orders' ? budgetItem.po_allocation_mode : null}
                onAllocationChange={(mode, amount) => {
                  setPoAllocationMode(mode);
                  setPoAllocationAmount(amount);
                }}
              />
            )}
          </TabsContent>

          {/* Historical Tab */}
          <TabsContent value="historical" className="flex-1 overflow-auto mt-4">
            <div className="space-y-4">
              {historicalProjects.length === 0 ? (
                <>
                  <div className="text-center py-6 space-y-2">
                    <p className="text-sm text-muted-foreground">
                      No historical projects with actual costs available.
                    </p>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t">
                    <span className="text-sm font-medium">Total Budget:</span>
                    <span className="text-sm font-semibold">$0.00</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-3">
                    <div>
                      <Label className="text-sm font-medium">Select a Historical Project</Label>
                      <Select
                        value={selectedHistoricalProjectId || ''}
                        onValueChange={(val) => setSelectedHistoricalProjectId(val || null)}
                        disabled={isLocked}
                      >
                        <SelectTrigger className="mt-1.5">
                          <SelectValue placeholder="Choose a project..." />
                        </SelectTrigger>
                        <SelectContent>
                          {historicalProjects.map((project: any) => (
                            <SelectItem key={project.id} value={project.id}>
                              {project.address}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedHistoricalProjectId && (
                      <div className="border rounded-lg overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Cost Code</TableHead>
                              <TableHead>Description</TableHead>
                              <TableHead className="text-right">Actual Cost</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            <TableRow>
                              <TableCell className="text-sm">{costCode.code}</TableCell>
                              <TableCell className="text-sm">{costCode.name}</TableCell>
                              <TableCell className="text-sm text-right font-medium">
                                {historicalCostForCode > 0 
                                  ? formatCurrency(historicalCostForCode) 
                                  : <span className="text-muted-foreground">No data</span>
                                }
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center pt-2 border-t">
                    <span className="text-sm font-medium">Total Budget:</span>
                    <span className="text-sm font-semibold">
                      {formatCurrency(historicalCostForCode)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {isLocked ? 'Close' : 'Cancel'}
          </Button>
          <Button 
            onClick={handleApply} 
            disabled={isLocked || isUpdating || isBidLoading || !canApplyTab}
          >
            {isUpdating || isBidLoading ? 'Applying...' : 'Apply'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
