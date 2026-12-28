import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { estimateBudgetAmounts } from '@/lib/estimateBudget';

type BudgetSource = 'estimate' | 'vendor-bid' | 'manual' | 'historical' | 'settings' | 'actual' | 'purchase-orders';

interface UpdateBudgetSourceParams {
  budgetItemId: string;
  source: BudgetSource;
  historicalProjectId?: string | null;
  historicalLotId?: string | null;
  manualQuantity?: number | null;
  manualUnitPrice?: number | null;
  poAllocationMode?: 'full' | 'per-lot';
  estimateTotal?: number;
}

export function useBudgetSourceUpdate(projectId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateSourceMutation = useMutation({
    mutationFn: async (params: UpdateBudgetSourceParams) => {
      const updateData: any = {
        budget_source: params.source,
      };

      // Clear conflicting data based on source
      if (params.source === 'historical') {
        updateData.historical_project_id = params.historicalProjectId;
        updateData.historical_lot_id = params.historicalLotId || null;
        updateData.selected_bid_id = null;
        if (params.manualQuantity !== undefined && params.manualQuantity !== null) {
          updateData.quantity = params.manualQuantity;
        }
        if (params.manualUnitPrice !== undefined && params.manualUnitPrice !== null) {
          updateData.unit_price = params.manualUnitPrice;
        }
      } else if (params.source === 'vendor-bid') {
        updateData.historical_project_id = null;
      } else if (params.source === 'manual') {
        updateData.selected_bid_id = null;
        updateData.historical_project_id = null;
        updateData.historical_lot_id = null;
        if (params.manualQuantity !== undefined) {
          updateData.quantity = params.manualQuantity;
        }
        if (params.manualUnitPrice !== undefined) {
          updateData.unit_price = params.manualUnitPrice;
        }
      } else if (params.source === 'purchase-orders') {
        updateData.po_allocation_mode = params.poAllocationMode ?? 'full';
        updateData.selected_bid_id = null;
        updateData.historical_project_id = null;
        updateData.historical_lot_id = null;
        if (params.manualQuantity !== undefined) {
          updateData.quantity = params.manualQuantity;
        }
        if (params.manualUnitPrice !== undefined) {
          updateData.unit_price = params.manualUnitPrice;
        }
      } else if (params.source === 'settings' || params.source === 'estimate') {
        updateData.selected_bid_id = null;
        updateData.historical_project_id = null;
        updateData.historical_lot_id = null;
        if (params.source === 'estimate' && params.estimateTotal !== undefined) {
          Object.assign(updateData, estimateBudgetAmounts(params.estimateTotal));
        }
      }

      const { error } = await supabase
        .from('project_budgets')
        .update(updateData)
        .eq('id', params.budgetItemId);

      if (error) throw error;
    },
    onSuccess: (_, params) => {
      queryClient.invalidateQueries({ queryKey: ['project-budgets', projectId] });
      queryClient.invalidateQueries({ queryKey: ['job-costs'] });
      
      const sourceLabels: Record<BudgetSource, string> = {
        'estimate': 'Estimate',
        'vendor-bid': 'Vendor Bid',
        'manual': 'Manual',
        'historical': 'Historical',
        'settings': 'Settings',
        'actual': 'Actual',
        'purchase-orders': 'Purchase Orders'
      };

      toast({
        title: "Budget source updated",
        description: `Now using ${sourceLabels[params.source]} for this budget item`,
      });
    },
    onError: (error) => {
      console.error('Error updating budget source:', error);
      toast({
        title: "Error",
        description: "Failed to update budget source",
        variant: "destructive",
      });
    }
  });

  return {
    updateSource: updateSourceMutation.mutate,
    isUpdating: updateSourceMutation.isPending
  };
}
