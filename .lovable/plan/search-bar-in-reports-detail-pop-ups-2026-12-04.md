# Search bar in Reports detail pop-ups

## What I found
- Balance Sheet and Income Statement already open the account detail pop-up, which already has the search bar on the right of its header.
- Job Costs: the actual-cost pop-up (e.g. "2440 - Land Carrying Costs") has no search bar.
- Accounts Payable has no detail pop-up today; it's a single report screen with no search.

## Changes
1. Job Costs actual-cost pop-up: add the same search bar (magnifier icon, "Search...", same size) on the right side of the title row. Typing filters rows by Type, Date, Name, Invoice #, Description and Amount.
   - Running Balance keeps its full-history values (filtering only hides rows), same as Account Detail.
   - Search clears when the pop-up closes.
2. Accounts Payable: add the same search bar on the right side of the report header, filtering vendor rows by vendor name, invoice # or amount. Totals stay the full report totals.
3. Balance Sheet / Income Statement: no change, already has it.

## Technical details
- `JobCostActualDialog.tsx`: `searchQuery` state, header `flex justify-between`, `Input` + `Search` icon copied from `AccountDetailDialog` (`h-9 w-52 pl-8`), filter applied after balance computation.
- `AccountsPayableContent.tsx`: same input next to existing PDF button; filter rows for display only — PDF/email unaffected.
