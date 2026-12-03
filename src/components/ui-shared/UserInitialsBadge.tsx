import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export type PersonLike = { first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined;

export const getFullName = (person: PersonLike): string => {
  if (!person) return '';
  const name = `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim();
  return name || person.email || '';
};

export const getInitials = (person: PersonLike): string => {
  if (!person) return '';
  const first = (person.first_name ?? '').trim();
  const last = (person.last_name ?? '').trim();
  if (first || last) return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  const email = (person.email ?? '').trim();
  if (!email) return '';
  const local = email.split('@')[0] || '';
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  return local.slice(0, 2).toUpperCase();
};

/** Shared initials circle used everywhere a user is shown (Files, Manage Bills). */
export function UserInitialsBadge({ person, initials, name }: { person?: PersonLike; initials?: string | null; name?: string | null }) {
  const text = initials || getInitials(person);
  if (!text) return <span className="text-muted-foreground">—</span>;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-medium">{text}</div>
        </TooltipTrigger>
        <TooltipContent className="whitespace-pre-line">{name || getFullName(person) || 'Unknown'}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
