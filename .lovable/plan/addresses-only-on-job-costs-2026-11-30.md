# Addresses only on job costs

## What's wrong
Entry screens show an Address picker on the Expense side (for example Manage Bills → Enter Manually → Expense). Picking an address, or the automatic split across all addresses, saves one line per address. On a balance sheet account like 1020 Deposits, that turns one $1,000 bill into two $500 rows. I confirmed the saved lines are split (Erosion & Sediment bond $2,694.51 + $2,694.50, oil tank bond $500 + $500, Office Supplies for N Potomac split ~20 ways).

## Rule
An address belongs only to a Job Cost line. Expense / account lines (balance sheet, loans, deposits, etc.) have no address and save as one line.

## Changes
1. Entry screens: remove the Address column from the Expense/account side, and never split those lines by address. Applies to Manage Bills (manual, ML review, Edit Bill), Write Checks, Multiple Checks, Credit Cards, Make Deposits, and their edit dialogs. Job Cost side keeps Address as today.
2. Saving: account lines always save with no address, even if older code passes one.
3. Existing data: in Account Detail for balance sheet accounts, show lines from the same transaction, account and description as one row with the cent-exact sum, so old split entries read as one $1,000 line. Totals and balances don't change.
4. Optional cleanup (needs your OK): merge the already-saved split account lines into single lines with no address. Totals unchanged, but closed months' detail changes.

## Technical details
- Shared helper in `src/lib/` (e.g. `accountLineLot.ts`): `lot_id` only when line_type is job cost; used by every save path.
- Remove address column/auto-split for expense/revenue line types in `ManualBillEntry`, `BatchBillLineItems`, `BillsReviewLineItemsTable`, `EditBillDialog`, `EditExtractedBillDialog`, `WriteChecksContent`, `EditCheckDialog`, `CreditCardsContent`, `MakeDepositsContent`, `EditDepositDialog`, multi-check entry.
- `groupBalanceSheetDetailLines` for Account Detail screen + PDF (asset/liability/equity only), with a unit test.
- AGENTS.md rule: addresses (lots) attach only to job-cost lines.
