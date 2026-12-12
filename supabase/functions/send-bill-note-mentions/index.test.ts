import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
Deno.env.set('SUPABASE_URL','https://mention.test');
Deno.env.set('SUPABASE_ANON_KEY','fixture-anon-key');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','fixture-admin-key');
Deno.env.set('RESEND_API_KEY','fixture-connection-key');
Deno.env.set('LOVABLE_API_KEY','fixture-app-key');
const { handler } = await import('./index.ts');
const id = '11111111-1111-4111-8111-111111111111';
const billId = '22222222-2222-4222-8222-222222222222';
const mention = { id, bill_id: billId, tagged_user_id: 'recipient', tagged_name: 'Matt Gray', created_by: 'author', note_text: '@Matt Gray please review', notification_sent_at: null };
const user = { id: 'author', home_builder_id: 'owner', confirmed: true, first_name: 'Jole Ann', last_name: 'Sorensen', email: 'author@example.test' };
function request(body: unknown, authenticated = true) { return new Request('https://mention.test/functions/v1/send-bill-note-mentions',{method:'POST',headers:{'Content-Type':'application/json',...(authenticated ? {Authorization:'Bearer fixture-token'} : {})},body:JSON.stringify(body)}); }
async function withFixture(run: (sent: object[], updates: object[]) => Promise<void>, options: { accessible?: boolean; sent?: boolean; fail?: boolean; excluded?: boolean; claimed?: boolean } = {}) {
 const original = globalThis.fetch; const sent: object[] = []; const updates: object[] = [];
 globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname==='connector-gateway.lovable.dev') { sent.push(JSON.parse(String(init?.body))); return options.fail ? Response.json({error:'Provider refused email'},{status:403}) : Response.json({id:'accepted-email'}); }
  if (url.pathname.includes('/auth/v1/user')) return Response.json({id:'author'});
  if (url.pathname.endsWith('/bill_note_mentions')) {
   if (init?.method==='PATCH') { updates.push(JSON.parse(String(init.body))); return new Response(null,{status:204}); }
   return Response.json(options.accessible===false ? [] : [{...mention,notification_sent_at: options.sent ? '2026-12-12T20:00:00Z' : null}]);
  }
  if (url.pathname.endsWith('/users')) {
   const who = url.searchParams.get('id');
   return Response.json(who==='eq.recipient' ? {...user,id:'recipient',first_name:'Matt',last_name:'Gray',email:'matt@example.test'} : user);
  }
  if (url.pathname.endsWith('/bills')) return Response.json({id:billId,owner_id:'owner',project_id:'job',vendor_id:'vendor',reference_number:'123',total_amount:12.34,status:'draft',rejected_at:null});
  if (url.pathname.endsWith('/projects')) return Response.json({address:'Nob Hill'});
  if (url.pathname.endsWith('/companies')) return Response.json({company_name:'Test Vendor'});
  if (url.pathname.endsWith('/project_access_exclusions')) return Response.json(options.excluded ? [{user_id:'recipient'}] : []);
  if (url.pathname.endsWith('/rpc/claim_bill_note_mention')) return Response.json(options.claimed !== false);
  throw new Error(`Unexpected fixture path: ${url.pathname}`);
 };
 try { await run(sent,updates); } finally { globalThis.fetch=original; }
}
Deno.test('Mention email requires authentication', async () => { const response=await handler(request({mentionIds:[id]},false)); assertEquals(response.status,401); await response.text(); });
Deno.test('Mention email validates IDs before database access', async () => { await withFixture(async sent => {const response=await handler(request({mentionIds:['bad']})); assertEquals(response.status,400); await response.text(); assertEquals(sent.length,0);}); });
Deno.test('Inaccessible mentions never disclose or email bill details', async () => { await withFixture(async sent => {const response=await handler(request({mentionIds:[id]})); assertEquals(response.status,403); await response.text(); assertEquals(sent.length,0);},{accessible:false}); });
Deno.test('A job-excluded recipient is never emailed', async () => {await withFixture(async (sent,updates) => {const response=await handler(request({mentionIds:[id]})); const body=await response.json(); assertEquals(body.results[0].status,'failed'); assertEquals(sent.length,0); assertEquals((updates[0] as any).notification_status,'failed');},{excluded:true});});
Deno.test('Already-sent notifications are not emailed again', async () => {await withFixture(async sent => {const response=await handler(request({mentionIds:[id,id]})); assertEquals((await response.json()).results[0].status,'sent'); assertEquals(sent.length,0);},{sent:true});});
Deno.test('Concurrent notification claims do not duplicate an email', async () => {await withFixture(async sent => {const response=await handler(request({mentionIds:[id]})); assertEquals((await response.json()).results[0].status,'sending'); assertEquals(sent.length,0);},{claimed:false});});
Deno.test('Successful notification includes saved note, invoice, cents and exact bill link', async () => {await withFixture(async (sent,updates) => {const response=await handler(request({mentionIds:[id]})); assertEquals((await response.json()).results[0].status,'sent'); assertEquals(sent.length,1); const email=sent[0] as any; assertEquals(email.to,['matt@example.test']); assert(email.html.includes('@Matt Gray please review')); assert(email.html.includes('$12.34')); assert(email.html.includes(`tab=review&amp;billId=${billId}`)); assertEquals((updates[0] as any).notification_status,'sent'); assert(!!(updates[0] as any).notification_sent_at);});});
Deno.test('Provider failure stays retryable and never falsely stamps sent', async () => {await withFixture(async (_sent,updates) => {const response=await handler(request({mentionIds:[id]})); assertEquals((await response.json()).results[0].status,'failed'); assertEquals((updates[0] as any).notification_status,'failed'); assertEquals((updates[0] as any).notification_sent_at,undefined); assertEquals((updates[0] as any).claimed_at,null);},{fail:true});});
Deno.test('Existing email options and attachments are preserved through the linked sender', async () => {
 await withFixture(async sent => {
  const { Resend } = await import('../_shared/resend.ts');
  const result = await new Resend().emails.send({from:'BuilderSuite ML <noreply@transactional.buildersuiteml.com>',to:['matt@example.test'],subject:'Test',html:'Body',replyTo:'author@example.test',attachments:[{filename:'invoice.pdf',content:'fixture-base64'}]});
  assertEquals(result.error,null); assertEquals(sent.length,1);
  assertEquals((sent[0] as any).reply_to,'author@example.test');
  assertEquals((sent[0] as any).attachments,[{filename:'invoice.pdf',content:'fixture-base64'}]);
 });
});
