import React, { useState } from 'react';
import { PurchaseOrdersTableRowContent } from './components/PurchaseOrdersTableRowContent';
import { SendPOEmailModal } from './SendPOEmailModal';
import { SendPOTestEmailModal } from './SendPOTestEmailModal';
import type { PurchaseOrder } from '@/hooks/usePurchaseOrders';
import { printPurchaseOrder } from './printPurchaseOrder';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MlProcessingMessage } from '@/components/ui/ml-processing-message';

interface PurchaseOrdersTableRowProps {
  item: PurchaseOrder;
  onDelete: (item: PurchaseOrder) => void;
  onUpdateNotes: (itemId: string, notes: string) => void;
  isSelected: boolean;
  onCheckboxChange: (itemId: string, checked: boolean) => void;
  isDeleting?: boolean;
  projectAddress?: string;
  projectId: string;
  onEditClick: (item: PurchaseOrder) => void;
}

export function PurchaseOrdersTableRow({
  item,
  onDelete,
  onUpdateNotes,
  isSelected,
  onCheckboxChange,
  isDeleting = false,
  projectAddress,
  projectId,
  onEditClick
}: PurchaseOrdersTableRowProps) {
  const [showSendModal, setShowSendModal] = useState(false);
  const [showTestEmailModal, setShowTestEmailModal] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printProgress, setPrintProgress] = useState('');
  const { toast } = useToast();

  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    setPrintProgress('');
    try {
      await printPurchaseOrder(item.id, setPrintProgress);
    } catch (error) {
      console.error('PO Print PDF failed', { purchaseOrderId: item.id, error });
      toast({ title: 'Unable to print purchase order',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive' });
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <>
      <Dialog open={isPrinting}>
        <DialogContent onEscapeKeyDown={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
          <DialogTitle className="sr-only">Building the file</DialogTitle>
          <DialogDescription className="sr-only">Preparing the purchase order and all attached pages for printing.</DialogDescription>
          <div role="status" aria-live="polite">
            <MlProcessingMessage text="Building the file" detail={printProgress || undefined} className="py-8" />
          </div>
        </DialogContent>
      </Dialog>
      <PurchaseOrdersTableRowContent
        item={item}
        isSelected={isSelected}
        isDeleting={isDeleting}
        onCheckboxChange={onCheckboxChange}
        onUpdateNotes={onUpdateNotes}
        onDelete={onDelete}
        onSendClick={() => setShowSendModal(true)}
        onTestEmailClick={() => setShowTestEmailModal(true)}
        onEditClick={() => onEditClick(item)}
        onPrintClick={handlePrint}
        isPrinting={isPrinting}
        projectId={projectId}
      />
      
      <SendPOEmailModal
        open={showSendModal}
        onOpenChange={setShowSendModal}
        purchaseOrder={item}
        projectAddress={projectAddress}
      />
      
      <SendPOTestEmailModal
        open={showTestEmailModal}
        onOpenChange={setShowTestEmailModal}
        purchaseOrder={item}
        projectAddress={projectAddress}
      />
    </>
  );
}