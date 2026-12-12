export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export function billMentionEmail(details: { sender: string; recipient: string; vendor: string; reference: string; project: string; amount: number; status: string; note: string; url: string }) {
  const e = escapeHtml;
  return `<div style="font-family:Arial,sans-serif;max-width:600px;color:#111"><h2>BuilderSuite ML</h2><p>${e(details.recipient)},</p><p><strong>${e(details.sender)}</strong> mentioned you in an internal bill note.</p><p><strong>Vendor:</strong> ${e(details.vendor)}<br><strong>Invoice:</strong> ${e(details.reference || '—')}<br><strong>Job:</strong> ${e(details.project || 'Company-wide')}<br><strong>Amount:</strong> ${e(new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(details.amount))}<br><strong>Status:</strong> ${e(details.status)}</p><blockquote style="border-left:3px solid #999;padding:12px;white-space:pre-wrap">${e(details.note)}</blockquote><p><a href="${e(details.url)}" style="display:inline-block;background:#111;color:white;padding:12px 20px;text-decoration:none;border-radius:6px">Open Bill in BuilderSuite</a></p><p style="font-size:12px;color:#666">Sign in with your BuilderSuite account to view the bill.</p></div>`;
}
export function mentionBillUrl(bill: { id: string; project_id?: string | null; status: string; rejected_at?: string | null }) {
  const tab = bill.rejected_at && bill.status === 'draft' ? 'rejected' : bill.status === 'draft' ? 'review' : bill.status === 'paid' ? 'pay' : 'approve';
  return `https://buildersuiteml.com/${bill.project_id ? `project/${bill.project_id}/` : ''}accounting/bills/approve?tab=${tab}&billId=${bill.id}`;
}
