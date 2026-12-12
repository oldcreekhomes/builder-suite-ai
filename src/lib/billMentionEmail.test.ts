// @ts-ignore
import { expect, test } from 'bun:test';
import { billMentionEmail, mentionBillUrl } from '../../supabase/functions/send-bill-note-mentions/email';
test('emails include the exact note safely and cent-precise invoice amount', () => {
 const html = billMentionEmail({ sender: 'Jole Ann', recipient: 'Matt', vendor: 'Vendor', reference: '123', project: 'Nob Hill', amount: 12.34, status: 'Rejected', note: '<script>bad</script> @Matt Gray please review', url: 'https://buildersuiteml.com/example' });
 expect(html).toContain('$12.34'); expect(html).toContain('Jole Ann'); expect(html).toContain('Rejected'); expect(html).toContain('&lt;script&gt;bad&lt;/script&gt; @Matt Gray please review'); expect(html).not.toContain('<script>');
});
test('rejected invoice emails open the rejected tab and specific bill', () => { expect(mentionBillUrl({ id: 'bill', project_id: 'job', status: 'draft', rejected_at: '2026-12-12' })).toBe('https://buildersuiteml.com/project/job/accounting/bills/approve?tab=rejected&billId=bill'); });
test('company-wide notes link to the existing manage bills page', () => { expect(mentionBillUrl({ id: 'bill', status: 'posted' })).toBe('https://buildersuiteml.com/accounting/bills/approve?tab=approve&billId=bill'); });
