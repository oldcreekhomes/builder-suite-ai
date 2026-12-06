import { useState, type ReactNode } from 'react';
import { Divide } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { splitLotAmounts, type SplitLot } from '@/lib/lotSplit';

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
  const selected = lots.filter(l => ids.includes(l.id));
  const amounts = splitLotAmounts(total, selected.length);
  return (
    <Popover open={open} onOpenChange={value => {
      if (value && disabled) return;
      if (value) setIds(selectedLotIds.filter(id => lots.some(l => l.id === id)));
      setOpen(value);
    }}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-64 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto space-y-3" onClick={e => e.stopPropagation()}>
        <div className="max-h-80 overflow-y-auto divide-y">
          {lots.map(lot => <label key={lot.id} className="flex min-h-9 items-center gap-2 py-1 text-sm cursor-pointer">
            <Checkbox checked={ids.includes(lot.id)} aria-label={lot.lot_name || `Lot ${lot.lot_number}`} onCheckedChange={checked => {
              setIds(prev => checked ? [...prev, lot.id] : prev.filter(id => id !== lot.id));
            }} />
            <span className="truncate">{lot.lot_name || `Lot ${lot.lot_number}`}</span>
          </label>)}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" size="sm" disabled={amounts.length === 0} onClick={() => { onSplit(selected, amounts); setOpen(false); }}>Apply</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
