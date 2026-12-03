# Sort by Address in Manage Bills

## What changes
- On every Manage Bills tab that lets you sort by Vendor (Review, Rejected, Approved, Paid, Archived), the **Address** heading can also be clicked to sort, with the same arrows as Vendor.
- Click once for A→Z and again for Z→A.
- Bills on one address sort by that address's name. Bills split across several addresses (shown as "+19" and so on) go after the single-address bills, in either direction.
- The Address column only appears on jobs with more than one address, so the sort shows up wherever the column does.

## Technical details
- `src/components/bills/BillsApprovalTable.tsx`: add `'address'` to the `sortColumn`/`handleSort` types. In `sortedBills`, compare `getLotAllocationData(bill).display` with natural ordering (`localeCompare` with `numeric: true`). Bills where `uniqueLotCount > 1` always sort last.
- The Address `TableHead` (line ~1615) uses the same sort button markup as Vendor when `enableSorting` is on.
- No data or logic changes beyond the display order.
