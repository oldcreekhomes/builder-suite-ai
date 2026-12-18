/** Display the newest description, keeping attribution/history in the saved source memo. */
export function getTransactionDescription(raw: string | null | undefined): string {
  if (!raw) return "";
  // Only the explicit dated history format is metadata. Plain descriptions may
  // contain colons, blank lines, or account names and must remain intact.
  const match = raw.trim().match(/^.+?\s*\|\s*\d{2}\/\d{2}\/\d{4}:\s*([\s\S]*)$/);
  return match ? match[1].split(/\n\n+/)[0].trim() : raw;
}