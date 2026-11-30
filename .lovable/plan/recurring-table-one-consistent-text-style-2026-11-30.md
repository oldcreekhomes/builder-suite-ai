# Recurring table: one consistent text style

## What looks off
- Vendor is bold, while the other columns aren't.
- Paid From is grey, while the other columns are black.
- Type is a pill with a circle around it, and "Credit Card" wraps onto two lines. That makes every row taller than the rest of the app's tables.

## What I'll change
Every cell uses the same plain style as Description: same font, regular weight and normal text color.
- Vendor: no longer bold.
- Paid From: normal color instead of grey.
- Type: plain text ("Credit Card", "Check") without the pill, kept on one line.
- All rows go back to a single line at the standard height. Long text is cut off with "…" and shows in full when you point at it, as Description does now.
- The amber highlight and warning icon on transactions that are due stay as they are, because they flag action.

## Technical details
`src/components/transactions/RecurringTransactionsContent.tsx`: drop `font-medium` on the Vendor cell, drop `text-muted-foreground` on the Paid From and Project cells, replace the Type `Badge` with `TruncCell` text, and add `whitespace-nowrap` / `h-11` rows to follow the table standard. This is a display-only change.
