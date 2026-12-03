import { UserInitialsBadge } from "@/components/ui-shared/UserInitialsBadge";

export type ApproverUsers = Map<string, { first_name: string | null; last_name: string | null }>;

export function ApproverCell({ userId, users }: { userId: string | null; users?: ApproverUsers }) {
  const u = userId ? users?.get(userId) : undefined;
  return <UserInitialsBadge person={u} />;
}
