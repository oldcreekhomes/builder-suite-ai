# Manage Bills: add an Approver column

## What it shows
A short initials column right after Cost Code, on all five tabs (Review, Rejected, Approved, Paid, Archived). Hovering shows the full name.

- **Review:** the person responsible for reviewing that job's bills (the job's primary Accounting contact; if none, the job's Construction Manager).
- **Rejected:** whoever rejected the bill last.
- **Approved and Paid:** whoever approved the bill.
- **Archived:** whoever approved or rejected it last, matching its state before archiving.
- No one known (e.g. bills approved before this change): a dash.

## Layout
The new column takes space from the wide Vendor/Description area. Bill Date and every column to its right stay exactly where they are.

## Older bills
Bills don't record who approved or rejected them today. Going forward every approve and reject is stamped. For older bills, the column is filled from each bill's last change where possible; anything that can't be traced shows a dash.

## Technical details
- Migration: add `approved_by`/`approved_at`, `rejected_by`/`rejected_at` (uuid, timestamptz) to `bills`; stamp them in `approve_pending_bill`, `reject_pending_bill` and the posting/approval update paths from `auth.uid()` (server-side, never app code). One-time backfill from `updated_by` for current posted/paid and rejected bills.
- Review owner: `project_notification_recipients` row with `is_primary_accounting`, else project's construction manager.
- One shared `ApproverCell` (initials + tooltip) used by `BillsApprovalTable` on every tab; initials resolved from `users` in one batched lookup.
