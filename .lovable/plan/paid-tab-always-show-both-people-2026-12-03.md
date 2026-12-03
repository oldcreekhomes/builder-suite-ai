# Paid tab: always show both people

## What's happening
Out of 2,693 paid bills, only 2 have an approver saved. The app only started saving who approved a bill recently, so older paid bills show just the payer (for example, "Paid by: Matt Gray"). The app has no approval history to fill these in from.

## Change
- On every Paid row, the Responsible column always shows two spots: the approver, then the payer.
- If no approver was saved, the first spot shows an empty dashed circle, and hovering over it says "Approved by: not recorded".
- If one person both approved and paid, the row shows a single circle that says "Approved & Paid by: …", the same as now.
- If a combined payment's bills were approved by different people, every approver shows, with the payer last.
- Bills approved from now on will save the approver automatically, so the dashed circles will go away over time.

## Technical details
- `PaidResponsibleCell` in `src/components/bills/ApproverCell.tsx` renders a placeholder badge (`border border-dashed`, muted, no initials) when it finds no approver ids, and the tooltip reads "Approved by: not recorded\nPaid by: X".
- The column is too narrow for two overlapping 28px circles, so it widens from `w-12` to `w-16` on the Paid tab only (header plus the flat, grouped and child cells in `BillsApprovalTable.tsx`).
- The data and the stamping trigger stay as they are.
