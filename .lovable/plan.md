# Turn Manage Banking off for everyone

## What changes
- Switch "Manage Banking" off for every user at every builder, including mgray@oldcreekhomes.com (the only account that has it on right now).
- The Banking tab in Edit Project, and bank linking on Cash Position, will be hidden for everyone until an owner turns the switch on again in Employees → Banking.
- Nothing else changes: the "Show on Cash Position" settings and the bank links already saved on each job stay as they are.

## Technical details
- One-time data update: `UPDATE public.user_notification_preferences SET can_connect_bank_accounts = false WHERE can_connect_bank_accounts = true;`
- The column default (false) and the owner-only guard trigger stay as they are. No code changes.
- Check: a query confirms that no rows have `can_connect_bank_accounts = true`.
