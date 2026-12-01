# Cash Position: hide jobs and link banks yourself

## Where things stand
- 228 S Washington is linked correctly now: same job, same book account (1015.1). Your screenshot was taken a few seconds after the change, before the screen refreshed. Refresh the page and the green dot should appear.
- Today a bank account can only be linked to a job by a backend change. The Add Bank button signs you into the bank, but there's no screen for assigning its accounts to jobs.

## 1. Choose which jobs show on Cash Position
- Each job's settings get a new switch, "Show on Cash Position", on by default.
- Turn it off and that job disappears from Cash Position on every dashboard and stops counting in the totals and the Negative count.
- You (or anyone with permission) control it from the job settings; I only build the switch. To start, Glen Way and Waterloo Farm can be switched off by you once it ships.

## 2. Link bank accounts yourself
- Each job's settings get a "Live bank account" picker that lists every signed-in bank account by bank, name and last 4 digits, with its current balance.
- Choosing one links it to that job's bank book account, the one Cash Position shows for that job, so the green dot appears right away. Choosing "None" unlinks it.
- An account already used by another job is marked "Used by <job>", so one account can't feed two jobs by mistake.
- Only people with the existing "Connect bank accounts" permission can change it. Everyone else sees it read-only with the red lock.

## Technical details
- New column `projects.show_in_cash_position boolean not null default true`. `get_project_cash_position` (or `scopeCashPositionRows`) skips jobs where it's false.
- Picker updates `bank_connection_accounts.project_id/account_id`, with the account set to the job's default bank account (`project_default_bank_accounts`). It clears any other row already pointing at that project + account first.
- Write access: an RLS update policy on `bank_connection_accounts` for tenant users with `can_connect_bank_accounts`; the token column stays withheld.
- Invalidate the `bank-connection-accounts` and `project-cash-position` queries after saving.
