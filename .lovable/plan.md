# Show one row per transaction in balance sheet account detail

## Why it happens
The data, not the report, is split. Each of these bills and deposits was saved as two lines of half the amount. The bonds were first entered as job costs split across the job's 2 lots, and they kept both halves when they moved to 1020 Deposits. For example, the Erosion & Sediment bond is $2,694.51 + $2,694.50 with no lot on either line, and the oil tank bond is $500 + $500. The account detail screen lists every journal line, so one $1,000 bill shows as two rows. Many other balance sheet accounts have the same thing (for example, Office Supplies for N Potomac is split into about 20 lots).

## The fix (display only, no data or posting changes)
In the account detail screen for balance sheet accounts (assets, liabilities, equity), combine lines from the same transaction that have the same account and description into one row with the summed amount. For example, Bond for oil tank removal shows once at $1,000.00.
- Running balance, totals, status and lock icons stay the same, because the row amount is the exact cent sum of its lines.
- Income and expense accounts and Job Costs keep their lot detail.
- The printed PDF uses the same grouping as the screen.

## Technical details
- Add `groupBalanceSheetDetailLines` in `src/lib/` that groups by journal entry id + account id + memo, sums in integer cents and keeps the first line's metadata. Add a unit test for it.
- Use it in the Account Detail dialog and its PDF only when account type is asset, liability or equity.
- Add a rule to AGENTS.md.

## Optional ideas
- Merge the split lines in the saved data for balance sheet lines that have no lot. This is not needed for the display fix and changes closed months' detail.
