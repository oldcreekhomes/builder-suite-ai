export type BidAllocationMode = 'full' | 'per-lot';

export const bidPerLotAmount = (bidTotal: number, lotCount: number) =>
  Math.floor(Math.round(bidTotal * 100) / lotCount) / 100;

/** The saved choice wins. Older lines without one use whichever option is closest to their saved amount. */
export function resolveBidAllocationMode(
  savedMode: string | null | undefined,
  savedAmount: number,
  bidTotal: number,
  lotCount: number,
): BidAllocationMode {
  if (savedMode === 'full' || savedMode === 'per-lot') return savedMode;
  if (lotCount <= 1 || !savedAmount || !bidTotal) return 'full';
  return Math.abs(savedAmount - bidTotal / lotCount) < Math.abs(savedAmount - bidTotal) ? 'per-lot' : 'full';
}

/** Amount for each saved budget line. Leftover pennies go to the last lot only when every lot has a line. */
export function bidLineAmounts(bidTotal: number, lotCount: number, lineCount: number): number[] {
  const perLot = bidPerLotAmount(bidTotal, lotCount);
  const amounts = Array<number>(lineCount).fill(perLot);
  if (lineCount === lotCount) {
    amounts[lineCount - 1] = (Math.round(bidTotal * 100) - Math.round(perLot * 100) * (lotCount - 1)) / 100;
  }
  return amounts;
}
