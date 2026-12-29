/**
 * Utility for grouping accounts into a parent/child hierarchy.
 * Accounts with no parent, or whose parent is not in the list, are root accounts.
 * Children are grouped under their parent's id.
 */

export interface HierarchicalAccount {
  id: string;
  code: string;
  name: string;
  type: string;
  parent_id?: string | null;
  [key: string]: any;
}

export interface AccountHierarchy<T extends HierarchicalAccount> {
  roots: T[];
  childrenMap: Record<string, T[]>;
}

/**
 * Groups a flat list of accounts into root accounts and a map of parentId -> children.
 * Both roots and children are kept in their original order (typically sorted by code).
 */
export function groupAccountsByParent<T extends HierarchicalAccount>(accounts: T[]): AccountHierarchy<T> {
  const childrenMap: Record<string, T[]> = {};
  const roots: T[] = [];
  const ids = new Set(accounts.map((a) => a.id));

  for (const account of accounts) {
    // A child whose parent is not listed (e.g. turned off for the job) must still show.
    if (account.parent_id && ids.has(account.parent_id)) {
      if (!childrenMap[account.parent_id]) {
        childrenMap[account.parent_id] = [];
      }
      childrenMap[account.parent_id].push(account);
    } else {
      roots.push(account);
    }
  }

  return { roots, childrenMap };
}

/**
 * Flattens a hierarchical account list into a display-ready array,
 * with each entry annotated with its depth level (0 = root, 1 = child).
 */
export function flattenAccountHierarchy<T extends HierarchicalAccount>(
  accounts: T[]
): Array<T & { _depth: number }> {
  const { roots, childrenMap } = groupAccountsByParent(accounts);
  const result: Array<T & { _depth: number }> = [];

  for (const root of roots) {
    result.push({ ...root, _depth: 0 });
    const children = childrenMap[root.id];
    if (children) {
      for (const child of children) {
        result.push({ ...child, _depth: 1 });
      }
    }
  }

  return result;
}

/**
 * Keeps only root accounts, each carrying the cent-exact total of itself and
 * every account under it, so collapsed rows still add up to the section total.
 */
export function collapseAccountHierarchy<T extends HierarchicalAccount & { balance: number }>(
  accounts: T[]
): T[] {
  const { roots, childrenMap } = groupAccountsByParent(accounts);
  const totalCents = (account: T): number =>
    (childrenMap[account.id] ?? []).reduce(
      (sum, child) => sum + totalCents(child),
      Math.round(account.balance * 100)
    );

  return roots.map((root) => ({ ...root, balance: totalCents(root) / 100 }));
}
