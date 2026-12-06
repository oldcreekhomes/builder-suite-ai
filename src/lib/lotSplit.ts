export interface SplitLot { id: string; lot_number: number; lot_name?: string | null }

// Shift-click selects an inclusive range in displayed order without dropping other selections.
export function selectLotByClick(lots: SplitLot[], selectedIds: string[], clickedId: string, anchorId: string | null, shiftKey: boolean): string[] {
  const index = lots.findIndex(l => l.id === clickedId);
  if (index < 0) return selectedIds;
  const anchor = lots.findIndex(l => l.id === anchorId);
  if (shiftKey && anchor >= 0) {
    const range = lots.slice(Math.min(anchor, index), Math.max(anchor, index) + 1);
    const selected = new Set([...selectedIds, ...range.map(l => l.id)]);
    return lots.filter(l => selected.has(l.id)).map(l => l.id);
  }
  return selectedIds.includes(clickedId) ? selectedIds.filter(id => id !== clickedId) : [...selectedIds, clickedId];
}

// Ranges are matched against actual project lot numbers, never array positions.
export function parseLotSelection(text: string, lots: SplitLot[]): { ids: string[]; error?: string } {
  if (!text.trim()) return { ids: [] };
  const numbers = new Set<number>();
  const available = new Set(lots.map(l => l.lot_number));
  for (const token of text.replace(/[–—]/g, '-').split(',')) {
    const match = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return { ids: [], error: 'Enter lot numbers or ranges, such as 13-19 or 2, 5, 13-19.' };
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (end < start || end - start > lots.length) return { ids: [], error: 'That range is not available on this job.' };
    for (let n = start; n <= end; n++) {
      if (!available.has(n)) return { ids: [], error: `Lot ${n} is not available on this job.` };
      numbers.add(n);
    }
  }
  return { ids: lots.filter(l => numbers.has(l.lot_number)).map(l => l.id) };
}

export function splitLotAmounts(total: number, count: number): number[] {
  if (!Number.isFinite(total) || total <= 0 || !Number.isInteger(count) || count < 1) return [];
  const cents = Math.round(total * 100);
  const per = Math.floor(cents / count);
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? cents - per * (count - 1) : per) / 100);
}

export function lotSelectionLabel(ids: string[], lots: SplitLot[]): string {
  const selectedIds = new Set(ids.filter(Boolean));
  const selected = lots.filter(l => selectedIds.has(l.id)).sort((a, b) => a.lot_number - b.lot_number);
  if (selectedIds.size === 0) return 'Select lot';
  if (selected.length === 1 && selectedIds.size === 1) return selected[0].lot_name || `Lot ${selected[0].lot_number}`;
  if (selected.length === lots.length && selected.length === selectedIds.size && lots.length > 0) return `All ${lots.length} lots`;
  if (selected.length === selectedIds.size && selected.length > 1 && selected.every((l, i) => i === 0 || l.lot_number === selected[i - 1].lot_number + 1)) {
    return `Lots ${selected[0].lot_number}–${selected[selected.length - 1].lot_number}`;
  }
  return `${selectedIds.size} of ${lots.length} lots`;
}
