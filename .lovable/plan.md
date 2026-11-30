# 412 E Nelson: remove addresses from balance sheet lines (back-end only)

## What I found
On 412 E Nelson, 166 saved lines on balance sheet accounts still have an address:
- 1010 Cash: 48 entry lines
- 1020 Deposits: 2 bill lines, 2 check lines, 2 deposit lines, 6 entry lines
- 2010 Accounts Payable: 68 entry lines
- 2530: 2 entry lines
- 2550: 2 deposit lines, 2 entry lines
- 2905: 4 deposit lines, 28 entry lines

Job cost lines (WIP 1430) keep their addresses.

## What I'll change
- Remove the address from each of those lines on 412 E Nelson only.
- Amounts, accounts, dates, payments, reconciliations and closed months stay the same.
- I won't combine split lines into one saved line. The Balance Sheet detail already shows them as one row, and combining them would rewrite closed-month entries.

## Check afterwards
- No balance sheet line on 412 E Nelson still has an address, and every entry still balances.
- Job Costs totals for each address match what they were before.

## Technical details
One `supabase--run_sql` batch: `update ... set lot_id = null` on bill_lines, deposit_lines, check_lines, credit_card_lines and journal_entry_lines where the project is 412 E Nelson, the account type is asset/liability/equity, and the account code isn't 1430%. Compare sums by account and lot before and after.
