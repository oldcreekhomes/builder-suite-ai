import { useState, type ReactNode } from 'react';
import { Divide } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { selectLotByClick, splitLotAmounts, type SplitLot } from '@/lib/lotSplit';

interface SplitProps {
  lots: SplitLot[];
  total: number;
  disabled?: boolean;
  onSplit: (lots: SplitLot[], amounts: number[]) => void;
}

// ÷ divides evenly across every lot on the job in one click.
export function LotSplitButton({ lots, total, disabled, onSplit, ...rest }: SplitProps & { selectedLotIds?: string[] }) {
  void rest;
  return (
    <Button type="button" size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Split across all lots" title="Split across all lots"
      disabled={disabled || lots.length < 2 || total <= 0}
      onClick={e => { e.stopPropagation(); onSplit(lots, splitLotAmounts(total, lots.length)); }}>
      <Divide className="h-4 w-4" />
    </Button>
  );
}

// Clicking a split line's address opens a checklist of the job's lots to re-divide across.
export function LotPicker({ lots, total, selectedLotIds = [], disabled, onSplit, children }: SplitProps & { selectedLotIds?: string[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const selected = lots.filter(l => ids.includes(l.id));
  const amounts = splitLotAmounts(total, selected.length);
  return (
    <Popover open={open} onOpenChange={value => {
      if (value && disabled) return;
      if (value) {
        setIds(selectedLotIds.filter(id => lots.some(l => l.id === id)));
        setAnchorId(null);
      }
      setOpen(value);
    }}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent side="top" align="start" collisionPadding={16} className="w-72 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto space-y-3" onClick={e => e.stopPropagation()}>
        <label className="flex min-h-9 items-center gap-2 border-b pb-2 text-sm font-medium cursor-pointer">
          <Checkbox checked={lots.length > 0 && ids.length === lots.length ? true : ids.length > 0 ? 'indeterminate' : false} aria-label="Select all lots"
            onCheckedChange={checked => { setIds(checked === true ? lots.map(l => l.id) : []); setAnchorId(null); }} />
          <span>Select all lots ({lots.length})</span>
        </label>
        <div className="flex gap-x-4">
          {[lots.slice(0, Math.ceil(lots.length / 2)), lots.slice(Math.ceil(lots.length / 2))].filter(c => c.length > 0).map((column, i) => (
            <div key={i} className="flex min-w-0 flex-1 flex-col">
              {column.map(lot => <label key={lot.id} title="Shift-click to select a range" className="flex min-h-8 items-center gap-2 text-sm cursor-pointer select-none" onClick={event => {
                  event.preventDefault();
                  setIds(prev => selectLotByClick(lots, prev, lot.id, anchorId, event.shiftKey));
                  setAnchorId(lot.id);
                }}>
                <Checkbox checked={ids.includes(lot.id)} aria-label={lot.lot_name || `Lot ${lot.lot_number}`} />
                <span className="truncate">{lot.lot_name || `Lot ${lot.lot_number}`}</span>
              </label>)}
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" size="sm" disabled={amounts.length === 0} onClick={() => { onSplit(selected, amounts); setOpen(false); }}>Apply</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
