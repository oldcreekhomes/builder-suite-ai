# Fast typing in the Manage Bills search box

## Cause
The search box lives in the page header. Every letter you type goes into a round trip: the header copy of the box is thrown away and rebuilt, then the whole bills table re-filters. While that happens, the next letters you type land in a box that is being replaced, so they get dropped. That's why only every 5th or 6th letter shows up unless you type slowly. It's the same box on every tab (Review, Rejected, Approved, Paid, Archived), so all of them have the problem.

## Fix
1. The search box keeps its own text, so every letter appears the instant you type it.
2. The bills list updates a moment after you pause (about 0.2 seconds), instead of on every letter.
3. Typing no longer rebuilds the header, so the box is never replaced while you type.
4. Switching tabs keeps the same search text, as it does today.

Applies to Review, Rejected, Approved, Paid and Archived, the five tabs that share this one search box.

## Technical details
- New `src/components/bills/BillsSearchInput.tsx`: local `useState` value, debounced (200 ms) `onSearchChange`; syncs back if the parent clears it.
- `BillsApprovalTabs.tsx`: replace both inline `<Input>`s with `BillsSearchInput`; remove `searchQuery` from the `onHeaderActionChange` effect dependencies so the header isn't re-created per keystroke.
- `BillsApprovalTable.tsx` filtering is unchanged.
