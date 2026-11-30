import type { Bonus, Purchase, PurchaseConflictCode } from '../../api/types'
import { dateFormat, plural } from '../../format'
import { amountInWords } from './progress'

/** How many times the student has bought the bonus (redeemed or not). */
export function boughtCount(bonusId: number, purchases: readonly Purchase[]): number {
  return purchases.filter((purchase) => purchase.bonusId === bonusId).length
}

/** Purchases the student has left: null without a limit, never below 0. */
export function remainingPurchases(
  bonus: Pick<Bonus, 'id' | 'limit'>,
  purchases: readonly Purchase[],
): number | null {
  if (bonus.limit === null) return null
  return Math.max(0, bonus.limit - boughtCount(bonus.id, purchases))
}

/** Why the student cannot buy a bonus now. */
export type BuyBlock =
  { kind: 'unavailable' } | { kind: 'limit'; limit: number } | { kind: 'balance'; missing: number }

/**
 * What stops the purchase, or null when it can go ahead: limit 0 (not for sale), the used-up
 * limit, then the balance (a free bonus never waits for the balance).
 */
export function buyBlock(
  bonus: Pick<Bonus, 'id' | 'limit' | 'price'>,
  balance: number,
  purchases: readonly Purchase[],
): BuyBlock | null {
  if (bonus.limit === 0) return { kind: 'unavailable' }
  if (bonus.limit !== null && remainingPurchases(bonus, purchases) === 0) {
    return { kind: 'limit', limit: bonus.limit }
  }
  if (bonus.price > balance) return { kind: 'balance', missing: bonus.price - balance }
  return null
}

/** The balance once the bonus is paid for. */
export function balanceAfter(balance: number, price: number): number {
  return balance - price
}

function timesText(count: number): string {
  return `${count} ${plural(count, 'raz', 'razy', 'razy')}`
}

/** The limit line of an offer card. */
export function limitText(bonus: Pick<Bonus, 'limit'>, remaining: number | null): string {
  if (bonus.limit === null || remaining === null) return 'Bez limitu zakupów'
  if (bonus.limit === 0) return 'Niedostępny: prowadzący nie udostępnia go do kupienia'
  if (remaining === 0) return `Niedostępny: wykorzystano limit (${bonus.limit} z ${bonus.limit})`
  return `Możesz kupić jeszcze ${timesText(remaining)}`
}

/** The missing amount in words, e.g. "Brakuje Ci 175 Złotych monet." */
export function missingText(missing: number, currencyName: string): string {
  return `Brakuje Ci ${amountInWords(missing, currencyName)}.`
}

/** A 409 from the purchase in Polish: the state changed since the offer was read. */
export function conflictText(code: PurchaseConflictCode, currencyName: string): string {
  return code === 'insufficient_balance'
    ? `Masz za mało (${currencyName}), żeby kupić ten bonus. Saldo mogło się zmienić od wczytania sklepu.`
    : 'Wykorzystano już limit zakupów tego bonusu.'
}

/** "Czeka na realizację" or "Zrealizowany 6 lis 2026". */
export function purchaseStatusText(purchase: Pick<Purchase, 'redeemedAt'>): string {
  return purchase.redeemedAt === null
    ? 'Czeka na realizację'
    : `Zrealizowany ${dateFormat.format(new Date(purchase.redeemedAt))}`
}
