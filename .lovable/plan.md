# Banking tab saves instantly, like Employee settings

Your Waterloo change did save: 7659 Waterloo Farm Rd is now hidden from Cash Position. The problem is that the screen gave no clear sign of it, and the extra button doesn't match how Employee settings work.

## What changes
- Remove the "Save Banking" button from the Banking tab in Edit Project.
- Flip "Show on Cash Position" and it saves right away. A short "Saved" message appears.
- Pick a different "Live bank account" and it saves right away too.
- If a save fails, the switch or picker goes back to what it was before, and an error message says why.
- Cash Position updates on every dashboard as soon as the save finishes.

## Technical details
- `src/components/projects/ProjectBankingTab.tsx`: drop the `Button`. `onCheckedChange` and `onValueChange` call `set_project_banking` with the new value and the current value of the other field. The control is disabled while its save is in flight, and on error it rolls back to the previous value. Keep the existing query invalidations. Stop calling `onSaved` so the dialog stays open.
- No database changes. The RPC already saves both fields in one call.
