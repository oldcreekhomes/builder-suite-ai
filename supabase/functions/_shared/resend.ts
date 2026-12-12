// All app emails use the linked Resend connection; payloads remain unchanged.
export async function sendResendEmail(payload: Record<string, unknown>, idempotencyKey?: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  if (!key || !lovableKey) throw new Error('Email connection is not configured');
  const { replyTo, scheduledAt, ...rest } = payload;
  const providerPayload = { ...rest, ...(replyTo ? { reply_to: replyTo } : {}), ...(scheduledAt ? { scheduled_at: scheduledAt } : {}) };
  const response = await fetch('https://connector-gateway.lovable.dev/resend/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': key,
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
    body: JSON.stringify(providerPayload), signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const details = await response.text();
    console.error(`Email provider failed [${response.status}]: ${details}`);
    throw new Error(`Email provider failed [${response.status}]: ${details}`);
  }
  const data = await response.json();
  if (!data.id) throw new Error('Email provider did not confirm acceptance');
  return data;
}
// Preserve the existing SDK-shaped interface for all existing email templates.
export class Resend {
  constructor(_key?: string) {}
  emails = { send: async (payload: Record<string, unknown>) => {
    try { return { data: await sendResendEmail(payload), error: null }; }
    catch (error) { return { data: null, error: { message: error instanceof Error ? error.message : String(error) } }; }
  } };
}
