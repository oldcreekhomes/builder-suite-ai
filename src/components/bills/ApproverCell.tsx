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
