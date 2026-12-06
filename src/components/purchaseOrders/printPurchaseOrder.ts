import { supabase } from '@/integrations/supabase/client';
import { appendAllAttachmentPages, attachmentStorageLocation, downloadPublicAttachment, publicAttachmentURL, type POPrintAttachment } from './poPrintAttachments';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MlProcessingMessage } from '@/components/ui/ml-processing-message';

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

export async function printPurchaseOrder(purchaseOrderId: string, onProgress?: (detail: string) => void): Promise<void> {
  // Open synchronously while the menu click still grants popup permission.
  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Allow pop-ups to print this purchase order.');
  printWindow.opener = null;
  printWindow.document.title = 'Purchase Order';
  // Show the same shared animation in the popup as in the original tab.
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => {
    const copy = node.cloneNode(true) as HTMLElement;
    if (node instanceof HTMLLinkElement) copy.setAttribute('href', node.href);
    printWindow.document.head.appendChild(copy);
  });
  const container = printWindow.document.createElement('div');
  container.className = 'min-h-screen flex items-center justify-center bg-background';
  container.setAttribute('role', 'status');
  printWindow.document.body.appendChild(container);
  const loader = createRoot(container);
  const progress = (detail: string) => {
    onProgress?.(detail);
    if (!printWindow.closed) loader.render(createElement(MlProcessingMessage, { text: 'Building the file', detail }));
  };
  progress('Preparing purchase order…');
  const urls: string[] = [];
  const makeURL = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    return url;
  };
  const releaseURLs = () => urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  printWindow.addEventListener('afterprint', releaseURLs, { once: true });
  printWindow.addEventListener('beforeunload', releaseURLs, { once: true });
  let loaderMounted = true;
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
    if (printWindow.closed) return;
    const files: (POPrintAttachment | string)[] = Array.isArray(data.files) ? data.files : [];
    let completed = 0;
    const attachmentPages: string[] = [];
    if (files.length) progress(`Preparing ${files.length} attached file${files.length === 1 ? '' : 's'}…`);
    await appendAllAttachmentPages(files, async file => {
      if (printWindow.closed) throw new Error('Print window was closed.');
      const pages = await renderAttachment(file, data.projectId || '', makeURL, progress);
      progress(`Prepared ${++completed} of ${files.length} attached files`);
      return pages;
    }, page => attachmentPages.push(page));
    if (printWindow.closed) { releaseURLs(); return; }
    const document = new DOMParser().parseFromString(data.html, 'text/html');
    // The email is a static document; never run scripts supplied in stored text.
    document.querySelectorAll('script, iframe, object, embed, base, meta[http-equiv="refresh"]').forEach(node => node.remove());
    document.querySelectorAll('*').forEach(node => {
      for (const attr of Array.from(node.attributes)) {
        if (/^on/i.test(attr.name) || /^(javascript|data):/i.test(attr.value.trim())) node.removeAttribute(attr.name);
      }
    });
    loader.unmount();
    loaderMounted = false;
    printWindow.document.open();
    printWindow.document.write('<!DOCTYPE html>' + document.documentElement.outerHTML);
    printWindow.document.close();
    const style = printWindow.document.createElement('style');
    style.textContent = `
      .po-attachment-page { width: 100%; height: 10.65in; display: flex; align-items: center; justify-content: center; break-before: page; break-inside: avoid; overflow: hidden; }
      .po-attachment-page img { display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
      @media print { .po-attachment-page { height: 10.15in; } }
    `;
    printWindow.document.head.appendChild(style);
    for (const image of attachmentPages) {
      if (printWindow.closed) throw new Error('Print window was closed.');
      const section = printWindow.document.createElement('section');
      section.className = 'po-attachment-page';
      const img = printWindow.document.createElement('img');
      img.src = image;
      img.alt = 'Purchase order attachment';
      section.appendChild(img);
      printWindow.document.body.appendChild(section);
    }
    printWindow.document.title = 'Purchase Order';
    onProgress?.('Opening print preview…');
    await printWindow.document.fonts.ready;
    await Promise.all(Array.from(printWindow.document.images).map(image => image.decode()));
    if (printWindow.closed) return;
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    releaseURLs();
    printWindow.close();
    throw error;
  } finally {
    if (loaderMounted) loader.unmount();
  }
}