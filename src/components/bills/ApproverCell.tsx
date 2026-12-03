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
  if (samePerson || approvers.length === 0) {
    return <UserInitialsBadge initials={payerInitials} person={samePerson ? approvers[0].person : undefined} name={tooltip || undefined} />;
  }
  return (
    <div className="inline-flex -space-x-2">
      {approvers.map((a) => <UserInitialsBadge key={a.id} person={a.person} name={tooltip} />)}
      {payerInitials ? <UserInitialsBadge initials={payerInitials} name={tooltip} /> : null}
    </div>
  );
}
