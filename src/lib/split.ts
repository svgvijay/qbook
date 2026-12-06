import type { Expense, Payment, Split, Transfer } from './types';

/**
 * Work out how much each member owes for an expense, in minor units.
 * Shares always add up exactly to `amount`; leftover paise/cents go to the
 * members with the largest rounding remainder (ties: list order).
 */
export function computeShares(amount: number, split: Split): Record<string, number> {
  const ids = Object.keys(split.values).filter((id) => split.values[id] > 0);
  const out: Record<string, number> = {};
  if (split.mode === 'exact') {
    for (const id of ids) out[id] = Math.round(split.values[id]);
    return out;
  }
  const weights = ids.map((id) => (split.mode === 'equal' ? 1 : split.values[id]));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || ids.length === 0) return out;

  let assigned = 0;
  const parts = ids.map((id, i) => {
    const exact = (amount * weights[i]) / total;
    const base = Math.floor(exact + 1e-9);
    out[id] = base;
    assigned += base;
    return { id, frac: exact - base, i };
  });
  let remainder = amount - assigned;
  parts.sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; remainder > 0; k = (k + 1) % parts.length) {
    out[parts[k].id] += 1;
    remainder--;
  }
  return out;
}

export type SplitError =
  | { kind: 'none-selected' }
  | { kind: 'exact-mismatch'; sum: number }
  | { kind: 'percent-mismatch'; sum: number };

export function validateSplit(amount: number, split: Split): SplitError | null {
  const ids = Object.keys(split.values).filter((id) => split.values[id] > 0);
  if (ids.length === 0) return { kind: 'none-selected' };
  if (split.mode === 'exact') {
    const sum = ids.reduce((a, id) => a + Math.round(split.values[id]), 0);
    if (sum !== amount) return { kind: 'exact-mismatch', sum };
  }
  if (split.mode === 'percent') {
    const sum = ids.reduce((a, id) => a + split.values[id], 0);
    if (Math.abs(sum - 100) > 0.001) return { kind: 'percent-mismatch', sum };
  }
  return null;
}

/** Net balance per member: positive = gets money back, negative = owes. */
export function computeBalances(
  memberIds: string[],
  expenses: Expense[],
  payments: Payment[],
): Record<string, number> {
  const net: Record<string, number> = {};
  for (const id of memberIds) net[id] = 0;
  for (const e of expenses) {
    net[e.paidBy] = (net[e.paidBy] ?? 0) + e.amount;
    const shares = computeShares(e.amount, e.split);
    for (const [id, share] of Object.entries(shares)) net[id] = (net[id] ?? 0) - share;
  }
  for (const p of payments) {
    net[p.from] = (net[p.from] ?? 0) + p.amount;
    net[p.to] = (net[p.to] ?? 0) - p.amount;
  }
  return net;
}

/** Turn balances into the smallest practical list of "A pays B" transfers. */
export function simplifyDebts(balances: Record<string, number>): Transfer[] {
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }))
    .sort((a, b) => b.v - a.v);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }))
    .sort((a, b) => b.v - a.v);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v);
    if (amount > 0) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].v -= amount;
    creditors[j].v -= amount;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return transfers;
}
