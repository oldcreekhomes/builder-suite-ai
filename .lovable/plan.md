# Credit Card page: cents and Save & Close

## 1. Costs missing cents when reviewing a saved entry
When a saved credit card entry is opened, the Cost box shows the raw number ("19.9", "25") instead of money format. The Total column is already right ($19.90, $25.00).

Fix: when a saved entry loads, show every Cost with 2 decimals ("19.90", "25.00"). Nothing saved in the books changes — display only.

## 2. Save & Close does nothing visible
Today Save & Close saves the entry but leaves you on the same screen with no message.

Fix (same as Write Checks already does): after saving, show a "Credit card transaction saved" message and clear the screen to a blank new entry, ready for the next one. If the save fails, stay on the screen with the error message.

## Technical details
- `src/components/transactions/CreditCardsContent.tsx`
  - `fillFormFromCard`: `amount: Number(line.amount).toFixed(2)` instead of `line.amount.toString()`.
  - `handleSave(false)` (both update and create branches): toast success, then `createNewTransaction()`. Wrap in try/catch so failures keep the form.
- No accounting, database, or journal entry changes.
