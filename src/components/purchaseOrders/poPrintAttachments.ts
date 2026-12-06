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

/** Only reuse a public URL after validating that it belongs to our storage. */
export function publicAttachmentURL(file: POPrintAttachment | string, projectId: string, storageOrigin: string): string | undefined {
  attachmentStorageLocation(file, projectId, storageOrigin);
  if (typeof file === 'string' || !file.url) return undefined;
  const url = new URL(file.url);
  return url.pathname.startsWith('/storage/v1/object/public/') ? url.href : undefined;
}

export async function downloadPublicAttachment(url: string, request: typeof fetch = fetch, timeoutMs = 20000): Promise<Blob> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Public email links need no session refresh or authenticated storage round-trip.
    const response = await request(url, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) throw new Error(`File download failed (${response.status}).`);
    return await response.blob();
  } catch (error) {
    if (controller.signal.aborted) throw new Error('File download timed out. Please try printing again.');
    throw error;
  } finally { clearTimeout(timer); }
}

/** Prepare up to three files concurrently, then append in original order. */
export async function appendAllAttachmentPages<T>(
  files: T[],
  renderFile: (file: T) => Promise<string[]>,
  appendPage: (image: string) => void,
) {
  const rendered: string[][] = new Array(files.length);
  let next = 0;
  let failed = false;
  const workers = Array.from({ length: Math.min(3, files.length) }, async () => {
    while (!failed && next < files.length) {
      const index = next++;
      try {
        const pages = await renderFile(files[index]);
        if (pages.length === 0) throw new Error('An attachment has no printable pages.');
        rendered[index] = pages;
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  });
  // Drain in-flight work before rejecting so callers can release every resource.
  const results = await Promise.allSettled(workers);
  const failure = results.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
  for (const pages of rendered) {
    for (const page of pages) appendPage(page);
  }
}