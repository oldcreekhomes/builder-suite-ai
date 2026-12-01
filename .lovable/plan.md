# Hide "Live bank account" when the job is off Cash Position

## What changes
- In Edit Project → Banking, the "Live bank account" picker only shows while "Show on Cash Position" is on.
- Turn the switch off and the picker disappears. Turn it back on and the picker comes back.
- Any bank link the job already has stays saved while it's hidden, so turning the switch back on restores the live balance without re-linking.

## Technical details
- `src/components/projects/ProjectBankingTab.tsx`: wrap the Live bank account block in `{show && (...)}`. No database changes, and the save call is unchanged.
