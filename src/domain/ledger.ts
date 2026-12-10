// Points ledger. Pure. Balance never goes negative.

import type { LedgerLine } from './types';

/** Sum of points over lines. */
export function balanceOf(lines: readonly LedgerLine[]): number {
  throw new Error('not implemented');
}

/**
 * Try a spend. Returns the new balance, or null when balance < price (the spend fails and
 * changes nothing: no ledger line, no item).
 */
export function trySpend(balance: number, price: number): number | null {
  throw new Error('not implemented');
}
