# Live bank balance for 228 South Washington

## What I found
- 228 South Washington is linked to Capital One account ...5398, which has a live bank balance of $10,248.33.
- That link points at book account 1015 Capital One. Cash Position shows this job under book account 1015.1 Capital One - Checking, so the two don't match and no green dot appears. The screen shows the book balance of $49,300.52 instead.
- The bank balance and the book balance are about $39K apart, so 1015.1 may be a different real bank account than ...5398.

## Steps
1. You confirm whether ...5398 is the account that 1015.1 tracks.
2. If yes, I switch the link to book account 1015.1, and the green dot and the $10,248.33 live balance appear.
3. If no, 228 South Washington needs its own bank sign-in for the account behind 1015.1. I can't do that part for you.

## Technical details
- Data change only: update `bank_connection_accounts.account_id` for mask 5398 to the 1015.1 account. No code changes.
