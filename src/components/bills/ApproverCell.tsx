import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export type ApproverUsers = Map<string, { first_name: string | null; last_name: string | null }>;

export function ApproverCell({ userId, users }: { userId: string | null; users?: ApproverUsers }) {
  const u = userId ? users?.get(userId) : undefined;
  if (!u) return <span className="text-muted-foreground">-</span>;
  const name = `${u.first_name || ""} ${u.last_name || ""}`.trim();
  const initials = `${(u.first_name || "").charAt(0)}${(u.last_name || "").charAt(0)}`.toUpperCase() || "-";
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild><span>{initials}</span></TooltipTrigger>
        <TooltipContent><p>{name || initials}</p></TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
