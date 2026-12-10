# Hide projects from employees without access

## Confirmed findings
- Steven Chen has a saved access exclusion for **3220 Darden Drive**.
- The sidebar uses the shared project picker and `useProjects`, which filters saved exclusions.
- `useProjects` ignores errors from its exclusions lookup and can return unfiltered jobs if that lookup fails.
- Changing Employee Access invalidates exclusion-related query keys, but not the `projects` key used by the sidebar. Other open employee sessions are not notified by this action.
- The current projects access policy and `can_access_project` function check company membership, not per-job exclusions. Removing a job from the menu alone does not block direct access.
- I have not reproduced Steven's exact menu state, so a failed lookup versus stale cached results is not yet confirmed.

## Implementation
1. Verify Steven's authenticated menu response for 3220 Darden Drive if a test session is available; otherwise keep the exact runtime cause marked unverified.
2. Make the shared project list fail closed: never display an unfiltered list when access verification fails. Invalidate the actual project list when Employee Access changes.
3. Refresh access when an employee returns to the app and use a scoped update mechanism so already-open sessions remove revoked jobs. Clear an inaccessible selected job and return the employee to their dashboard.
4. Enforce exclusions for project reads and direct project navigation, keeping the owner’s access intact. Use a nonrecursive authorization helper and preserve current company isolation and authorized Employee Access management. Review dependent project policies before migration so an excluded employee can still read their own exclusion without circular policy dependencies.
5. Test owner access, excluded Steven access, an allowed employee, access lookup failure, revocation in an already-open session, restored access, and direct navigation. Check the menu and dashboard with the same saved project.

## Technical details
- Keep `ProjectPickerPopover` as the shared picker; fix access at the shared data boundary rather than copying filters into each menu.
- Use user-scoped cache keys for access-sensitive project data.
- Keep access edits within the existing Employee Access permission boundary; do not broaden permissions.
- Any live subscription must use scoped authenticated updates and cleanup; do not subscribe to unfiltered deletion events.
- No changes to accounting or project contents.

## Pending earlier request
Journal Entry Memorize remains unfinished. The proposed migration was cancelled before execution; no Journal Entry memorization changes were made. Resume that request after the project-access fix, with the shared Memorize dialog and each recurring journal entry posted separately.
