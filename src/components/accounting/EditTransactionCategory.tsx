import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AccountSearchInputInline } from "@/components/AccountSearchInputInline";
import { CostCodeSearchInput } from "@/components/CostCodeSearchInput";
import { toast } from "@/hooks/use-toast";
import { batchedIn } from "@/lib/supabasePaginate";

type CategoryLine = { id: string; parentId: string; sourceType: string; project_id: string | null; amount: number; memo: string | null; account_id: string | null; cost_code_id: string | null; label: string };

export function EditTransactionCategory({ sourceType, sourceId, journalEntryId, onClose, onSaved, autoSave = false }: {
  sourceType: string; sourceId: string; journalEntryId: string; onClose: () => void; onSaved: (label: string) => void; autoSave?: boolean;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [kind, setKind] = useState<"account" | "cost_code">("account");
  const [text, setText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const queryClient = useQueryClient();
  const { data: lines = [], isLoading, error } = useQuery({
    queryKey: ["transaction-category-lines", sourceType, sourceId, journalEntryId],
    queryFn: async (): Promise<CategoryLine[]> => {
      let type = sourceType;
      let parentIds = [sourceId];
      if (type === "bill_payment" || type === "consolidated_bill_payment") {
        const { data: allocations, error } = await supabase.from("bill_payment_allocations").select("bill_id").eq("bill_payment_id", sourceId);
        if (error) throw error;
        parentIds = allocations?.length ? [...new Set(allocations.map(a => a.bill_id))] : type === "bill_payment" ? [sourceId] : [];
        type = "bill";
      }
      const tables = { credit_card: ["credit_card_lines", "credit_card_id"], check: ["check_lines", "check_id"], deposit: ["deposit_lines", "deposit_id"], bill: ["bill_lines", "bill_id"], manual: ["journal_entry_lines", "journal_entry_id"] };
      const mapping = tables[type];
      if (!mapping || !parentIds.length) throw new Error("No editable allocations found for this transaction.");
      if (type === "manual") parentIds = [journalEntryId];
      const [table, parent] = mapping;
      const raw = await batchedIn<any>(ids => supabase.from(table as any).select("*").in(parent, ids).order("line_number"), parentIds);
      const accountIds = [...new Set(raw.map(l => l.account_id).filter(Boolean))] as string[];
      const codeIds = [...new Set(raw.map(l => l.cost_code_id).filter(Boolean))] as string[];
      const [accounts, codes] = await Promise.all([
        batchedIn<any>(ids => supabase.from("accounts").select("id, code, name").in("id", ids), accountIds),
        batchedIn<any>(ids => supabase.from("cost_codes").select("id, code, name").in("id", ids), codeIds),
      ]);
      const categories = new Map([...accounts, ...codes].map(a => [a.id, `${a.code} - ${a.name}`]));
      return raw.map(l => ({ ...l, parentId: l[parent], sourceType: type, amount: type === "manual" ? Math.abs(Number(l.debit) - Number(l.credit)) : Number(l.amount), label: categories.get(l.cost_code_id || l.account_id) || "Unassigned" }));
    },
  });
  const selected = lines.find(l => l.id === selectedId) || (lines.length === 1 ? lines[0] : undefined);
  const chooseLine = (id: string) => { setSelectedId(id); setText(""); setCategoryId(""); };
  const save = async (nextId = categoryId, nextText = text) => {
    if (!selected || !nextId || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const { error } = await supabase.rpc("update_transaction_category", {
        p_source_type: selected.sourceType, p_source_id: selected.parentId, p_line_id: selected.id,
        p_account_id: kind === "account" ? nextId : null, p_cost_code_id: kind === "cost_code" ? nextId : null,
      });
      if (error) throw error;
      await Promise.all(["account-transactions", "balance-sheet", "income-statement", "job-costs", "project-budgets", "job-cost-actual-details", "credit-cards", "checks", "deposits", "bills", "bills-for-approval-v3", "bills-for-payment", "journal-entries", "transaction-category-lines"].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      toast({ title: "Category Updated", description: "The account/category has been updated. Amounts are unchanged." });
      onSaved(lines[0].id === selected.id ? nextText : lines[0].label);
    } catch (err) {
      toast({ title: "Cannot update category", description: err instanceof Error ? err.message : (err as any)?.message || "Please try again.", variant: "destructive" });
    } finally { savingRef.current = false; setSaving(false); }
  };
  return <div className="space-y-4">
    {isLoading ? <p className="text-sm text-muted-foreground">Loading allocations…</p> : error ? <p className="text-sm text-destructive">{error.message}</p> : <>
      <p className="text-sm text-muted-foreground">Change an allocation’s account or cost code. Amounts stay the same.</p>
      {lines.length > 1 && <Select value={selectedId} onValueChange={chooseLine} disabled={saving}>
        <SelectTrigger aria-label="Allocation"><SelectValue placeholder="Choose allocation" /></SelectTrigger>
        <SelectContent>{lines.map((l, i) => <SelectItem key={l.id} value={l.id}>{i + 1}. {l.label} · ${l.amount.toFixed(2)}</SelectItem>)}</SelectContent>
      </Select>}
      {selected && <>
        <div className="rounded-md border p-3 text-sm"><div>{selected.label} · ${selected.amount.toFixed(2)}</div><div className="text-muted-foreground break-words">{selected.memo}</div></div>
        <Select value={kind} onValueChange={(v: "account" | "cost_code") => { setKind(v); setText(""); setCategoryId(""); }} disabled={saving}>
          <SelectTrigger aria-label="Category type"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="account">Account</SelectItem><SelectItem value="cost_code" disabled={!selected.project_id}>Cost Code</SelectItem></SelectContent>
        </Select>
        <fieldset disabled={saving}>
          {kind === "account" ? <AccountSearchInputInline value={text} onChange={v => { setText(v); setCategoryId(""); }} projectId={selected.project_id || undefined} placeholder="Search account" onAccountSelect={a => { setText(`${a.code} - ${a.name}`); setCategoryId(a.id); if (autoSave) void save(a.id, `${a.code} - ${a.name}`); }} />
            : <CostCodeSearchInput value={text} onChange={v => { setText(v); setCategoryId(""); }} placeholder="Search cost code" onCostCodeSelect={c => { setText(`${c.code} - ${c.name}`); setCategoryId(c.id); if (autoSave) void save(c.id, `${c.code} - ${c.name}`); }} />}
        </fieldset>
      </>}
    </>}
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={() => void save()} disabled={saving || !selected || !categoryId}>{saving ? "Saving…" : "Save"}</Button></div>
  </div>;
}