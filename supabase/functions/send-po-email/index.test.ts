import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';

// Unit fixtures only: no real credentials, database writes, or emails.
Deno.env.set('SUPABASE_URL', 'https://po-print.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'fixture-service-key');
Deno.env.set('SUPABASE_ANON_KEY', 'fixture-anon-key');
Deno.env.set('RESEND_API_KEY', 'fixture-email-key');
const { handler } = await import('./index.ts');
const poId = '11111111-1111-4111-8111-111111111111';
const projectId = '22222222-2222-4222-8222-222222222222';
const companyId = '33333333-3333-4333-8333-333333333333';

function request(body: object, signedIn = true) {
  return new Request('https://po-print.test/functions/v1/send-po-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(signedIn ? { Authorization: 'Bearer fixture-user-token' } : {}) },
    body: JSON.stringify(body),
  });
}

Deno.test('Print PDF requires a valid PO ID and a signed-in caller', async () => {
  const invalid = await handler(request({ renderOnly: true, purchaseOrderId: 'not-a-uuid' }));
  assertEquals(invalid.status, 400);
  await invalid.text();
  const unsigned = await handler(request({ renderOnly: true, purchaseOrderId: poId }, false));
  assertEquals(unsigned.status, 401);
  await unsigned.text();
});

Deno.test('Print PDF respects existing PO read access', async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async (input) => {
    requests++;
    const url = String(input instanceof Request ? input.url : input);
    return Response.json(url.includes('/auth/v1/user') ? { id: 'fixture-user' } : []);
  };
  try {
    const response = await handler(request({ renderOnly: true, purchaseOrderId: poId }));
    assertEquals(response.status, 403);
    await response.text();
    assertEquals(requests, 2); // No elevated resolvers run after access is denied.
  } finally { globalThis.fetch = original; }
});

for (const lineCount of [1, 2]) {
  Deno.test(`Print PDF uses identical email content for ${lineCount} line(s), without send or storage writes`, async () => {
    const original = globalThis.fetch;
    const writes: string[] = [];
    let emailHTML = '';
    const po = { id: poId, project_id: projectId, company_id: companyId, po_number: '2026-2401N-0105',
      total_amount: 2052.8, cost_code_id: 'code-id', files: [{ name: 'approved.pdf', url: 'https://files.test/approved.pdf' }] };
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      const method = init?.method || (input instanceof Request ? input.method : 'GET');
      if (method !== 'GET') writes.push(url.pathname);
      if (url.hostname === 'connector-gateway.lovable.dev') {
        emailHTML = JSON.parse(String(init?.body)).html;
        return Response.json({ id: 'fixture-email' });
      }
      if (url.pathname === '/auth/v1/user') return Response.json({ id: 'fixture-user' });
      const table = url.pathname.split('/').pop();
      let rows: object[] = [];
      if (table === 'project_purchase_orders') rows = [po];
      if (table === 'projects') rows = [{ id: projectId, address: '2401 N Potomac Street', construction_manager: 'manager-id' }];
      if (table === 'companies') rows = [{ company_name: 'Fabuwood' }];
      if (table === 'users') rows = [{ id: 'manager-id', first_name: 'Erica', last_name: 'Gray', email: 'fixture@example.test', phone_number: '555-0100' }];
      if (table === 'cost_codes') rows = [{ id: 'code-id', code: '4390', name: 'Exterior Doors' }];
      if (table === 'purchase_order_lines') rows = Array.from({ length: lineCount }, (_, i) => ({ cost_code_id: 'code-id', description: `Door ${i + 1}`, quantity: 1, unit_cost: 2052.8 / lineCount, amount: 2052.8 / lineCount }));
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      return Response.json(headers.get('Accept')?.includes('vnd.pgrst.object') ? rows[0] || null : rows);
    };
    try {
      const printed = await handler(request({ renderOnly: true, purchaseOrderId: poId }));
      assertEquals(printed.status, 200);
      const { html, files, projectId: printedProjectId } = await printed.json();
      assertEquals(files, po.files);
      assertEquals(printedProjectId, projectId);
      assertEquals(writes, []);
      // Ordinary email mode runs the very same renderer. Only the email delivery is mocked.
      const emailed = await handler(request({ purchaseOrderId: poId, companyId, testEmail: 'fixture@example.test',
        companyName: 'Fabuwood', projectAddress: '2401 N Potomac Street', totalAmount: 2052.8 }));
      assertEquals(emailed.status, 200);
      await emailed.text();
      assert(emailHTML.length > 0);
      assertEquals(html, emailHTML);
    } finally { globalThis.fetch = original; }
  });
}

Deno.test('Print checks approved proposal metadata without downloading PDFs and retains original files when absent', async () => {
  const original = globalThis.fetch;
  const storageRequests: string[] = [];
  const po = { id: poId, project_id: projectId, company_id: companyId, po_number: '2026-2401N-0105',
    total_amount: 2052.8, cost_code_id: 'code-id', bid_package_id: 'bid-id', files: [] };
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.pathname.startsWith('/storage/')) {
      storageRequests.push(url.pathname);
      assertEquals(url.pathname, '/storage/v1/object/list/project-files');
      const body = JSON.parse(String(init?.body));
      return Response.json(body.search === 'approved.pdf' ? [{ name: 'approved.pdf' }] : []);
    }
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'fixture-user' });
    const table = url.pathname.split('/').pop();
    let rows: object[] = [];
    if (table === 'project_purchase_orders') rows = [po];
    if (table === 'projects') rows = [{ id: projectId, address: '2401 N Potomac Street' }];
    if (table === 'companies') rows = [{ company_name: 'Fabuwood' }];
    if (table === 'cost_codes') rows = [{ id: 'code-id', code: '4390', name: 'Exterior Doors' }];
    if (table === 'project_bids') rows = [{ proposals: ['approved.pdf', 'original.pdf'] }];
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    return Response.json(headers.get('Accept')?.includes('vnd.pgrst.object') ? rows[0] || null : rows);
  };
  try {
    const printed = await handler(request({ renderOnly: true, purchaseOrderId: poId }));
    assertEquals(printed.status, 200);
    const { files } = await printed.json();
    assertEquals(files.map((file: { name: string }) => file.name), ['approved.pdf', 'original.pdf']);
    assert(files[0].url.endsWith('proposals%2Fapproved%2Fapproved.pdf'));
    assert(files[1].url.endsWith('proposals/original.pdf'));
    assertEquals(storageRequests.length, 2);
  } finally { globalThis.fetch = original; }
});