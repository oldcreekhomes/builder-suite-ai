export interface ReconcileCandidate {
  id: string;
  type?: string | null;
  subtype?: string | null;
  is_active?: boolean | null;
}

/** Only balance sheet accounts that carry a statement can be reconciled. */
export function canHaveReconcileSetting(type: string | null | undefined): boolean {
  return type === 'asset' || type === 'liability';
}

/** Bank and credit card accounts reconcile unless the job says otherwise. */
export function defaultReconcile(subtype: string | null | undefined): boolean {
  return subtype === 'bank' || subtype === 'credit_card';
}

/** The job's saved Reconcile? choice wins; otherwise the account kind decides. */
export function isReconcilable(
  account: ReconcileCandidate,
  settings: Map<string, boolean> | null | undefined,
): boolean {
  if (settings && settings.has(account.id)) return settings.get(account.id) === true;
  return defaultReconcile(account.subtype);
}

export function listReconcilableAccounts<T extends ReconcileCandidate>(
  accounts: T[] | null | undefined,
  settings: Map<string, boolean> | null | undefined,
  excludedIds?: Set<string> | null,
): T[] {
  return (accounts ?? []).filter((account) => {
    if (account.is_active === false) return false;
    if (excludedIds?.has(account.id)) return false;
    return isReconcilable(account, settings);
  });
}
