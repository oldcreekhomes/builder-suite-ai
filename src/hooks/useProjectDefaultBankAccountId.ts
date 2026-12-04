import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDefaultBankAccountId } from "./useDefaultBankAccountId";

/**
 * Resolves the default bank account id for a transaction with this resolution order:
 *   1. Per-project override (project_default_bank_accounts)
 *   2. Tenant-wide global default (accounts.is_default_bank = true)
 *   3. null
 *
 * When projectId is undefined (company-overhead transaction), only the global
 * default applies.
 */
export function useProjectDefaultBankAccountId(projectId?: string | null): string | null {
  const globalDefault = useDefaultBankAccountId();

  const { data: projectDefault, isPending: projectPending } = useQuery({
    queryKey: ["project-default-bank-account", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_default_bank_accounts" as any)
        .select("account_id")
        .eq("project_id", projectId as string)
        .maybeSingle();
      if (error) throw error;
      return (data as any)?.account_id as string | null | undefined;
    },
  });

  // Accounts unchecked for this project must never be auto-selected.
  const { data: excludedIds, isPending: exclusionsPending } = useQuery({
    queryKey: ["project-account-exclusions-ids", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_account_exclusions" as any)
        .select("account_id")
        .eq("project_id", projectId as string);
      if (error) throw error;
      return ((data as any[]) ?? []).map((r) => r.account_id as string);
    },
  });

  if (!projectId) return globalDefault ?? null;
  // Wait for the project settings so the company default never fills the box first.
  if (projectPending || exclusionsPending) return null;
  if (projectDefault) return projectDefault;
  if (globalDefault && !(excludedIds ?? []).includes(globalDefault)) return globalDefault;
  return null;
}
