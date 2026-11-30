# 413 E Nelson: remove addresses from balance sheet lines (back-end only)

## What I found
On 413 E Nelson, 156 stored lines on balance sheet accounts still carry an address:
- 1010 Cash: 48 entry lines
- 1020 Deposits: 2 bill lines, 4 deposit lines, 6 entry lines (oil tank bond and its refund, plus the other bond)
- 2010 Accounts Payable: 68 entry lines
- 2550: 2 deposit lines, 2 entry lines
- 2905: 2 deposit lines, 22 entry lines

Job cost lines (WIP 1430 with a cost code) keep their addresses.

## What I'll change
- Clear the address on each of those lines in bills, deposits and journal entries for 413 E Nelson only.
- Amounts, accounts, dates, payments, reconciliations and closed periods stay the same.
- I won't merge split lines into one stored line. The Balance Sheet detail already shows them as one row, and merging would rewrite closed-month entries.

## Check afterwards
- No balance sheet line on 413 E Nelson has an address, and every changed entry still balances.
- Job Costs totals per address are the same as before.

## Technical details
One `supabase--run_sql` batch: `update ... set lot_id = null` on bill_lines, deposit_lines, check_lines, credit_card_lines and journal_entry_lines where project_id = c245acb9-53a0-4b23-9c9f-223c372766aa, the account type is asset/liability/equity, and the account code is not 1430%. Before/after sums by account and lot to verify.
