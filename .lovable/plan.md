# Recode Supabase and Apple AirPods to the right accounts (back-end only)

## What I found
Each one has a recurring template and one entered credit card charge in November. November is still open.

| Transaction | Today | Change to |
|---|---|---|
| Supabase Pte. Ltd: recurring template + 11/09/26 charge ($25.00) | 8350 Software | 8370 Web Application Development |
| Apple, AirPods 5 with Wireless Charging Case: recurring template + 11/22/26 charge ($12.42) | 8270 Office Supplies | 8350 Software |

## What I'll change, for each transaction
- The recurring template line, so the Recurring table and future charges use the new account.
- The entered credit card charge line.
- The matching journal entry line that posts to the expense account.

Amounts, dates, the US Bank 7423 card side, and reconciliations stay the same. No closed months are touched.

## Check afterwards
- The Recurring table shows 8370 for Supabase and 8350 for the AirPods.
- Both journal entries still balance.

## Technical details
One `supabase--run_sql` batch that sets `account_id` on:
- `recurring_transaction_lines` a270e03c… → 8370 `bf6bc24b…`, and 1468d18c… → 8350 `37a8d0e3…`
- `credit_card_lines` 70a86218… → 8370, and d21a5c46… → 8350
- `journal_entry_lines` 8e7424fa… → 8370, and d1fac18e… → 8350
