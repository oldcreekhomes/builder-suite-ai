import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { sendResendEmail } from '../_shared/resend.ts';
import { billMentionEmail, mentionBillUrl } from './email.ts';
const schema = z.object({ mentionIds: z.array(z.string().uuid()).min(1).max(50) });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
export async function handler(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'Sign in to send notifications' }, 401);
  const url = Deno.env.get('SUPABASE_URL')!;
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return json({ error: 'Invalid session' }, 401);
  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const input = schema.safeParse(body);
  if (!input.success) return json({ error: input.error.flatten().fieldErrors }, 400);
  try {
    // The caller must be able to read each notification under bill + job RLS.
    const { data: mentions, error } = await caller.from('bill_note_mentions').select('*').in('id', [...new Set(input.data.mentionIds)]);
    if (error) throw error;
    if (mentions?.length !== new Set(input.data.mentionIds).size) return json({ error: 'Notification not accessible' }, 403);
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: sender } = await admin.from('users').select('*').eq('id', user.id).single();
    if (!sender?.confirmed || sender.access_revoked || sender.pending_removal_at) return json({ error: 'Account is not active' }, 403);
    const results = [];
    for (const mention of mentions || []) {
      if (mention.notification_sent_at) { results.push({ id: mention.id, status: 'sent' }); continue; }
      const { data: bill, error: billError } = await caller.from('bills').select('id,owner_id,project_id,vendor_id,reference_number,total_amount,status,rejected_at,bill_date,due_date').eq('id', mention.bill_id).single();
      if (billError || !bill || (sender.home_builder_id || sender.id) !== bill.owner_id) return json({ error: 'Bill not accessible' }, 403);
      const { data: recipient } = await admin.from('users').select('*').eq('id', mention.tagged_user_id).single();
      const { data: exclusions, error: exclusionError } = bill.project_id ? await admin.from('project_access_exclusions').select('user_id').eq('project_id', bill.project_id).eq('user_id', mention.tagged_user_id) : { data: [], error: null };
      if (!recipient?.confirmed || recipient.access_revoked || recipient.pending_removal_at || (recipient.home_builder_id || recipient.id) !== bill.owner_id || exclusionError || (recipient.id !== bill.owner_id && exclusions?.length)) {
        await admin.from('bill_note_mentions').update({ notification_status: 'failed', notification_error: 'Recipient no longer has access', claimed_at: null }).eq('id', mention.id);
        results.push({ id: mention.id, status: 'failed' }); continue;
      }
      const { data: claimed, error: claimError } = await admin.rpc('claim_bill_note_mention', { _id: mention.id });
      if (claimError) throw claimError;
      if (!claimed) { results.push({ id: mention.id, status: 'sending' }); continue; }
      try {
        const { data: vendor } = await caller.from('companies').select('company_name').eq('id', bill.vendor_id).maybeSingle();
        const { data: project } = bill.project_id ? await caller.from('projects').select('address').eq('id', bill.project_id).single() : { data: null };
        if (bill.project_id && !project) throw new Error('Job not accessible');
        const { data: author } = await admin.from('users').select('first_name,last_name').eq('id', mention.created_by).maybeSingle();
        const senderName = `${author?.first_name || ''} ${author?.last_name || ''}`.trim() || 'A team member';
        const vendorName = vendor?.company_name || 'Vendor';
        const { data: lines } = await caller.from('bill_lines').select('cost_codes(code,name)').eq('bill_id', bill.id);
        const costCodes = [...new Set((lines || []).map((l: any) => l.cost_codes ? `${l.cost_codes.code} - ${l.cost_codes.name}` : null).filter(Boolean))] as string[];
        const { data: atts } = await caller.from('bill_attachments').select('file_name,file_path').eq('bill_id', bill.id);
        const files = await Promise.all((atts || []).filter((a: any) => a.file_name).map(async (a: any) => {
          const { data: signed } = a.file_path ? await admin.storage.from('bill-attachments').createSignedUrl(a.file_path, 60 * 60 * 24 * 7) : { data: null };
          return { name: a.file_name, url: signed?.signedUrl || null };
        }));
        const { data: noteMentions } = await caller.from('bill_note_mentions').select('tagged_name').eq('bill_id', bill.id);
        const noteNames = [...new Set([senderName, recipient.email, sender.email, ...(noteMentions || []).map((m: any) => m.tagged_name)].filter(Boolean))] as string[];
        await sendResendEmail({ from: 'BuilderSuite ML <noreply@transactional.buildersuiteml.com>', to: [recipient.email],
          subject: `${senderName} mentioned you regarding invoice ${bill.reference_number || ''}`.trim(),
          html: billMentionEmail({ sender: senderName, recipient: recipient.first_name || mention.tagged_name, vendor: vendorName, reference: bill.reference_number, project: project?.address, amount: Number(bill.total_amount), status: bill.rejected_at && bill.status === 'draft' ? 'Rejected' : bill.status === 'draft' ? 'Review' : bill.status === 'posted' ? 'Approved' : bill.status, note: mention.note_text, noteNames, url: mentionBillUrl(bill), costCodes, billDate: bill.bill_date, dueDate: bill.due_date, files }) }, `bill-mention-${mention.id}-${claimed === true ? Date.now() : ''}`);
        const { error: updateError } = await admin.from('bill_note_mentions').update({ notification_status: 'sent', notification_sent_at: new Date().toISOString(), notification_error: null, claimed_at: null }).eq('id', mention.id);
        if (updateError) throw updateError;
        results.push({ id: mention.id, status: 'sent' });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await admin.from('bill_note_mentions').update({ notification_status: 'failed', notification_error: message, claimed_at: null }).eq('id', mention.id);
        results.push({ id: mention.id, status: 'failed', error: message });
      }
    }
    return json({ results });
  } catch (error) { return json({ error: error instanceof Error ? error.message : String(error) }, 500); }
}
if (import.meta.main) Deno.serve(handler);
