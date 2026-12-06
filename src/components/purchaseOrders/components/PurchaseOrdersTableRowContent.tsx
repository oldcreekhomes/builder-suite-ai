import React, { useState } from 'react';
import { TableCell, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PurchaseOrdersTableRowActions } from './PurchaseOrdersTableRowActions';
import { NotesEditor } from './NotesEditor';
import { FilesCell } from './FilesCell';
import type { PurchaseOrder } from '@/hooks/usePurchaseOrders';

interface PurchaseOrdersTableRowContentProps {
  item: PurchaseOrder;
  isSelected: boolean;
  isDeleting: boolean;
  onCheckboxChange: (itemId: string, checked: boolean) => void;
  onUpdateNotes: (itemId: string, notes: string) => void;
  onDelete: (item: PurchaseOrder) => void;
  onSendClick: () => void;
  onTestEmailClick: () => void;
  onEditClick: () => void;
  onPrintClick: () => void;
  isPrinting: boolean;
  projectId: string;
}

export function PurchaseOrdersTableRowContent({
  item,
  isSelected,
  isDeleting,
  onCheckboxChange,
  onUpdateNotes,
  onDelete,
  onSendClick,
  onTestEmailClick,
  onEditClick,
  onPrintClick,
  isPrinting,
  projectId
}: PurchaseOrdersTableRowContentProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const costCode = item.cost_codes;
  const lines = (item as any).purchase_order_lines || [];
  const hasMultipleLines = lines.length > 1;

  // Group lines by cost code for tooltip
  const groupedLines = React.useMemo(() => {
    if (!hasMultipleLines) return [];
    const groups: Record<string, { code: string; name: string; total: number }> = {};
    lines.forEach((line: any) => {
      const cc = line.cost_codes;
      const key = cc?.id || 'unknown';
      if (!groups[key]) {
        groups[key] = { code: cc?.code || '—', name: cc?.name || 'Unknown', total: 0 };
      }
      groups[key].total += Number(line.amount) || 0;
    });
    return Object.values(groups).sort((a, b) => parseInt(a.code) - parseInt(b.code));
  }, [lines, hasMultipleLines]);

  const renderCostCodeCell = () => {
    if (!hasMultipleLines) {
      return (
        <div className="font-medium">
          {costCode ? `${costCode.code}: ${costCode.name}` : 'N/A'}
        </div>
      );
    }

    const firstLine = lines[0]?.cost_codes;
    const total = groupedLines.reduce((sum, g) => sum + g.total, 0);
    const count = groupedLines.length;

    if (count <= 1) {
      return (
        <div className="font-medium">
          {firstLine ? `${firstLine.code}: ${firstLine.name}` : 'N/A'}
        </div>
      );
    }

    const display = `${groupedLines[0].code}: ${groupedLines[0].name} +${count - 1}`;

    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger className="cursor-default font-medium text-left text-sm">
            {display}
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <div className="space-y-1">
              {groupedLines.map((g, i) => (
                <div key={i} className="flex justify-between gap-4 text-xs">
                  <span>{g.code}: {g.name}</span>
                  <span>${g.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              ))}
              <div className="border-t pt-1 flex justify-between gap-4 font-medium text-xs">
                <span>Total:</span>
                <span>${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };

  return (
    <TableRow>
      <TableCell className="w-12">
        <Checkbox
          checked={isSelected}
          onCheckedChange={(checked) => onCheckboxChange(item.id, checked as boolean)}
        />
      </TableCell>
      
      <TableCell>
        <div className="font-medium whitespace-nowrap">
          {item.po_number || 'Generating...'}
        </div>
      </TableCell>
      
      <TableCell>
        <div className={`${costCode?.parent_group ? 'ml-4' : ''}`}>
          {renderCostCodeCell()}
        </div>
      </TableCell>
      
      <TableCell>
        <div className="font-medium">
          {item.companies?.company_name || 'N/A'}
        </div>
      </TableCell>

      <TableCell>
        {(() => {
          const u = (item as any).created_by_user;
          const fn = u?.first_name || '';
          const ln = u?.last_name || '';
          const initials = `${fn.charAt(0)}${ln.charAt(0)}`.toUpperCase();
          const fullName = `${fn} ${ln}`.trim();
          if (!initials) return <span className="text-muted-foreground">—</span>;
          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {initials}
                  </div>
                </TooltipTrigger>
                <TooltipContent>{fullName || 'Unknown'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        })()}
      </TableCell>
      
      <TableCell>
        <div className="font-medium">
          {item.total_amount ? `$${item.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'N/A'}
        </div>
      </TableCell>
      
      <TableCell>
        {(() => {
          const firstSent = item.first_sent_at || item.sent_at;
          if (!firstSent) {
            return <div className="font-medium text-muted-foreground">Not sent</div>;
          }
          const fmt = (d: string) =>
            new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
          const sendCount = item.send_count ?? 1;
          const resent = sendCount > 1 && item.sent_at && item.sent_at !== firstSent;
          return (
            <div>
              <div className="font-medium">{fmt(firstSent)}</div>
              {resent && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="text-xs text-muted-foreground">
                        Resent {fmt(item.sent_at!)}
                        {sendCount > 2 ? ` (${sendCount}x)` : ''}
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <div>First sent {new Date(firstSent).toLocaleString('en-US')}</div>
                      <div>Last sent {new Date(item.sent_at!).toLocaleString('en-US')}</div>
                      <div>Total sends: {sendCount}</div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          );
        })()}
      </TableCell>

      
      <TableCell>
        <FilesCell files={item.files} projectId={projectId} />
      </TableCell>
      
      <PurchaseOrdersTableRowActions
        item={item}
        costCode={costCode}
        onDelete={onDelete}
        onSendClick={onSendClick}
        onTestEmailClick={onTestEmailClick}
        onEditClick={onEditClick}
        onPrintClick={onPrintClick}
        isPrinting={isPrinting}
        onNotesClick={() => setNotesOpen(true)}
        isDeleting={isDeleting}
      />

      <NotesEditor
        value={item.notes || ''}
        onChange={(notes) => onUpdateNotes(item.id, notes)}
        open={notesOpen}
        onOpenChange={setNotesOpen}
      />
    </TableRow>
  );
}
