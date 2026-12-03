# Rename "Approver" column to "Responsible" in Manage Bills

## What changes
- The people column on all Manage Bills tabs (Review, Rejected, Approved, Paid, Archived) is titled **Responsible** instead of Approver.
- Who appears stays the same: Review shows the person who has to review it, Rejected shows who rejected it, Approved shows who approved it, Paid shows who paid it, and Archived shows whoever acted on it last.
- When you point at the initials, the full name shows with what the person did, e.g. "Jane Smith — Approved".

## Technical details
- `src/components/bills/BillsApprovalTable.tsx` line 1566: change the header text to "Responsible". The width stays the same, so no other columns move.
- `ApproverCell` takes an optional role label for the tooltip, based on the tab/status.
- No change to the data or to `billApprover.ts`.
