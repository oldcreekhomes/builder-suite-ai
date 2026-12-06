import { useState } from 'react';
import { Divide } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { parseLotSelection, splitLotAmounts, type SplitLot } from '@/lib/lotSplit';

interface Props {
  lots: SplitLot[];
  total: number;
  selectedLotIds?: string[];
  disabled?: boolean;
  onSplit: (lots: SplitLot[], amounts: number[]) => void;
}
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function LotSplitButton({ lots, total, selectedLotIds = [], disabled, onSplit }: Props) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [range, setRange] = useState('');
  const [error, setError] = useState<string>();
  const selected = lots.filter(l => ids.includes(l.id));
  const amounts = splitLotAmounts(total, selected.length);
  return (
    <Popover open={open} onOpenChange={value => {
      if (value) { setIds(selectedLotIds.filter(id => lots.some(l => l.id === id))); setRange(''); setError(undefined); }
      setOpen(value);
    }}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="h-8 w-8 p-0" aria-label="Split across selected lots" title="Split across selected lots" disabled={disabled || lots.length < 2 || total <= 0} onPointerDownCapture={e => e.stopPropagation()}>
          <Divide className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent data-radix-popover-content="" align="end" collisionPadding={16} className="w-80 max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto space-y-3" onClick={e => e.stopPropagation()}>
        <h3 className="font-semibold">Split across lots</h3>
        <div className="space-y-1">
          <Label htmlFor="lot-split-range">Lot numbers / range</Label>
          <Input id="lot-split-range" placeholder="13-19 or 2, 5, 13-19" value={range} onChange={e => {
            setRange(e.target.value);
            const result = parseLotSelection(e.target.value, lots);
            setError(result.error); setIds(result.ids);
          }} />
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>
        <div className="flex justify-between">
          <Button type="button" variant="outline" size="sm" onClick={() => { setIds(lots.map(l => l.id)); setRange(''); setError(undefined); }}>Select All</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => { setIds([]); setRange(''); setError(undefined); }}>Clear All</Button>
        </div>
        <div className="max-h-52 overflow-y-auto divide-y">
          {lots.map(lot => <label key={lot.id} className="flex min-h-9 items-center gap-2 py-1 text-sm cursor-pointer">
            <Checkbox checked={ids.includes(lot.id)} aria-label={`Lot ${lot.lot_number}`} onCheckedChange={checked => {
              setIds(prev => checked ? [...prev, lot.id] : prev.filter(id => id !== lot.id)); setRange(''); setError(undefined);
            }} />
            <span className="truncate">{lot.lot_name || `Lot ${lot.lot_number}`}</span>
          </label>)}
        </div>
        <div className="border-t pt-3 space-y-1 text-sm" aria-live="polite">
          <div className="flex justify-between font-medium"><span>{selected.length} of {lots.length} lots</span><span>{money(total)}</span></div>
          {amounts.length > 0 && <div className="text-muted-foreground">{money(amounts[0])} per lot{amounts[amounts.length - 1] !== amounts[0] && ` · last lot ${money(amounts[amounts.length - 1])}`}</div>}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" size="sm" disabled={!!error || amounts.length === 0} onClick={() => { onSplit(selected, amounts); setOpen(false); }}>Split Across {selected.length} {selected.length === 1 ? 'Lot' : 'Lots'}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
