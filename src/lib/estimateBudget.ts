/** Amount saved on a budget line when Estimate is applied. $0 is a real amount and replaces the old one. */
export const estimateBudgetAmounts = (total: number) => ({
  quantity: 1,
  unit_price: Math.round(total * 100) / 100,
});
