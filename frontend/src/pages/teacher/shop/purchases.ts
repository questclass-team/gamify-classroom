import type { GroupPurchase } from '../../../api/types'

/**
 * Purchases still to do in class, oldest first (whoever bought first is served first), and the
 * redeemed ones, most recently redeemed first.
 */
export function splitPurchases(purchases: readonly GroupPurchase[]): {
  waiting: GroupPurchase[]
  redeemed: GroupPurchase[]
} {
  const waiting = purchases
    .filter((purchase) => purchase.redeemedAt === null)
    .toSorted((a, b) => a.purchasedAt.localeCompare(b.purchasedAt) || a.id - b.id)
  const redeemed = purchases
    .filter((purchase) => purchase.redeemedAt !== null)
    .toSorted((a, b) => (b.redeemedAt ?? '').localeCompare(a.redeemedAt ?? '') || b.id - a.id)
  return { waiting, redeemed }
}

/** The limit column: "bez limitu", "nie na sprzedaż" for 0, else "2×". */
export function limitLabel(limit: number | null): string {
  if (limit === null) return 'bez limitu'
  if (limit === 0) return 'nie na sprzedaż'
  return `${limit.toLocaleString('pl-PL')}×`
}
