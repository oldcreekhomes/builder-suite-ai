import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRecurringTransactions, type RecurringTransaction } from "@/hooks/useRecurringTransactions";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableRowActions } from "@/components/ui/table-row-actions";
import { AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { toDateLocal } from "@/utils/dateOnly";
import { batchedIn } from "@/lib/supabasePaginate";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CreditCardsContent } from "@/components/transactions/CreditCardsContent";
import { WriteChecksContent } from "@/components/transactions/WriteChecksContent";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useChecks } from "@/hooks/useChecks";
import { useCreditCards } from "@/hooks/useCreditCards";
import { toast } from "@/hooks/use-toast";
import { buildRecurringLines, recurringTotal } from "@/lib/recurringEntry";

const plain = (v: any) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim() || "-";

function TruncCell({ text, className = "" }: { text: string; className?: string }) {
  return (
    <TableCell className={`max-w-0 ${className}`}>
      <Tooltip>
        <TooltipTrigger asChild><span className="block truncate">{text}</span></TooltipTrigger>
        <TooltipContent className="max-w-md">{text}</TooltipContent>
      </Tooltip>
    </TableCell>
  );
}

interface RecurringTransactionsContentProps {
  projectId?: string;
}

export function RecurringTransactionsContent({ projectId }: RecurringTransactionsContentProps) {
  const { recurringTransactions, dueTransactions, isLoading, deleteRecurring, toggleActive, advanceNextDate } = useRecurringTransactions(projectId);
  const { createCheck } = useChecks();
  const { createCreditCard } = useCreditCards(projectId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [entering, setEntering] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [editing, setEditing] = useState<RecurringTransaction | null>(null);

  const { data: projectNames = {} } = useQuery({
    queryKey: ["recurring-project-names"],
    enabled: !projectId,
    queryFn: async () => {
      const { data } = await supabase.from("projects").select("id, address");
      const map: Record<string, string> = {};
      (data || []).forEach((p: any) => { map[p.id] = p.address; });
      return map;
    },
  });

  const lineIds = (kind: "account_id" | "cost_code_id") =>
    Array.from(new Set(recurringTransactions.flatMap((rt) => (rt.recurring_transaction_lines || []).map((l) => l[kind]).filter(Boolean) as string[]))).sort();
  const accountIds = lineIds("account_id"), costCodeIds = lineIds("cost_code_id");
  const { data: hitLabels = {} } = useQuery({
    queryKey: ["recurring-hit-labels", accountIds, costCodeIds],
    enabled: accountIds.length + costCodeIds.length > 0,
    queryFn: async () => {
      const map: Record<string, string> = {};
      const [accts, codes] = await Promise.all([
        accountIds.length ? batchedIn<any>((ids) => supabase.from("accounts").select("id, code, name").in("id", ids), accountIds) : [],
        costCodeIds.length ? batchedIn<any>((ids) => supabase.from("cost_codes").select("id, code, name").in("id", ids), costCodeIds) : [],
      ]);
      [...accts, ...codes].forEach((r: any) => { map[r.id] = [r.code, r.name].filter(Boolean).join(" - "); });
      return map;
    },
  });
  const accountsHitOf = (rt: RecurringTransaction) => {
    const labels = [...(rt.recurring_transaction_lines || [])]
      .sort((a, b) => a.line_number - b.line_number)
      .map((l) => hitLabels[(l.line_type === "job_cost" ? l.cost_code_id : l.account_id) || ""] || hitLabels[l.cost_code_id || l.account_id || ""])
      .filter(Boolean);
    return labels.length ? Array.from(new Set(labels)).join(", ") : "-";
  };

  const filtered = typeFilter === "all"
    ? recurringTransactions
    : recurringTransactions.filter((rt) => rt.transaction_type === typeFilter);


  const isDue = (rt: RecurringTransaction) => {
    return rt.is_active && new Date(rt.next_date + "T00:00:00") <= new Date();
  };
  const canEnter = (rt: RecurringTransaction) => isDue(rt) && (rt.transaction_type === "check" || rt.transaction_type === "credit_card");
  const selectable = filtered.filter(canEnter);
  const selectedItems = selectable.filter((rt) => selected.has(rt.id));
  const allSelected = selectable.length > 0 && selectedItems.length === selectable.length;
  const toggleOne = (id: string, on: boolean) => setSelected((prev) => { const n = new Set(prev); on ? n.add(id) : n.delete(id); return n; });

  // Posts each selected memorized transaction as its own separate check or charge.
  const enterSelected = async () => {
    setEntering(true);
    let ok = 0;
    const failed: string[] = [];
    for (const rt of selectedItems) {
      try {
        const td = rt.template_data || {};
        const lines = buildRecurringLines(rt as any);
        if (!lines.length) throw new Error("No lines with an amount");
        const amount = recurringTotal(lines);
        const jobId = rt.project_id || td.project_id || projectId || undefined;
        if (rt.transaction_type === "credit_card") {
          if (!td.credit_card_account_id) throw new Error("No credit card saved");
          await createCreditCard.mutateAsync({
            transaction_date: rt.next_date,
            transaction_type: td.transaction_type === "refund" ? "refund" : "purchase",
            credit_card_account_id: td.credit_card_account_id,
            vendor: td.vendor || "",
            reference_number: td.reference_number || null,
            project_id: jobId,
            amount,
            lines,
          });
        } else {
          if (!td.bank_account_id) throw new Error("No bank account saved");
          await createCheck.mutateAsync({
            checkData: {
              check_date: rt.next_date,
              pay_to: td.pay_to || td.pay_to_name || "",
              bank_account_id: td.bank_account_id,
              project_id: jobId,
              amount,
              company_name: td.company_name,
              company_address: td.company_address,
              company_city_state: td.company_city_state,
              bank_name: td.bank_name,
            },
            checkLines: lines,
          });
        }
        await advanceNextDate.mutateAsync(rt);
        ok++;
      } catch (e: any) {
        failed.push(`${plain(vendorOf(rt))}: ${e?.message || "failed"}`);
      }
    }
    setEntering(false);
    setConfirmOpen(false);
    setSelected(new Set());
    if (failed.length) toast({ title: `${ok} entered, ${failed.length} failed`, description: failed.join("; "), variant: "destructive" });
    else toast({ title: `${ok} transaction${ok === 1 ? "" : "s"} entered` });
  };

  const formatType = (type: string) => {
    switch (type) {
      case "check": return "Check";
      case "credit_card": return "Credit Card";
      case "bill": return "Bill";
      default: return type;
    }
  };

  const vendorOf = (rt: RecurringTransaction) => {
    const td = rt.template_data || {};
    return td.vendor || td.pay_to_name || td.company_name || td.pay_to || td.payee || "-";
  };
  const descriptionOf = (rt: RecurringTransaction) => {
    const memos = [...(rt.recurring_transaction_lines || [])]
      .sort((a, b) => a.line_number - b.line_number)
      .map((l) => (l.memo || "").trim())
      .filter(Boolean);
    return memos.length ? Array.from(new Set(memos)).join(", ") : rt.name;
  };
  const accountOf = (rt: RecurringTransaction) => rt.template_data?.credit_card_account || rt.template_data?.bank_account || "-";
  const typeOf = (rt: RecurringTransaction) => {
    return formatType(rt.transaction_type);
  };
  const accountLabel = typeFilter === "credit_card" ? "Credit Card Account" : typeFilter === "check" ? "Bank Account" : "Paid From";

  // Column widths (with the 3% checkbox and 5% actions columns) must sum to 100%,
  // otherwise the fixed-layout table grows past its container and shows a horizontal scrollbar.
  const w = projectId
    ? { vendor: "w-[12%]", account: "w-[15%]", desc: "w-[19%]", paidFrom: "w-[16%]", project: "w-[11%]", type: "w-[7%]", total: "w-[8%]", freq: "w-[7%]", next: "w-[8%]" }
    : { vendor: "w-[10%]", account: "w-[13%]", desc: "w-[17%]", paidFrom: "w-[14%]", project: "w-[11%]", type: "w-[6%]", total: "w-[7%]", freq: "w-[6%]", next: "w-[8%]" };

  const formatFrequency = (freq: string) => {
    return freq.charAt(0).toUpperCase() + freq.slice(1);
  };


  if (isLoading) {
    return <div className="p-6 text-muted-foreground">Loading recurring transactions...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-semibold">Memorized Transactions</h2>
          <p className="text-sm text-muted-foreground">
            Manage recurring checks, credit card charges, and bills
          </p>
        </div>
        <div className="flex items-center gap-3">
          {selectedItems.length > 0 && (
            <Button onClick={() => setConfirmOpen(true)}>Enter Selected ({selectedItems.length})</Button>
          )}
          {dueTransactions.length > 0 && (
            <Badge variant="destructive" className="flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {dueTransactions.length} due
            </Badge>
          )}
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="check">Checks</SelectItem>
              <SelectItem value="credit_card">Credit Cards</SelectItem>
              <SelectItem value="bill">Bills</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          <p>No memorized transactions yet.</p>
          <p className="text-sm mt-1">Use the "Memorize" button on any check, credit card charge, or bill to save it as a recurring template.</p>
        </div>
      ) : (
        <TooltipProvider>
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[3%]">
                <Checkbox
                  aria-label="Select all due"
                  checked={allSelected}
                  disabled={selectable.length === 0}
                  onCheckedChange={(v) => setSelected(v ? new Set(selectable.map((rt) => rt.id)) : new Set())}
                />
              </TableHead>
              <TableHead className={w.vendor}>Vendor</TableHead>
              <TableHead className={w.account}>Account</TableHead>
              <TableHead className={w.desc}>Description</TableHead>
              <TableHead className={w.paidFrom}>{accountLabel}</TableHead>
              {!projectId && <TableHead className={w.project}>Project</TableHead>}
              <TableHead className={w.type}>Type</TableHead>
              <TableHead className={w.total}>Total</TableHead>
              <TableHead className={w.freq}>Frequency</TableHead>
              <TableHead className={w.next}>Next Date</TableHead>
              <TableHead className="w-[5%] text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((rt) => {
              const amount = rt.template_data?.amount ?? 0;
              const due = isDue(rt);
              const vendor = plain(vendorOf(rt)), desc = plain(descriptionOf(rt)), acct = plain(accountOf(rt));
              return (
                <TableRow key={rt.id} className={`h-11 whitespace-nowrap ${due ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                  <TableCell>
                    {canEnter(rt) && (
                      <Checkbox
                        aria-label={`Select ${vendor}`}
                        checked={selected.has(rt.id)}
                        onCheckedChange={(v) => toggleOne(rt.id, !!v)}
                      />
                    )}
                  </TableCell>
                  <TableCell className="max-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      {due && <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />}
                      <Tooltip>
                        <TooltipTrigger asChild><span className="truncate">{vendor}</span></TooltipTrigger>
                        <TooltipContent className="max-w-md">{vendor}</TooltipContent>
                      </Tooltip>
                    </span>
                  </TableCell>
                  <TruncCell text={accountsHitOf(rt)} />
                  <TruncCell text={desc} />
                  <TruncCell text={acct} />
                  {!projectId && (
                    <TableCell className="max-w-0 truncate">
                      {rt.project_id ? (projectNames[rt.project_id] ?? "-") : "-"}
                    </TableCell>
                  )}
                  <TruncCell text={typeOf(rt)} />
                  <TableCell>${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                  <TableCell>{formatFrequency(rt.frequency)}</TableCell>
                  <TableCell>{format(toDateLocal(rt.next_date), "MM/dd/yyyy")}</TableCell>
                  <TableCell className="text-center">
                    <TableRowActions
                      actions={[
                        {
                          label: "Edit",
                          onClick: () => setEditing(rt),
                          hidden: rt.transaction_type !== "credit_card" && rt.transaction_type !== "check",
                        },
                        {
                          label: rt.is_active ? "Pause" : "Resume",
                          onClick: () => toggleActive.mutate({ id: rt.id, is_active: !rt.is_active }),
                          disabled: toggleActive.isPending,
                        },
                        {
                          label: "Delete",
                          variant: "destructive",
                          requiresConfirmation: true,
                          confirmTitle: "Delete Recurring Transaction",
                          confirmDescription: `Are you sure you want to delete "${rt.name}"? This cannot be undone.`,
                          onClick: () => deleteRecurring.mutateAsync(rt.id),
                          isLoading: deleteRecurring.isPending,
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        </TooltipProvider>
      )}
      <AlertDialog open={confirmOpen} onOpenChange={(o) => { if (!entering) setConfirmOpen(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to enter {selectedItems.length === 1 ? "this transaction" : `these ${selectedItems.length} transactions`}?</AlertDialogTitle>
          </AlertDialogHeader>
          <div className="max-h-72 overflow-y-auto rounded-md border divide-y">
            {selectedItems.map((rt) => (
              <div key={rt.id} className="flex items-center justify-between gap-4 px-3 py-2.5 bg-muted/30 hover:bg-muted/60 transition-colors">
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{plain(vendorOf(rt))}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {format(toDateLocal(rt.next_date), "MM/dd/yyyy")}{rt.name ? ` · ${rt.name}` : ""}
                  </div>
                </div>
                <span className="font-semibold text-sm tabular-nums shrink-0">${Number(rt.template_data?.amount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            ))}
            <div className="flex items-center justify-between px-3 py-2.5 bg-muted/60">
              <span className="text-sm font-medium">Total</span>
              <span className="font-semibold text-sm tabular-nums">${(Math.round(selectedItems.reduce((s, rt) => s + Number(rt.template_data?.amount ?? 0), 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={entering}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={entering} onClick={(e) => { e.preventDefault(); enterSelected(); }}>
              {entering ? "Entering..." : "Enter"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="w-[calc(100vw-280px)] max-w-[1320px] max-h-[92vh] overflow-y-auto p-0">
          <DialogTitle className="sr-only">Edit {editing?.name}</DialogTitle>
          {editing && editing.transaction_type === "check" ? (
            <WriteChecksContent
              key={editing.id}
              projectId={editing.project_id || projectId}
              recurringEdit={{ template: editing, onSaved: () => setEditing(null), onCancel: () => setEditing(null) }}
            />
          ) : editing && (
            <CreditCardsContent
              key={editing.id}
              projectId={editing.project_id || projectId}
              recurringEdit={{ template: editing, onSaved: () => setEditing(null), onCancel: () => setEditing(null) }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
