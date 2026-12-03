export interface BillApproverInput {
  status: string;
  approved_by?: string | null;
  rejected_by?: string | null;
  projects?: { accounting_manager?: string | null; construction_manager?: string | null } | null;
}

/** Review: the job's reviewer. Rejected: last rejecter. Approved/Paid: approver. */
export const billApproverId = (b: BillApproverInput): string | null => {
  if (b.status === "draft") return b.projects?.accounting_manager || b.projects?.construction_manager || null;
  if (b.status === "void") return b.rejected_by || null;
  return b.approved_by || null;
};
