# Fix Reconcile Accounts statement date (1010 John Marshall)

## Why it shows 11/30
- The default is coded as "end of the month after the last completed reconciliation". Last completed is 09/30/2026, so the default would be 10/31/2026.
- But an In Progress reconciliation exists for this account, saved 11/17/2026 with Statement Date 11/30/2026. When an In Progress record exists, the screen restores its saved date instead of the default. That's why you see Nov 30.
- Statement Date is read-only, so there's no way to correct it on screen except Unlock / Discard.

## Fix
1. Immediate: discard the stale 11/30 In Progress record for 1010 John Marshall (you can click Unlock / Discard, or I do it). The screen then defaults to 10/31/2026.
2. Prevent it: when restoring an In Progress reconciliation, if its date is not the month right after the last completed one, ignore that date and use the correct next month-end (10/31). The in-progress record is updated to that date on next save, keeping any checked-off items that fall on or before it.
3. Block saving a new In Progress reconciliation that skips a month (date later than the next month-end after the last completed).

## Technical details
- `src/components/transactions/ReconcileAccountsContent.tsx` ~line 1090: restore branch uses `inProgressReconciliation.statement_date` unconditionally; compare against `endOfMonth(addMonths(lastCompleted, 1))`.
- Same check on the save paths (~lines 645, 819, 929).
- Add a small test for the "next statement date" rule.
