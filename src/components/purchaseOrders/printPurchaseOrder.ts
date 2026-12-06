import { supabase } from '@/integrations/supabase/client';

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
    await printWindow.document.fonts.ready;
    await Promise.all(Array.from(printWindow.document.images).map(image => image.decode().catch(() => {})));
    if (printWindow.closed) return;
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    printWindow.close();
    throw error;
  }
}