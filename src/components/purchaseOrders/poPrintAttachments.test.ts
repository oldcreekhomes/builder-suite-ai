// @ts-ignore bun test runner
import { expect, test } from 'bun:test';
import { appendAllAttachmentPages, attachmentStorageLocation, downloadPublicAttachment, publicAttachmentURL } from './poPrintAttachments';

test('PO stays first, then every page of files follows in connected-file order', async () => {
  const pages = ['PO'];
  await appendAllAttachmentPages(['quote', 'drawing', 'photo'], async file =>
    file === 'quote' ? ['quote-page-1', 'quote-page-2'] : [file], page => pages.push(page));
  expect(pages).toEqual(['PO', 'quote-page-1', 'quote-page-2', 'drawing', 'photo']);
});
test('unreadable attachments stop printing rather than silently omit files', async () => {
  await expect(appendAllAttachmentPages(['missing'], async () => { throw new Error('File missing'); }, () => {}))
    .rejects.toThrow('File missing');
  await expect(appendAllAttachmentPages(['empty'], async () => [], () => {})).rejects.toThrow('no printable pages');
});
test('prepares three files concurrently without changing page order or exceeding the limit', async () => {
  let active = 0;
  let peak = 0;
  const firstBatch: string[] = [];
  const pages: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const preparing = appendAllAttachmentPages(['a', 'b', 'c', 'd'], async file => {
    active++;
    peak = Math.max(peak, active);
    firstBatch.push(file);
    await gate;
    active--;
    return [`${file}-1`, `${file}-2`];
  }, page => pages.push(page));
  expect(firstBatch).toEqual(['a', 'b', 'c']);
  release();
  await preparing;
  expect(peak).toBe(3);
  expect(pages).toEqual(['a-1', 'a-2', 'b-1', 'b-2', 'c-1', 'c-2', 'd-1', 'd-2']);
});
test('waits for in-flight preparation and appends nothing when a file fails', async () => {
  let completed = false;
  const pages: string[] = [];
  await expect(appendAllAttachmentPages(['bad', 'slow'], async file => {
    if (file === 'bad') throw new Error('Unreadable PDF');
    await new Promise(resolve => setTimeout(resolve, 10));
    completed = true;
    return ['slow-page'];
  }, page => pages.push(page))).rejects.toThrow('Unreadable PDF');
  expect(completed).toBe(true);
  expect(pages).toEqual([]);
});
test('resolves approved, direct, and legacy file storage without arbitrary external downloads', () => {
  const origin = 'https://storage.test';
  expect(attachmentStorageLocation({ url: `${origin}/storage/v1/object/public/project-files/proposals/approved/Quote%20A.pdf` }, 'job', origin))
    .toEqual({ bucket: 'project-files', path: 'proposals/approved/Quote A.pdf' });
  expect(attachmentStorageLocation({ bucket: 'project-files', path: 'specifications/a.pdf' }, 'job', origin))
    .toEqual({ bucket: 'project-files', path: 'specifications/a.pdf' });
  expect(attachmentStorageLocation({ id: 'file.pdf' }, 'job', origin))
    .toEqual({ bucket: 'project-files', path: 'purchase-orders/job/file.pdf' });
  expect(() => attachmentStorageLocation({ url: 'https://external.test/a.pdf' }, 'job', origin)).toThrow();
});

test('reuses only validated public storage links without changing signed or private downloads', () => {
  const origin = 'https://storage.test';
  const publicURL = `${origin}/storage/v1/object/public/project-files/purchase-orders/job/brochure.pdf`;
  expect(publicAttachmentURL({ url: publicURL }, 'job', origin)).toBe(publicURL);
  expect(publicAttachmentURL({ url: `${origin}/storage/v1/object/sign/project-files/private.pdf?token=test` }, 'job', origin)).toBeUndefined();
  expect(publicAttachmentURL({ bucket: 'project-files', path: 'private.pdf' }, 'job', origin)).toBeUndefined();
  expect(() => publicAttachmentURL({ url: 'https://external.test/a.pdf' }, 'job', origin)).toThrow('not in project storage');
});

test('public attachments download without credentials and preserve the PDF bytes', async () => {
  let credentials: RequestCredentials | undefined;
  const request = (async (_url, options) => {
    credentials = options?.credentials;
    return new Response('pdf-bytes', { headers: { 'Content-Type': 'application/pdf' } });
  }) as typeof fetch;
  const blob = await downloadPublicAttachment('https://storage.test/file.pdf', request);
  expect(credentials).toBe('omit');
  expect(blob.type).toBe('application/pdf');
  expect(await blob.text()).toBe('pdf-bytes');
});

test('failed and stalled downloads stop with an actionable error instead of hanging', async () => {
  const missing = (async () => new Response('', { status: 404 })) as typeof fetch;
  await expect(downloadPublicAttachment('https://storage.test/missing.pdf', missing)).rejects.toThrow('404');
  const stalled = ((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  })) as typeof fetch;
  await expect(downloadPublicAttachment('https://storage.test/slow.pdf', stalled, 5)).rejects.toThrow('timed out');
});