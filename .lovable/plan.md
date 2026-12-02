# Multiple Checks: default date today + fix two checks

## 1. Default date is always today
On Multiple Checks, the Default Date and every row's Date start as today each time the page opens, after Save Batch, and after Clear. An unsaved draft still keeps its projects, payees, accounts and amounts, but its dates reset to today. A date picked by hand still applies until you save, clear or leave the page.

## 2. Change the two checks from Dec 2, 3:28 PM to 12/02/2026
- OCH at Custis, LLC, $9,000.00: 10/05/2026 → 12/02/2026
- OCH at Princess, LLC, $14,000.00: 10/05/2026 → 12/02/2026
Each check's accounting entry moves to the same date. Amounts, accounts, bank and payees stay the same. Neither check is reconciled. Before changing anything, check that October and December are both open; if either one is closed, stop and report.

## Technical details
- `src/components/multi-entry/MultiCheckTable.tsx`: start `defaultDate` with `new Date()` and ignore the `defaultDate` saved in the draft. When a draft loads, set each row's `checkDate` to today. After a successful save or a clear, reset `defaultDate` and the new rows to `new Date()`.
- Data (run_sql): update `checks.check_date` and `journal_entries.entry_date` to '2026-12-02' for checks acc58857-… and 9294c795-… and their entries f46623ad-… and 8aafe02c-…. Afterwards, check that each entry still balances.
