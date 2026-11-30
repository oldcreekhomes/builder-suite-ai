# Recurring table: show which account each memorized transaction hits

## What's there today
The Memorized Transactions table already has a column called "Account", but it shows the card or bank account the payment comes from (for example "2150.05 - CC: US Bank - 7423"). It doesn't show the account or cost code the charge is booked to.

## What I'll change
- Add a new **Account** column between Vendor and Description. It shows what each transaction is booked to, read from its lines:
  - Job cost lines show the cost code, for example "8370 - Web Application Development".
  - Expense lines show the account, for example "8350 - Software".
  - When the lines hit more than one, all of them are listed, separated by commas, and the full list appears when you point at the cell.
- Rename the existing column to **Paid From** so the two aren't confused. With the type filter set, it reads "Credit Card Account" or "Bank Account" as it does now.
- Rebalance the column widths to use the empty space between Next Date and Actions. Actions stays at the far right.
- Order: Vendor | Account | Description | Paid From | Reference No. | (Project) | Type | Total | Frequency | Next Date | Actions.

## Technical details
- `src/components/transactions/RecurringTransactionsContent.tsx`: one query loads the code and name for the `cost_code_id` and `account_id` values on the visible `recurring_transaction_lines`. It reads `cost_codes` and `accounts`, batched with `batchedIn`. An `accountsHitOf(rt)` helper then builds a list of unique labels in line order and renders it with the existing `TruncCell`.
- Widths are updated in `w-[%]` so they add up correctly both with and without the Project column.
- Only the display changes. Saved data and actions stay the same.
