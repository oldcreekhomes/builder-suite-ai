import { supabase } from '@/integrations/supabase/client';
import { appendAllAttachmentPages, attachmentStorageLocation, type POPrintAttachment } from './poPrintAttachments';

async function renderAttachment(file: POPrintAttachment | string, projectId: string): Promise<string[]> {
  const name = typeof file === 'string' ? file : file.name || file.id || 'Attached file';
  try {
    const origin = new URL(supabase.storage.from('project-files').getPublicUrl('').data.publicUrl).origin;
    const { bucket, path } = attachmentStorageLocation(file, projectId, origin);
    const { data: blob, error } = await supabase.storage.from(bucket).download(path);
    if (error || !blob) throw error || new Error('File could not be downloaded.');
    if (blob.type.includes('pdf') || /\.pdf$/i.test(path)) {
      const { pdfjs, ensurePdfWorker } = await import('@/lib/pdfConfig');
      ensurePdfWorker();
      const loading = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
      const pdf = await loading.promise;
      const images: string[] = [];
      try {
        for (let n = 1; n <= pdf.numPages; n++) {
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
            images.push(canvas.toDataURL('image/png'));
          } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
        }
        return images;
      } finally { await loading.destroy(); }
    }
    if (blob.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(path)) {
      return [await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unable to read image.'));
        reader.onerror = () => reject(new Error('Unable to read image.'));
        reader.readAsDataURL(blob);
      })];
    }
    throw new Error('This file type cannot be printed; upload a PDF or image version.');
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : 'Unable to load attachment.'}`);
  }
}

export async function printPurchaseOrder(purchaseOrderId: string): Promise<void> {
  // Open synchronously while the menu click still grants popup permission.
  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Allow pop-ups to print this purchase order.');
  printWindow.opener = null;
  printWindow.document.title = 'Purchase Order';
  printWindow.document.body.textContent = 'Loading purchase order…';
  try {
    const { data, error } = await supabase.functions.invoke('send-po-email', {
      body: { purchaseOrderId, renderOnly: true },
    });
    if (error) throw error;
    if (typeof data?.html !== 'string') throw new Error(data?.error || 'Unable to load purchase order.');
    if (printWindow.closed) return;
    const document = new DOMParser().parseFromString(data.html, 'text/html');
    // The email is a static document; never run scripts supplied in stored text.
    document.querySelectorAll('script, iframe, object, embed, base, meta[http-equiv="refresh"]').forEach(node => node.remove());
    document.querySelectorAll('*').forEach(node => {
      for (const attr of Array.from(node.attributes)) {
        if (/^on/i.test(attr.name) || /^(javascript|data):/i.test(attr.value.trim())) node.removeAttribute(attr.name);
      }
    });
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
    const files: (POPrintAttachment | string)[] = Array.isArray(data.files) ? data.files : [];
    printWindow.document.title = files.length ? 'Preparing attached files…' : 'Purchase Order';
    await appendAllAttachmentPages(files, file => renderAttachment(file, data.projectId || ''), image => {
      if (printWindow.closed) throw new Error('Print window was closed.');
      const section = printWindow.document.createElement('section');
      section.className = 'po-attachment-page';
      const img = printWindow.document.createElement('img');
      img.src = image;
      img.alt = 'Purchase order attachment';
      section.appendChild(img);
      printWindow.document.body.appendChild(section);
    });
    printWindow.document.title = 'Purchase Order';
    await printWindow.document.fonts.ready;
    await Promise.all(Array.from(printWindow.document.images).map(image => image.decode()));
    if (printWindow.closed) return;
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    printWindow.close();
    throw error;
  }
}