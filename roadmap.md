# Roadmap

## In progress
- [x] Inline register editing: Date, Name, Account, Description, Amount; Invoice column removed. Rollback-only source/ledger and lock tests passed; actual register browser fixture exercised all five fields, failed saves, and reconciled locks. Signed-in live save unavailable (external auth).
- [x] Transaction Details category editing: shared account/cost-code editor, per-split selection, atomic source/ledger save, permissions and closed/reconciled locks. Rollback-only SQL tests and isolated browser checks passed; signed-in live register save remains unverified (external auth).
- [x] Internal bill notes: inline team mentions, tenant/job-safe notification history, immediate email dispatch, direct bill links and retries; browser fixture and focused logic/email tests passed. Actual signed-in live email delivery remains unverified (external auth).
- [x] PO Print PDF rebuilt to prepare and print on the same page (hidden frame) instead of a pop-up tab; browser check with the real brochure + 2 files reached the print screen in 2.26s with no errors. Signed-in real-PO check unavailable (external auth).
- [x] Investigate the reported 30-second PO print failure: server logs completed the reported PO in about one second; its actual brochure downloaded and printed in a real-row browser check. Public attachment downloads now bypass auth refresh, render/public-download waits are bounded, progress identifies the file/page, and actual errors are preserved/logged. Eight regression tests passed; actual brochure + PO printed in 1.68s with a mocked render response, immediate feedback and no runtime errors. The exact signed-in failure remains unreproduced because external auth prevents sandbox sign-in.
  - Checked the job PO table, row/content/actions bridge, progress dialog, popup, shared attachment resolver/download/rendering and render-only/email function. All PO print entry points use the same corrected path; no other PO-print background job or database function exists. Email layout, permissions and existing paid/sent/closed records remain unchanged.
- [x] Speed up PO Print PDF preparation and immediately show the shared animated “Building the file…” indicator; five attachment tests and five email/print tests passed, browser fixture printed all six pages in 2.47s with feedback at 0.33s; real signed-in PO timing unavailable with external auth.
  - Rule: Print PDF must show immediate preparation feedback and include every file in order without unnecessary repeated downloads. Checked the PO row, row-content bridge, Actions menu, print popup, PDF/image preparation, shared processing indicator, and render-only/email function; print paths now comply and email content remains identical. No separate print background job or database function exists on this path; no saved or sent records changed.
- [x] Append every connected PDF page and image after the PO in Print PDF, preserving the shared email layout and stopping on unreadable attachments; seven tests passed and browser produced exactly four pages (PO + two-page PDF + image); signed-in real PO verification unavailable with external auth.
- [x] Add PO Print PDF action using the email renderer without sending emails or changing send history; four tests and isolated browser printing passed; signed-in real PO verification unavailable with external auth.
- [x] Match single-lot bill address labels and checklist to multi-lot rows in both bill editors; 19 tests passed and shared selector verified; actual signed-in bill save unavailable with external auth.
- [x] Selective lot splits: range/checklist, cent-exact preview, reallocation and accurate subset labels across bills and journal entries; 15 tests passed and nested selector verified desktop/mobile; signed-in Nob Hill saving unavailable with external auth.
- [x] Distinct credit card refund heading, selected toggle and total using themed emerald cues; accounting behavior unchanged.
- [x] Fix lot-split bill editing without silent total changes; 18 tests and real input browser checks passed; audit of 2,985 bills across 19 jobs delivered (5 documented related incidents, 5 suspected double-line records, 7 other mismatches); no historical records changed; authenticated save/payment verification and undocumented historical incidents unavailable.
- [x] Reconciliation Review: vendor credits on payments counted permanently (saved payment totals; clearing tags credit side; past months backfilled; OW Nov–Mar match statements; 3 tests passed)
- [x] Cash Position: search box hidden on PM dashboard only, accountant keeps it (shared component conditional; build OK; signed-in visual verification unavailable with external auth)
- [x] Accountant dashboard Active Jobs rows tightened to Cash Position density via shared `.table-compact` (build OK; rendered rows measured 33px vs 45px before; Cash Position rows unchanged at 32px; signed-in visual verification unavailable with external auth)
- [x] Compact shared Cash Position rows, hide Manager only on PM, fit five PM columns, and remove explanatory note (7 tests passed; build OK; signed-in visual verification unavailable with external auth)
- [x] Shared Cash Position on PM dashboard: Accounting Manager filtering, equal top panels, half-width alerts/cash, remove Recent Photos, keep forecast (7 tests passed; build OK; authenticated visual verification unavailable with external auth)
- [x] Multiple Checks: entered-order summary, checked file saving with safe retry, wider cost code, corrected alignment (6 tests passed; signed-in verification unavailable)
- [x] Multiple Checks: cents on blur and all entry fields in saved summary (build and allocation tests passed; signed-in verification unavailable with external auth)
- [x] Cash Position card below Multiple Project Entries (Owner + Accountant dashboards)
  - [x] Card UI: Active Amount | Approved Bills (10/15/20 days) | Total (green/red)
  - [x] Balance sourced from the bank account ledger (default bank preselected, dropdown to switch)
- [ ] Plaid live balance feed (waiting on Plaid approval)
  - [ ] Connection storage table + RLS
  - [ ] Edge functions: plaid-link-token, plaid-exchange-token, plaid-refresh-balance
  - [ ] Switch Column 1 from book balance to live bank balance

- [x] Enter Multiple Checks: full width, file attachments, lot split divider, draft saved across navigation
- [x] Enter Multiple Checks: one visible row per split check with lot-count hover breakdown (grouping/math tests passed; signed-in UI verification unavailable with external auth)

## Open (blocked on user)
- [x] Restore confirmed identical PDF for all six Oct 12 batch checks and protect shared file references from deletion (six attachments verified; three deletion-safety tests passed; signed-in preview unavailable)
- [ ] Green Landscaping MSG527 — how/when was it actually paid?
- [ ] Airtron at 1 East Custis — resend HVAC package invite or upload proposal
- [x] Hide jobs from employees turned off in Employee Access (server-side block + menu fail-closed); signed-in check as Steven unavailable
- [ ] Journal Entry Memorize button (paused)
- [x] Representative service areas: editable company-area defaults on Add Company, explicit saving, and all 38 blank existing representatives backfilled; schedule notification and region filters still apply
- [x] Drawings discipline tabs: Civil first, no All tab, counts, automatic routing and editable upload discipline; 11 tests and isolated browser checks passed, including saved override payload
- [x] Reconcile? per-job checkbox in Add Account and Chart of Accounts drives the Reconcile Accounts list (rule tests and isolated browser check passed; signed-in check unavailable)
- [x] Credit card reconciliation: selected-account charges/refunds and payments, preserved signed balances, safe selection/save/review/undo. 23 focused accounting tests and real-screen mocked browser checks passed; signed-in live check unavailable (external auth).
