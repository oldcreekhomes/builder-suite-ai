# Move Southland Insulation bills 279539/40/41 to Lot 2405 (data only)

Job: 2401 N Potomac. No code changes. Payments, reconciliation, amounts, dates and cost code (4560 Insulation) stay untouched.

## What I found
| Invoice | Amount | Current address | New address |
|---|---|---|---|
| 279539 | $556.68 | 2401 A | 2405 A |
| 279540 | $556.66 | 2401 B | 2405 B |
| 279541 | $556.68 | 2401 C | 2405 C |

- All three are Paid (11/18/26 payment of $1,670.02, already reconciled).
- Bill date 10/24/26 falls in October, which is **open** (September and earlier are closed), so no closed period is touched.
- The payment entries carry no address, so only the bill side changes.

## Changes
1. Bill lines: change the address on each of the 3 lines as in the table (A→A, B→B, C→C).
2. Matching bill journal entry lines (1430 WIP debits): same address change, so Job Costs by lot moves the costs to 2405.
3. Verify: bills still Paid, journal entries still balance, 2405 A/B/C each up and 2401 A/B/C each down by the amounts above.

## Technical details
- `bill_lines` ids: c464ece7 (→04acfe33 2405 A), fbca6ded (→aff88d52 2405 B), 131ef1e9 (→8356e95d 2405 C).
- `journal_entry_lines` ids: fadc9358 (→2405 A), 1f1dfb82 (→2405 B), b9f949ad (→2405 C).
- Single `UPDATE ... SET lot_id` per row via run_sql.
