# Uniform initials badges in Manage Bills

## Goal
Every initials display in Manage Bills (Review, Rejected, Approved, Paid, Archived) looks exactly like the "Created By" initials on the Files page: a small grey circle with centered initials, full name on hover, and a "—" when nobody is set.

## What changes
- Approver column (all five tabs): plain-text initials become the grey circle badge.
- Paid tab "Paid By" column already uses the circle; it will switch to the same shared badge so all stay identical.
- Empty values show "—" (same as Files) instead of "-".
- Column positions and widths stay as they are; the column is centered like Files.

## Technical details
- Extract `UserInitialsBadge` (getInitials + getFullName + circle `h-7 w-7 rounded-full bg-muted text-xs font-medium` + tooltip) from `src/components/files/SimpleFileList.tsx` into `src/components/ui-shared/UserInitialsBadge.tsx`.
- Use it in `SimpleFileList.tsx`, `src/components/bills/ApproverCell.tsx`, and both paid-by cells in `BillsApprovalTable.tsx`.
- Add AGENTS.md rule: all user initials render through `UserInitialsBadge`.
