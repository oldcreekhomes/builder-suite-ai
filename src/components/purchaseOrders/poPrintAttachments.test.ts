// @ts-ignore bun test runner
import { expect, test } from 'bun:test';
import { appendAllAttachmentPages, attachmentStorageLocation } from './poPrintAttachments';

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