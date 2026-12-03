import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { UserInitialsBadge, getFullName } from "@/components/ui-shared/UserInitialsBadge";

export type ApproverUsers = Map<string, { first_name: string | null; last_name: string | null }>;

/** Tooltip label for what the responsible person did, by bill status. */
export const responsibleRoleFor = (status?: string | null): string | null => {
  switch (status) {
    case "draft": return "To review";
    case "void": return "Rejected";
    case "posted": return "Approved";
    case "paid": return "Paid";
    default: return null;
  }
};

export function ApproverCell({ userId, users, role }: { userId: string | null; users?: ApproverUsers; role?: string | null }) {
  const u = userId ? users?.get(userId) : undefined;
  const full = getFullName(u);
  return <UserInitialsBadge person={u} name={full && role ? `${full} — ${role}` : undefined} />;
}

/** Paid tab: approver(s) + payer as overlapping badges; one badge when the same person did both. */
export function PaidResponsibleCell({ approverIds, users, payerId, payerInitials, payerName }: {
  approverIds: (string | null | undefined)[]; users?: ApproverUsers; payerId?: string | null; payerInitials?: string | null; payerName?: string | null;
}) {
  const ids = Array.from(new Set(approverIds.filter(Boolean) as string[]));
  const approvers = ids.map((id) => ({ id, person: users?.get(id), name: getFullName(users?.get(id)) })).filter((a) => a.name || a.person);
  const approverNames = approvers.map((a) => a.name).filter(Boolean).join(", ");
  const samePerson = approvers.length === 1 && !!payerId && approvers[0].id === payerId;
  const tooltip = samePerson
    ? `Approved & Paid by: ${payerName || approverNames}`
    : [approverNames && `Approved by: ${approverNames}`, payerName && `Paid by: ${payerName}`].filter(Boolean).join("\n");
  if (samePerson) {
    return <UserInitialsBadge initials={payerInitials} person={approvers[0].person} name={tooltip || undefined} />;
  }
  const fullTooltip = approvers.length === 0
    ? ["Approved by: not recorded", payerName && `Paid by: ${payerName}`].filter(Boolean).join("\n")
    : tooltip;
  return (
    <div className="inline-flex -space-x-2">
      {approvers.length === 0 ? (
        <TooltipProvider><Tooltip><TooltipTrigger asChild>
          <div className="inline-flex h-7 w-7 rounded-full border border-dashed border-muted-foreground/50 bg-background" />
        </TooltipTrigger><TooltipContent className="whitespace-pre-line">{fullTooltip}</TooltipContent></Tooltip></TooltipProvider>
      ) : approvers.map((a) => <UserInitialsBadge key={a.id} person={a.person} name={fullTooltip} />)}
      {payerInitials ? <UserInitialsBadge initials={payerInitials} name={fullTooltip} /> : null}
    </div>
  );
}
