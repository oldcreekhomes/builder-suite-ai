export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
function fmtDate(d?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
  return m ? `${m[2]}/${m[3]}/${m[1]}` : '—';
}
export function stripMentions(note: string, names: string[] = []) {
  // Remove @Name / @email tags for known team members so the comment reads as plain text.
  // Names are matched exactly (longest first) so multi-part names like "Jole Ann Sorensen" are removed whole.
  let text = String(note ?? '');
  const tokens = [...new Set(names.map(n => String(n ?? '').trim()).filter(n => n.length > 1))].sort((a, b) => b.length - a.length);
  for (const name of tokens) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`@${escaped}[,:]?(?=\\s|$)`, 'gi'), '');
  }
  return text.replace(/[ \t]{2,}/g, ' ').trim() || String(note ?? '').trim();
}
export function billMentionEmail(details: { sender: string; recipient: string; vendor: string; reference: string; project: string; amount: number; status: string; note: string; noteNames?: string[]; url: string; costCodes?: string[]; billDate?: string | null; dueDate?: string | null; files?: { name: string; url?: string | null }[] }) {
  const e = escapeHtml;
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif";
  const amount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(details.amount);
  const detailRow = (label: string, value: string) => `<tr>
    <td width="100" valign="top" style="padding:8px 12px 8px 0;font-size:14px;font-weight:600;color:#000000;font-family:${font};">${e(label)}</td>
    <td valign="top" style="padding:8px 0;font-size:14px;color:#000000;font-family:${font};overflow-wrap:anywhere;">${e(value)}</td>
  </tr>`;
  const pdfIcon = '<img src="https://buildersuiteml.com/__l5e/assets-v1/b20f90cd-f58f-488b-a808-9cb14b581100/bill-email-pdf-icon.png" width="18" height="18" alt="PDF" style="display:inline-block;vertical-align:middle;border:0;">';
  const filesHtml = details.files?.length ? details.files.map(f => f.url
    ? `<a href="${e(f.url)}" title="${e(f.name)}" style="display:inline-block;margin:0 8px 6px 0;color:#000000;text-decoration:none;font-size:14px;">${pdfIcon} <span style="text-decoration:underline;vertical-align:middle;">${e(f.name)}</span></a>`
    : `<span style="display:inline-block;margin:0 8px 6px 0;">${pdfIcon} ${e(f.name)}</span>`).join('<br>') : '—';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Bill Note Notification · BuilderSuite ML</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f5;font-family:${font};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="width:100%;background-color:#f5f5f5;">
    <tr><td align="center" valign="top" style="padding:40px 20px;">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="width:100%;max-width:600px;background-color:#ffffff;margin:0 auto;border-collapse:collapse;">
        <tr><td align="center" style="padding:40px 30px;background-color:#000000;">
          <h1 style="color:#ffffff;font-size:28px;font-weight:700;margin:0 0 10px;line-height:1.2;font-family:${font};">Bill Note Notification</h1>
          <p style="color:#ffffff;font-size:16px;margin:0;line-height:1.4;font-family:${font};"><a href="https://maps.google.com/?q=${e(encodeURIComponent(String(details.project || 'Company-wide')))}" target="_blank" style="color:#ffffff !important;text-decoration:none !important;"><span style="color:#ffffff !important;text-decoration:none !important;">${String(e(details.project || 'Company-wide')).replace(/ /g, " &#8203;")}</span></a></p>
        </td></tr>
        <tr><td style="padding:30px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:0 0 30px;border-collapse:collapse;border:1px solid #e5e5e5;">
            <tr><td style="background-color:#000000;color:#ffffff;padding:15px 20px;font-size:16px;font-weight:600;font-family:${font};">Internal Note</td></tr>
            <tr><td style="padding:20px 20px 0;color:#666666;font-size:14px;font-family:${font};">Comment from <strong style="color:#000000;">${e(details.sender)}</strong></td></tr>
            <tr><td style="padding:10px 20px 20px;color:#000000;font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;font-family:${font};">${e(details.note)}</td></tr>
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:0 0 30px;border-collapse:collapse;border:1px solid #e5e5e5;">
            <tr><td style="background-color:#000000;color:#ffffff;padding:15px 20px;font-size:16px;font-weight:600;font-family:${font};">Bill Details</td></tr>
            <tr><td style="padding:20px;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="border-collapse:collapse;">
                ${detailRow('Vendor:', details.vendor)}
                ${detailRow('Cost Code:', details.costCodes?.length ? details.costCodes.join(', ') : '—')}
                ${detailRow('Bill Date:', fmtDate(details.billDate))}
                ${detailRow('Due Date:', fmtDate(details.dueDate))}
                ${detailRow('Amount:', amount)}
                ${detailRow('Invoice #:', details.reference || '—')}
                <tr>
                  <td width="100" valign="top" style="padding:8px 12px 8px 0;font-size:14px;font-weight:600;color:#000000;font-family:${font};">Files:</td>
                  <td valign="top" style="padding:8px 0;font-size:14px;color:#000000;font-family:${font};overflow-wrap:anywhere;">${filesHtml}</td>
                </tr>
              </table>
            </td></tr>
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:separate;">
            <tr><td align="center" bgcolor="#000000" style="background-color:#000000;border-radius:4px;">
              <a href="${e(details.url)}" style="display:inline-block;padding:14px 24px;color:#ffffff !important;text-decoration:none;font-size:14px;font-weight:600;font-family:${font};">Open Bill in BuilderSuite</a>
            </td></tr>
          </table>
          <p style="font-size:12px;color:#666666;margin:15px 0 0;line-height:1.5;font-family:${font};">Sign in with your BuilderSuite account to view the bill.</p>
        </td></tr>
        <tr><td align="center" style="padding:25px 30px;border-top:1px solid #e5e5e5;background-color:#f8f8f8;">
          <a href="https://www.buildersuiteml.com" style="color:#000000;font-size:12px;line-height:1.4;font-family:${font};text-decoration:none;">www.buildersuiteml.com</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
export function mentionBillUrl(bill: { id: string; project_id?: string | null; status: string; rejected_at?: string | null }) {
  const tab = bill.rejected_at && bill.status === 'draft' ? 'rejected' : bill.status === 'draft' ? 'review' : bill.status === 'paid' ? 'pay' : 'approve';
  return `https://buildersuiteml.com/${bill.project_id ? `project/${bill.project_id}/` : ''}accounting/bills/approve?tab=${tab}&billId=${bill.id}`;
}
