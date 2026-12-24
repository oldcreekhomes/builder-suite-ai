/** Strips "Sheet"/"Sht"/"Dwg" prefixes and "of N" / "/N" page counts: "Sheet 2 of 19" -> "2". Must match add_drawing_version in SQL. */
export function cleanSheetNumber(raw: string | null | undefined): string {
  return (raw || "")
    .trim()
    .replace(/^(sheet|sht|dwg)\.?\s*(no\.?|#)?\s*/i, "")
    .replace(/\s*(of|\/)\s*\d+\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalizes a sheet number so "A-101", "a101" and "A 101" are the same sheet. Must match add_drawing_version in SQL. */
export function sheetKey(sheetNumber: string | null | undefined): string {
  return cleanSheetNumber(sheetNumber).replace(/[\s.\-_]/g, "").toUpperCase();
}

export const DRAWING_DISCIPLINES = [
  "Civil", "Architectural", "Structural", "Mechanical", "Plumbing", "Electrical",
  "Landscape", "Fire Protection",
] as const;

const DISCIPLINES: [RegExp, string][] = [
  [/^C/, "Civil"], [/^L/, "Landscape"], [/^S/, "Structural"],
  [/^A/, "Architectural"], [/^M/, "Mechanical"], [/^P/, "Plumbing"],
  [/^E/, "Electrical"], [/^F/, "Fire Protection"],
];

export function disciplineFor(sheetNumber: string | null | undefined): string {
  const k = sheetKey(sheetNumber);
  for (const [re, name] of DISCIPLINES) if (re.test(k)) return name;
  return "Civil";
}

/** A manual upload choice wins, then the existing sheet's discipline (new versions keep it), then the sheet prefix. */
export function resolveDrawingDiscipline(sheetNumber: string | null | undefined, override?: string | null, existing?: string | null): string {
  const known = (d?: string | null) => d && (DRAWING_DISCIPLINES as readonly string[]).includes(d) ? d : null;
  return known(override) || known(existing) || disciplineFor(sheetNumber);
}

/** Construction-sequence tabs, with no synthetic All group; unknown saved labels go last. */
export function orderDrawingDisciplines(disciplines: Iterable<string>): string[] {
  const rank = new Map<string, number>(DRAWING_DISCIPLINES.map((name, index) => [name, index]));
  return [...new Set(disciplines)].sort((a, b) =>
    (rank.get(a) ?? DRAWING_DISCIPLINES.length) - (rank.get(b) ?? DRAWING_DISCIPLINES.length)
    || a.localeCompare(b));
}

/** A sheet is one discipline + sheet number: Civil "1" and Mechanical "1" are different drawings. Must match add_drawing_version in SQL. */
export function sheetIdentity(discipline: string, sheetNumber: string | null | undefined): string {
  return `${discipline}|${sheetKey(sheetNumber)}`;
}

/** Next version an upload to this sheet identity would get, given current versions and identities earlier in the batch. */
export function nextVersionFor(identity: string, currentByIdentity: Map<string, number>, alreadyInBatch: string[] = []): number {
  return (currentByIdentity.get(identity) ?? 0) + 1 + alreadyInBatch.filter((s) => s === identity).length;
}
