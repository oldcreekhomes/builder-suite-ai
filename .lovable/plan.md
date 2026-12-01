# Fix live bank balances on Cash Position

## What I found
- Refresh works: every linked Capital One account synced today at 3:45 PM.
- Rows with a green dot show the live bank balance. Rows without one are not linked to a bank account, so they show the book balance from BuilderSuite instead.
- Not linked: 115 E. Oceanwatch, 126 Longview, 7659 Waterloo Farm, 923 17th St, 10300 Glen Way.
- Six Capital One accounts are signed in but not assigned to any job: ...4155 ($1,710.00), ...4161 ($2,032.15), ...4170 ($4,092.81), ...4176 ($558.08), ...6280 ($129,140.50), ...6286 ($1,074.91). The $129,140.50 account is probably Oceanwatch, which would explain the large gap.
- 228 South Washington is linked to ...5398 ($10,248.33), but against book account 1015 while the screen uses 1015.1. That's why it shows the book balance of $49,300.52.
- 2401 N Potomac is linked to Capital One ...7317, but the screen shows the John Marshall book account. That needs checking.

## Steps
1. You confirm which job each unassigned account belongs to (Oceanwatch = ...6280?).
2. I link each one to its job and book account so the live balance shows.
3. Fix 228 South Washington so the link uses the same book account the screen shows.
4. Show a clear "Book" or "Not linked" label instead of a missing dot, and a warning count for bank accounts not assigned to a job, so this can't go unnoticed again.

## Technical details
- Backend mapping updates `bank_connection_accounts.project_id/account_id` (data change, needs your OK).
- In the Cash Position component, match the live balance by project + book account, with a fallback to project when the job has only one linked account.
