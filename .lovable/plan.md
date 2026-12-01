# Live bank balances for Oceanwatch and 126 Longview

## What I found
- Refresh works. Every linked Capital One account synced today at 3:45 PM; a green dot means the balance is live.
- 115 E. Oceanwatch and 126 Longview have no green dot because neither job is linked to a bank account. They show the book balance from BuilderSuite, not the bank's balance.
- Six Capital One accounts are signed in but not assigned to any job: ...4155 ($1,710.00), ...4161 ($2,032.15), ...4170 ($4,092.81), ...4176 ($558.08), ...6280 ($129,140.50), ...6286 ($1,074.91). Oceanwatch is most likely ...6280, which would explain the gap of more than $100K.

## Steps
1. You confirm which account goes with each job (for example, Oceanwatch = ...6280 and Longview = ...4176).
2. I link both accounts to their job and to book account 1015 Capital One, so the green dot and the live balance show up.
3. Refresh and check that both rows match the bank.

## Technical details
- This is a data change only: it sets `project_id` and `account_id` on the two `bank_connection_accounts` rows. No code changes.
