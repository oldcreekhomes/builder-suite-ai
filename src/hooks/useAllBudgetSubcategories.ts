import { useQuery } from '@tanstack/react-query';
import { fetchBudgetSubcategoryTotals } from '@/lib/budgetSubcategoryTotals';

export function useAllBudgetSubcategories(budgetItems: any[], projectId: string) {
  // Sort item IDs to create stable query key
  const itemIds = [...budgetItems.map(item => item.id)].sort();
  
  return useQuery({
    queryKey: ['all-budget-subcategories', projectId, itemIds],
    queryFn: async () => {
      return fetchBudgetSubcategoryTotals(budgetItems, projectId);
    },
    enabled: !!projectId && budgetItems.length > 0,
    placeholderData: (prev) => prev,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
