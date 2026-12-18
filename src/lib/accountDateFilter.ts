import { format, isValid, parse } from "date-fns";

// Only commit complete dates; partial years must not update a live filter.
export function parseCompleteFilterDate(value: string): Date | undefined {
  const text = value.trim();
  if (!/^\d{1,2}([/-])\d{1,2}\1\d{4}$/.test(text)) return undefined;
  const date = parse(text.replace(/-/g, "/"), "M/d/yyyy", new Date());
  return isValid(date) ? date : undefined;
}

export function isWithinAccountDateRange(value: string, from?: Date, to?: Date): boolean {
  const day = value.split("T")[0];
  return (!from || day >= format(from, "yyyy-MM-dd")) &&
    (!to || day <= format(to, "yyyy-MM-dd"));
}

export function isBeforeAccountDateRange(value: string, from: Date): boolean {
  return value.split("T")[0] < format(from, "yyyy-MM-dd");
}