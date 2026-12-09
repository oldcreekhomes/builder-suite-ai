import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaidConnectButton, invokePlaid } from "@/components/banking/PlaidConnectButton";

const NONE = "none";
const fmt = (n: number | null) =>
  n == null ? "" : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Project-level banking: Cash Position visibility and the live bank account link. */
export function ProjectBankingTab({ projectId }: { projectId: string; onSaved?: () => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["project-banking", projectId],
    queryFn: async () => {
      const [{ data: proj, error: pe }, { data: accts, error: ae }, { data: conns }, { data: projects }] = await Promise.all([
        (supabase as any).from("projects").select("show_in_cash_position").eq("id", projectId).single(),
        (supabase as any).from("bank_connection_accounts").select("id, connection_id, project_id, name, mask, current_balance").order("mask"),
        (supabase as any).from("bank_connections").select("id, institution_name"),
        (supabase as any).from("projects").select("id, address"),
      ]);
      if (pe) throw pe;
      if (ae) throw ae;
      const inst = new Map(((conns || []) as any[]).map((c) => [c.id, c.institution_name]));
      const addr = new Map(((projects || []) as any[]).map((p) => [p.id, (p.address || "").split(",")[0]]));
      return {
        show: proj?.show_in_cash_position !== false,
        accounts: ((accts || []) as any[]).map((a) => ({
          ...a,
          institution: inst.get(a.connection_id) || "Bank",
          usedBy: a.project_id && a.project_id !== projectId ? addr.get(a.project_id) || "another job" : null,
        })),
      };
    },
  });

  const [show, setShow] = useState(true);
  const [linked, setLinked] = useState<string>(NONE);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!data) return;
    setShow(data.show);
    setLinked(data.accounts.find((a) => a.project_id === projectId)?.id ?? NONE);
  }, [data, projectId]);

  const persist = async (nextShow: boolean, nextLinked: string, rollback: () => void) => {
    setSaving(true);
    const { error } = await (supabase.rpc as any)("set_project_banking", {
      p_project_id: projectId,
      p_show: nextShow,
      p_bank_account_row_id: nextLinked === NONE ? null : nextLinked,
    });
    setSaving(false);
    if (error) {
      rollback();
      return toast.error(error.message);
    }
    toast.success("Saved");
    ["project-banking", "project-cash-position", "bank-connection-accounts", "projects"].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] }),
    );
  };

  const onToggleShow = (v: boolean) => {
    const prev = show;
    setShow(v);
    persist(v, linked, () => setShow(prev));
  };

  const onChangeLinked = (v: string) => {
    const prev = linked;
    setLinked(v);
    persist(show, v, () => setLinked(prev));
  };

  const [syncing, setSyncing] = useState(false);
  const reload = () =>
    ["project-banking", "project-cash-position", "bank-connection-accounts"].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] }),
    );
  const refreshBalances = async () => {
    setSyncing(true);
    try {
      await invokePlaid({ action: "refresh" });
      toast.success("Balances refreshed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      reload();
      setSyncing(false);
    }
  };

  if (isLoading || !data) return <p className="text-sm text-muted-foreground py-4">Loading…</p>;

  return (
    <div className="space-y-6 py-2">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <Label htmlFor="show-cash-position" className="text-sm font-normal cursor-pointer">Show on Cash Position</Label>
          <p className="text-xs text-muted-foreground">Include this job on Cash Position and its totals on every dashboard</p>
        </div>
        <Switch id="show-cash-position" checked={show} onCheckedChange={onToggleShow} disabled={saving} />
      </div>

      {show && (
      <div className="space-y-2">
        <Label>Live bank account</Label>
        <p className="text-xs text-muted-foreground">Cash Position shows this account's live bank balance for the job</p>
        <Select value={linked} onValueChange={onChangeLinked} disabled={saving}>
          <SelectTrigger aria-label="Live bank account"><SelectValue /></SelectTrigger>
          <SelectContent className="z-[100] bg-popover">
            <SelectItem value={NONE}>None</SelectItem>
            {data.accounts.map((a) => (
              <SelectItem key={a.id} value={a.id} disabled={!!a.usedBy}>
                {a.institution} · {a.name}{a.mask ? ` …${a.mask}` : ""} · {fmt(a.current_balance)}
                {a.usedBy ? ` (Used by ${a.usedBy})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2 pt-1">
          <PlaidConnectButton connected={data.accounts.length > 0} onConnected={reload} />
          <Button variant="outline" size="sm" className="h-9" onClick={refreshBalances} disabled={syncing}>
            <RefreshCw className={`h-4 w-4 mr-1 ${syncing ? "animate-spin" : ""}`} />
            Refresh Balances
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Missing an account? Click {data.accounts.length > 0 ? "Add Bank" : "Connect Bank"}, sign in to the bank and check that account. Existing job links are kept.
        </p>
      </div>
      )}

    </div>
  );
}
