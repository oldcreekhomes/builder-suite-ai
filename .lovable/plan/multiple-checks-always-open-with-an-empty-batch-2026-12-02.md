# Multiple Checks: always open with an empty batch

## What's happening now
The page saves unfinished rows in your browser and fills them back in when you come back. That's why three projects showed up when you opened it.

## Change
- Each time you open Multiple Checks, you get 5 empty rows dated today, with no projects, banks, payees or amounts.
- Unfinished rows are no longer kept. If you leave the page before you click Save Batch, those rows are lost.
- Saved batches still show in the list below, exactly as they do now.

## Technical details
- `src/components/multi-entry/MultiCheckTable.tsx`: remove `loadDraft`, `draftCache` and the effect that saves to localStorage. Start `rows` as 5 `blankRow(new Date(), "cost_code")` and `entryType` as "cost_code". On mount, run `localStorage.removeItem("multi_check_draft_v1")` once to clear old drafts. Keep `clearAll` for its reset.
- Update the AGENTS.md rules about restoring multiple-check drafts: rows now start empty on every visit. Retrying a failed batch within the same visit stays as it is.
