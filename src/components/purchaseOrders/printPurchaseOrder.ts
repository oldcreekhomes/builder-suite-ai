import { supabase } from '@/integrations/supabase/client';
import { appendAllAttachmentPages, attachmentStorageLocation, downloadPublicAttachment, publicAttachmentURL, type POPrintAttachment } from './poPrintAttachments';

async function renderAttachment(file: POPrintAttachment | string, projectId: string, makeURL: (blob: Blob) => string, onProgress: (detail: string) => void): Promise<string[]> {
  const name = typeof file === 'string' ? file : file.name || file.id || 'Attached file';
  try {
    const origin = new URL(supabase.storage.from('project-files').getPublicUrl('').data.publicUrl).origin;
    const { bucket, path } = attachmentStorageLocation(file, projectId, origin);
    const publicURL = publicAttachmentURL(file, projectId, origin);
    onProgress(`Downloading ${name}…`);
    // Load the renderer while the PDF is downloading, rather than afterwards.
    const renderer = /\.pdf$/i.test(path) ? import('@/lib/pdfConfig') : undefined;
    let blob: Blob;
    if (publicURL) {
      blob = await downloadPublicAttachment(publicURL);
    } else {
      const { data, error } = await supabase.storage.from(bucket).download(path);
      if (error || !data) throw error || new Error('File could not be downloaded.');
      blob = data;
    }
    if (blob.type.includes('pdf') || /\.pdf$/i.test(path)) {
      const { pdfjs, ensurePdfWorker } = await (renderer || import('@/lib/pdfConfig'));
      ensurePdfWorker();
      const loading = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
      const pdf = await loading.promise;
      const images: string[] = [];
      try {
        for (let n = 1; n <= pdf.numPages; n++) {
          onProgress(`Building ${name}: page ${n} of ${pdf.numPages}…`);
          const page = await pdf.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(2, 4096 / Math.max(base.width, base.height)) });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Unable to prepare attachment page.');
          try {
            await page.render({ canvasContext: context, canvas, viewport }).promise;
            const pageBlob = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(result => result ? resolve(result) : reject(new Error('Unable to prepare attachment page.')), 'image/jpeg', 0.95);
            });
            images.push(makeURL(pageBlob));
          } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
        }
        return images;
      } finally { await loading.destroy(); }
    }
    if (blob.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(path)) {
      return [makeURL(blob)];
    }
    throw new Error('This file type cannot be printed; upload a PDF or image version.');
  } catch (error) {
    const detail = error instanceof Error ? error.message : typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : 'Unable to load attachment.';
    throw new Error(`${name}: ${detail}`);
  }
}

/** Resolve after `ms` even if the browser never settles the promise. */
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise.catch(() => fallback), new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms))]);
}

export async function printPurchaseOrder(purchaseOrderId: string, onProgress?: (detail: string) => void): Promise<void> {
  // Everything is built in this tab (a hidden frame) so the browser never
  // throttles the work as a background tab and pop-up blockers never interfere.
  const progress = (detail: string) => onProgress?.(detail);
  progress('Preparing purchase order…');
  const urls: string[] = [];
  const makeURL = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    return url;
  };
  const releaseURLs = () => urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  let frame: HTMLIFrameElement | undefined;
  const cleanup = () => { releaseURLs(); frame?.remove(); frame = undefined; };
  try {
    const { data, error } = await supabase.functions.invoke('send-po-email', {
      body: { purchaseOrderId, renderOnly: true },
      timeout: 20000,
    });
    if (error) {
      if ('context' in error && error.context instanceof Response) {
        const response = await error.context.json().catch(() => null);
        throw new Error(response?.error || `Unable to prepare purchase order (${error.context.status}).`);
      }
      throw new Error(`Unable to prepare purchase order: ${error.message}`);
    }
    if (typeof data?.html !== 'string') throw new Error(data?.error || 'Unable to load purchase order.');
    const files: (POPrintAttachment | string)[] = Array.isArray(data.files) ? data.files : [];
    let completed = 0;
    const attachmentPages: string[] = [];
    if (files.length) progress(`Preparing ${files.length} attached file${files.length === 1 ? '' : 's'}…`);
    await appendAllAttachmentPages(files, async file => {
      const pages = await renderAttachment(file, data.projectId || '', makeURL, progress);
      progress(`Prepared ${++completed} of ${files.length} attached files`);
      return pages;
    }, page => attachmentPages.push(page));

    const parsed = new DOMParser().parseFromString(data.html, 'text/html');
    // The email is a static document; never run scripts supplied in stored text.
    parsed.querySelectorAll('script, iframe, object, embed, base, meta[http-equiv="refresh"]').forEach(node => node.remove());
    parsed.querySelectorAll('*').forEach(node => {
      for (const attr of Array.from(node.attributes)) {
        if (/^on/i.test(attr.name) || /^(javascript|data):/i.test(attr.value.trim())) node.removeAttribute(attr.name);
      }
    });
    const style = parsed.createElement('style');
    style.textContent = `
      .po-attachment-page { width: 100%; height: 10.65in; display: flex; align-items: center; justify-content: center; break-before: page; page-break-before: always; break-inside: avoid; overflow: hidden; }
      .po-attachment-page img { display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
      @media print { .po-attachment-page { height: 10.15in; } }
    `;
    parsed.head.appendChild(style);
    for (const image of attachmentPages) {
      const section = parsed.createElement('section');
      section.className = 'po-attachment-page';
      const img = parsed.createElement('img');
      img.setAttribute('src', image);
      img.setAttribute('alt', 'Purchase order attachment');
      section.appendChild(img);
      parsed.body.appendChild(section);
    }
    const title = parsed.createElement('title');
    title.textContent = 'Purchase Order';
    parsed.head.appendChild(title);

    progress('Opening print preview…');
    frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(frame);
    const frameWindow = frame.contentWindow;
    const frameDoc = frame.contentDocument;
    if (!frameWindow || !frameDoc) throw new Error('Unable to open the print preview.');
    frameDoc.open();
    frameDoc.write('<!DOCTYPE html>' + parsed.documentElement.outerHTML);
    frameDoc.close();
    // Never let a slow font or image hold up printing indefinitely.
    await withTimeout(frameDoc.fonts.ready.then(() => undefined), 3000, undefined);
    await withTimeout(Promise.all(Array.from(frameDoc.images).map(image => image.decode().catch(() => undefined))).then(() => undefined), 8000, undefined);
    const printedFrame = frame;
    frameWindow.addEventListener('afterprint', () => { if (frame === printedFrame) cleanup(); }, { once: true });
    frameWindow.focus();
    frameWindow.print();
    // Safety net for browsers that never fire afterprint.
    setTimeout(() => { if (frame === printedFrame) cleanup(); }, 120000);
  } catch (error) {
    cleanup();
    throw error;
  }
}
