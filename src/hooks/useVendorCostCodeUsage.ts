import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface VendorCostCodeUsage {
  id: string;
  count: number;
}

/** Cost codes this vendor's past bills were coded to, most used first. */
export function useVendorCostCodeUsage(vendorId?: string | null) {
  return useQuery({
    queryKey: ["vendor-cost-code-usage", vendorId],
    enabled: !!vendorId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<VendorCostCodeUsage[]> => {
      const { data, error } = await supabase
        .from("bill_lines")
        .select("cost_code_id, bills!inner(vendor_id)")
        .eq("bills.vendor_id", vendorId!)
        .not("cost_code_id", "is", null)
        .limit(1000);
      if (error) throw error;
      const counts = new Map<string, number>();
      (data || []).forEach((r: any) => {
        counts.set(r.cost_code_id, (counts.get(r.cost_code_id) || 0) + 1);
      });
      return Array.from(counts, ([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
    },
  });
}
