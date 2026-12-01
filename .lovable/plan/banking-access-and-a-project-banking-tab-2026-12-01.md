# Banking access and a project Banking tab

Everything below is separate for each builder (Old Creek Homes and others). Each builder sees and changes only its own jobs, bank accounts and employees.

## 1. Employee access: new Banking section
- Add a "Banking" section to the employee access screen, placed alphabetically between Apartments and Budgets.
- Move "Connect Bank Accounts" from Accounting into Banking, and rename it "Manage Banking". New description: "Connect banks, link bank accounts to jobs, and choose which jobs show on Cash Position".
- It stays off by default for everyone, owners included, and only an owner can turn it on. That matches the existing rule. People who already have it on keep it.

## 2. Edit Project: new Banking tab
- Add a fourth tab, "Banking", next to Project Details, Chart of Accounts and Notifications.
- People without Manage Banking don't see the tab at all.
- The tab has two settings:
  - A) "Show on Cash Position": a switch, on by default for every job, new and existing. Turn it off and the job disappears from Cash Position on every dashboard and drops out of the totals and the Negative count.
  - B) "Live bank account": a picker listing this builder's signed-in bank accounts by bank, name, last 4 digits and current balance, plus a "None" option. Choosing one links it to the job's bank account in the books, so the green dot and live balance show right away. An account already linked to another job shows as "Used by <job>".
- Once this is built, you switch off 10300 Glen Way and 7659 Waterloo Farm yourself. I won't change them.

## Technical details
- Migration: `projects.show_in_cash_position boolean not null default true`. `get_project_cash_position` excludes rows where it's false.
- Migration: an RLS update policy on `bank_connection_accounts` limited to the caller's `home_builder_id` and requiring `can_connect_bank_accounts = true`, so only `project_id/account_id` are client-updatable. The token column stays withheld.
- Picker save: clear other rows for the same builder that point at this project and book account, then set `project_id` and `account_id` (the job's default bank account from `project_default_bank_accounts`).
- The Edit Project dialog gets the Banking tab, gated by `preferences.can_connect_bank_accounts`. Invalidate the `project-cash-position` and `bank-connection-accounts` queries after saving.
- `EmployeeAccessPreferences.tsx`: move the toggle into a new alphabetical Banking group. Same column, so there's no data change.
- Add a test that a job with `show_in_cash_position = false` is excluded from the rows and totals.
