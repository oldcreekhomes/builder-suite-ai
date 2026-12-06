export interface POPrintAttachment {
  name?: string;
  id?: string;
  url?: string;
  bucket?: string;
  path?: string;
}

export function attachmentStorageLocation(file: POPrintAttachment | string, projectId: string, storageOrigin: string) {
  if (typeof file !== 'string' && file.bucket && file.path) return { bucket: file.bucket, path: file.path };
  if (typeof file !== 'string' && file.url) {
    const url = new URL(file.url);
    if (url.origin !== storageOrigin) throw new Error('Attachment is not in project storage.');
    const match = url.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);
    if (!match) throw new Error('Attachment storage path is invalid.');
    return { bucket: decodeURIComponent(match[1]), path: decodeURIComponent(match[2]) };
  }
  const id = typeof file === 'string' ? file : file.id || file.name;
  if (!id || !projectId) throw new Error('Attachment storage path is missing.');
  return { bucket: 'project-files', path: `purchase-orders/${projectId}/${id}` };
}

/** Sequential iteration preserves file order and includes every page of each file. */
export async function appendAllAttachmentPages<T>(
  files: T[],
  renderFile: (file: T) => Promise<string[]>,
  appendPage: (image: string) => void,
) {
  for (const file of files) {
    const pages = await renderFile(file);
    if (pages.length === 0) throw new Error('An attachment has no printable pages.');
    for (const page of pages) appendPage(page);
  }
}