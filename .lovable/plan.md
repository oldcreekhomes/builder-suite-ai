# Statement Date on Reconcile Accounts

## How it works today
- The Statement Date box is always locked, for every account, including brand-new ones with no reconciliations.
- With no completed reconciliation, it fills in the current default month-end (Oct 31 in the screenshot) and can't be changed.
- After a reconciliation, it is locked to the month-end after the last one.
- Beginning Balance already works as you described: $0 when no reconciliation exists, otherwise the last reconciliation's ending balance.
- Saving already rejects a date on or before the last reconciliation.

## What changes
1. **First statement (no completed reconciliations):** Statement Date becomes a date picker. Any date is allowed. Beginning balance stays $0.
2. **Later statements:** Statement Date is still pre-filled with the next month-end, but the user can pick any date **after** the last reconciliation. Dates on or before it are greyed out in the calendar. This covers skipping a month and reconciling two months at once.
3. "Hide Transactions After" keeps following the Statement Date when it changes.
4. An in-progress reconciliation keeps the date the user picked (no longer forced back to the next month-end), as long as it's after the last reconciliation.
5. Closed/completed reconciliations stay locked, as today.

## Technical details
- `src/components/transactions/ReconcileAccountsContent.tsx`: replace the disabled Statement Date button with a Popover + Calendar; `disabled={(d) => lastCompletedDate ? d <= lastCompletedDate : false}`; disable while in reconciliation mode.
- `src/lib/reconciliationStatementDate.ts`: `resolveInProgressStatementDate` keeps a saved date when it is after the last completed date; falls back to next month-end only when missing or invalid. Update its tests.
- Update the project rule/memory saying Statement Date is read-only to the new rule.
