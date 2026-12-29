export function formatUsdCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";

  // Avoid displaying negative zero from floating-point residue in reports.
  const normalized = Math.abs(value) < 0.005 ? 0 : value;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(normalized);
}
