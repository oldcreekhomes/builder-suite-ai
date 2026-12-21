import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { listReconcilableAccounts } from "@/lib/reconcilableAccounts";

export const reconcileSettingsKey = (projectId: string | null | undefined) =>
  ["project-reconcile-settings", projectId] as const;
export const reconcilableAccountsKey = (projectId: string | null | undefined) =>
  ["project-reconcilable-accounts", projectId] as const;

/** Saves one job's Reconcile? choice for one account. */
export async function saveProjectReconcileSetting(projectId: string, accountId: string, reconcile: boolean) {
  const { error } = await supabase
    .from("project_account_reconcile_settings" as any)
    .upsert(
      { project_id: projectId, account_id: accountId, reconcile } as any,
      { onConflict: "project_id,account_id" },
    );
  if (error) throw error;
}

/** Map<account_id, reconcile> of the choices saved for this job. */
export function useProjectReconcileSettings(projectId: string | null | undefined) {
  return useQuery({
    queryKey: reconcileSettingsKey(projectId),
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_account_reconcile_settings" as any)
        .select("account_id, reconcile")
        .eq("project_id", projectId as string);
      if (error) throw error;
      const map = new Map<string, boolean>();
      for (const row of (data as any[]) ?? []) map.set(row.account_id as string, row.reconcile === true);
      return map;
    },
  });
}

export function useSetProjectReconcile(projectId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ accountId, reconcile }: { accountId: string; reconcile: boolean }) =>
      saveProjectReconcileSetting(projectId, accountId, reconcile),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reconcileSettingsKey(projectId) });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: `Failed to update Reconcile?: ${error?.message || "Unknown error"}`,
        variant: "destructive",
      });
    },
  });
}

/**
 * The accounts a job can reconcile: company-wide and job-only accounts that are
 * active, turned on for the job, and marked Reconcile? (bank and credit card
 * accounts by default).
 */
export function useProjectReconcilableAccounts(projectId: string | null | undefined) {
  const accountsQuery = useQuery({
    queryKey: reconcilableAccountsKey(projectId),
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounts")
        .select("*")
        .eq("is_active", true)
        .or(`project_id.is.null,project_id.eq.${projectId}`)
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });

  const exclusionsQuery = useQuery({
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

  const settingsQuery = useProjectReconcileSettings(projectId);

  const isReady = !!accountsQuery.data && !!exclusionsQuery.data && !!settingsQuery.data;
  const accounts = useMemo(
    () => (isReady ? listReconcilableAccounts(accountsQuery.data, settingsQuery.data, exclusionsQuery.data) : []),
    [isReady, accountsQuery.data, settingsQuery.data, exclusionsQuery.data],
  );

  return { accounts, isReady };
}
