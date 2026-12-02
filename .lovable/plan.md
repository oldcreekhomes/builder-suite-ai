# Multiple Deposits: show the correct date in the batch list

## What I found
Both deposits from Dec 2 at 3:26 PM are already saved as **12/02/2026**, and so are their accounting entries:
- 1020 Princess Street, $14,000.00
- 1 East Custis Avenue, $9,000.00

Saving works correctly, so the data needs no fix. The batch list below the entry table shows the dates one day early. It reads the saved date as midnight in London time, which is still the day before on the East Coast. Every deposit in that list shows one day early, not only these two.

## Change
- In the Multiple Deposits batch list, show the exact date that was saved: 12/02/2026 for these two.
- Nothing in your books changes.

## Technical details
- `src/components/multi-entry/MultiDepositBatchHistory.tsx` line 179: change `format(new Date(d.deposit_date), ...)` to `format(new Date(\`${d.deposit_date}T00:00:00\`), "MM/dd/yyyy")`. This matches `MultiCheckBatchHistory`.
