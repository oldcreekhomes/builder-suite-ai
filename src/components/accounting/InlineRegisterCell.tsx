import { ReactNode, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateInputPicker } from "@/components/ui/date-input-picker";
import { VendorSearchInput } from "@/components/VendorSearchInput";
import { EditTransactionCategory } from "./EditTransactionCategory";
import { getTransactionDescription } from "@/lib/transactionDescription";
import { toast } from "@/hooks/use-toast";

export type RegisterField = "date" | "name" | "account" | "description" | "amount";
export const registerQueryKeys = ["account-transactions", "transaction-category-lines", "register-edit", "balance-sheet", "income-statement", "job-costs", "project-budgets", "job-cost-actual-details", "credit-cards", "checks", "deposits", "bills", "bills-for-approval-v3", "bills-for-payment", "journal-entries"];
const mapping = {
  credit_card: ["credit_cards", "credit_card_lines", "credit_card_id", "transaction_date", "vendor"],
  check: ["checks", "check_lines", "check_id", "check_date", "pay_to"],
  deposit: ["deposits", "deposit_lines", "deposit_id", "deposit_date", "company_name"],
  bill: ["bills", "bill_lines", "bill_id", "bill_date", "vendor_id"],
  manual: ["journal_entries", "journal_entry_lines", "journal_entry_id", "entry_date", "description"],
};

export function InlineRegisterCell({ field, transaction, locked, children }: {
  field: RegisterField; transaction: { source_type: string; source_id: string; journal_entry_id: string; line_id: string; reference: string | null }; locked: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const supported = !!mapping[transaction.source_type] || (field === "account" && ["bill_payment", "consolidated_bill_payment"].includes(transaction.source_type));
  const label = field === "account" ? "Account / Category" : field[0].toUpperCase() + field.slice(1);
  if (locked || !supported) return <span className="block truncate" title={locked ? "Closed or reconciled transaction, or editing permission required" : "Use the payment editor to preserve bill allocations"}>{children}</span>;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button type="button" aria-label={`Edit ${label}`} className="group flex w-full items-center gap-1 text-left rounded-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={e => e.stopPropagation()}>
      <span className="min-w-0 flex-1 truncate">{children}</span><Pencil className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
    </button></PopoverTrigger>
    <PopoverContent align="start" className="w-96 z-[70]" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      {open && (field === "account" ? <EditTransactionCategory sourceType={transaction.source_type} sourceId={transaction.source_id} journalEntryId={transaction.journal_entry_id} onClose={() => setOpen(false)} onSaved={() => setOpen(false)} autoSave /> : <RegisterFieldEditor field={field} transaction={transaction} onClose={() => setOpen(false)} />)}
    </PopoverContent>
  </Popover>;
}

function RegisterFieldEditor({ field, transaction, onClose }: { field: Exclude<RegisterField, "account">; transaction: Parameters<typeof InlineRegisterCell>[0]["transaction"]; onClose: () => void }) {
  const [selectedId, setSelectedId] = useState("");
  const [value, setValue] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const sourceId = transaction.source_type === "manual" ? transaction.journal_entry_id : transaction.source_id;
  const [table, lineTable, parent, dateCol, nameCol] = mapping[transaction.source_type];
  const { data, isLoading, error } = useQuery({
    queryKey: ["register-edit", transaction.source_type, sourceId, field], staleTime: 0,
    queryFn: async () => {
      const [header, detail] = await Promise.all([
        supabase.from(table as any).select("*").eq("id", sourceId).single(),
        supabase.from(lineTable as any).select("*").eq(parent, sourceId).order("line_number"),
      ]);
      if (header.error) throw header.error;
      if (detail.error) throw detail.error;
      if (!detail.data?.length) throw new Error("No editable allocations found.");
      return { header: header.data as any, lines: detail.data as any[] };
    },
  });
  const selected = data?.lines.find(l => l.id === selectedId) || data?.lines.find(l => transaction.source_type === "manual" && l.id === transaction.line_id) || data?.lines[0];
  const expected = !data ? "" : field === "date" ? data.header[dateCol] : field === "name" ? data.header[nameCol] || "" : field === "description" ? selected?.memo || "" : transaction.source_type === "manual" ? String(Math.abs(Number(selected?.debit) - Number(selected?.credit))) : String(selected?.amount);
  const shown = value ?? (field === "description" ? getTransactionDescription(expected) : field === "amount" ? Number(expected || 0).toFixed(2) : expected);
  const save = async (next = shown) => {
    if (!selected || busy.current || !next.trim()) return;
    if (field !== "description" && next === expected) { onClose(); return; }
    if (field === "description" && next === getTransactionDescription(expected)) { onClose(); return; }
    busy.current = true; setSaving(true);
    try {
      const { error } = await supabase.rpc("update_register_field", { p_source_type: transaction.source_type, p_source_id: sourceId, p_line_id: selected.id, p_field: field, p_value: next, p_expected: expected });
      if (error) throw error;
      await Promise.all(registerQueryKeys.map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      toast({ title: "Transaction updated" }); onClose();
    } catch (err) { toast({ title: "Cannot save transaction", description: (err as any)?.message || "Please try again.", variant: "destructive" }); }
    finally { busy.current = false; setSaving(false); }
  };
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading transaction…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <div className="space-y-3">
    <p className="text-sm font-medium">Edit {field[0].toUpperCase() + field.slice(1)}</p>
    {(field === "amount" || field === "description") && data.lines.length > 1 && <>
      <p className="text-sm text-muted-foreground">Choose the split to edit. Other splits stay unchanged.</p>
      <Select value={selected?.id} onValueChange={id => { setSelectedId(id); setValue(undefined); }} disabled={saving}>
        <SelectTrigger aria-label="Allocation"><SelectValue /></SelectTrigger><SelectContent>{data.lines.map((l, i) => <SelectItem key={l.id} value={l.id}>{i + 1}. {getTransactionDescription(l.memo) || "Allocation"} · ${Number(transaction.source_type === "manual" ? Math.abs(l.debit - l.credit) : l.amount).toFixed(2)}</SelectItem>)}</SelectContent>
      </Select>
    </>}
    <fieldset disabled={saving}>
      {field === "date" ? <DateInputPicker label="Transaction date" date={shown ? new Date(`${shown}T12:00:00`) : undefined} onDateChange={d => { if (d) { const next = format(d, "yyyy-MM-dd"); setValue(next); void save(next); } }} />
        : field === "name" && (transaction.source_type === "bill" || transaction.source_type === "check") ? <VendorSearchInput value={shown} onChange={setValue} placeholder="Choose name" />
        : <Input aria-label={`New ${field}`} autoFocus value={shown} inputMode={field === "amount" ? "decimal" : undefined} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} />}
    </fieldset>
    {field === "amount" && <p className="text-sm text-muted-foreground">Updates this allocation and its balancing entry together.</p>}
    <div className="flex justify-end gap-2"><Button variant="outline" size="sm" disabled={saving} onClick={onClose}>Cancel</Button><Button size="sm" disabled={saving || !shown.trim()} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Button></div>
  </div>;
}
