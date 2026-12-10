import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyUsers } from "@/hooks/useCompanyUsers";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";

interface Props { projectId: string }

/** Everyone in the company has access by default; a row in project_access_exclusions turns one person off for this job. */
export function ProjectEmployeeAccessTab({ projectId }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { users, isLoading: usersLoading } = useCompanyUsers();
  const queryKey = ["project-access-exclusions", projectId];

  const { data: excluded = new Set<string>(), isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("project_access_exclusions").select("user_id").eq("project_id", projectId);
      if (error) throw error;
      return new Set<string>((data || []).map((r: any) => r.user_id));
    },
    enabled: !!projectId,
  });

  const sorted = useMemo(() => [...users]
    .filter((u, i, a) => a.findIndex((x) => x.id === u.id) === i)
    .sort((a, b) => `${a.first_name || ""} ${a.last_name || ""}`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`, undefined, { sensitivity: "base" })), [users]);

  const toggle = useMutation({
    mutationFn: async ({ userId, hasAccess }: { userId: string; hasAccess: boolean }) => {
      const t = (supabase as any).from("project_access_exclusions");
      const { error } = hasAccess
        ? await t.delete().eq("project_id", projectId).eq("user_id", userId)
        : await t.insert({ project_id: projectId, user_id: userId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["project-access-exclusions-mine"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: () => toast({ title: "Error", description: "Could not update access", variant: "destructive" }),
  });

  if (usersLoading || isLoading) return <div className="p-4 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Uncheck anyone who should not see this job.</p>
      <div className="border rounded-md max-h-[400px] overflow-y-auto divide-y">
        {sorted.map((u) => {
          const hasAccess = u.role === "owner" || !excluded.has(u.id);
          return (
            <label key={u.id} className="flex items-center gap-3 px-3 h-9 text-sm cursor-pointer">
              <Checkbox
                checked={hasAccess}
                disabled={u.role === "owner" || toggle.isPending}
                onCheckedChange={(v) => toggle.mutate({ userId: u.id, hasAccess: !!v })}
              />
              <span className="truncate">{`${u.first_name || ""} ${u.last_name || ""}`.trim() || u.email}</span>
              {u.role === "owner" && <span className="text-xs text-muted-foreground">(Owner — always has access)</span>}
            </label>
          );
        })}
      </div>
    </div>
  );
}
