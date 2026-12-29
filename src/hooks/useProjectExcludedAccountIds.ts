import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Accounts turned off (unchecked) in one job's Chart of Accounts. */
export function useProjectExcludedAccountIds(projectId?: string | null) {
  return useQuery({
    queryKey: ["project-account-exclusions", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_account_exclusions")
        .select("account_id")
        .eq("project_id", projectId as string);
      if (error) throw error;
      return new Set((data ?? []).map((r: { account_id: string }) => r.account_id));
    },
  });
}
