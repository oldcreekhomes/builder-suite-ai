import { supabase } from "@/integrations/supabase/client";
import { batchedIn } from "@/lib/supabasePaginate";

export interface SavedAccount {
  id: string;
  code: string;
  name: string;
}

/**
 * Accounts already saved on a transaction, looked up by id. Unlike useAccounts()
 * this includes job-only and inactive accounts, so a saved account always shows.
 */
export async function fetchAccountsByIds(
  ids: (string | null | undefined)[],
): Promise<Map<string, SavedAccount>> {
  const unique = [...new Set(ids.filter(Boolean))] as string[];
  if (unique.length === 0) return new Map();
  const rows = await batchedIn<SavedAccount>(
    (chunk) => supabase.from("accounts").select("id, code, name").in("id", chunk) as any,
    unique,
  );
  return new Map(rows.map((a) => [a.id, a]));
}
