import { describe, expect, it } from 'vitest'
import type { Purchase } from '../../api/types'
import {
  balanceAfter,
  boughtCount,
  buyBlock,
  conflictText,
  limitText,
  missingText,
  purchaseStatusText,
  remainingPurchases,
} from './shop'

function purchase(id: number, bonusId: number, redeemedAt: string | null = null): Purchase {
  return {
    id,
    bonusId,
    bonusName: `Bonus ${bonusId}`,
    price: 10,
    purchasedAt: '2026-11-20T10:00:00Z',
    redeemedAt,
  }
}

const purchases = [purchase(1, 1), purchase(2, 1, '2026-11-21T10:00:00Z'), purchase(3, 2)]

describe('boughtCount', () => {
  it('counts redeemed and waiting purchases of the bonus only', () => {
    expect(boughtCount(1, purchases)).toBe(2)
    expect(boughtCount(2, purchases)).toBe(1)
    expect(boughtCount(9, purchases)).toBe(0)
  })
})

describe('remainingPurchases', () => {
  it('is null without a limit', () => {
    expect(remainingPurchases({ id: 1, limit: null }, purchases)).toBeNull()
  })

  it('subtracts own purchases from the limit and never goes below 0', () => {
    expect(remainingPurchases({ id: 1, limit: 3 }, purchases)).toBe(1)
    expect(remainingPurchases({ id: 1, limit: 2 }, purchases)).toBe(0)
    expect(remainingPurchases({ id: 1, limit: 1 }, purchases)).toBe(0)
    expect(remainingPurchases({ id: 5, limit: 0 }, purchases)).toBe(0)
  })
})

describe('buyBlock', () => {
  it('lets a purchase through with enough balance and limit left', () => {
    expect(buyBlock({ id: 1, limit: 3, price: 50 }, 50, purchases)).toBeNull()
    expect(buyBlock({ id: 7, limit: null, price: 0 }, 0, purchases)).toBeNull()
  })

  it('reports a bonus not for sale before anything else', () => {
    expect(buyBlock({ id: 7, limit: 0, price: 999 }, 0, purchases)).toEqual({
      kind: 'unavailable',
    })
  })

  it('reports a used-up limit before the balance', () => {
    expect(buyBlock({ id: 2, limit: 1, price: 999 }, 0, purchases)).toEqual({
      kind: 'limit',
      limit: 1,
    })
  })

  it('reports how much is missing', () => {
    expect(buyBlock({ id: 7, limit: null, price: 300 }, 120, purchases)).toEqual({
      kind: 'balance',
      missing: 180,
    })
  })
})

describe('balanceAfter', () => {
  it('subtracts the price', () => {
    expect(balanceAfter(120, 15)).toBe(105)
    expect(balanceAfter(120, 0)).toBe(120)
    expect(balanceAfter(15, 15)).toBe(0)
  })
})

describe('texts', () => {
  it('describes the limit', () => {
    expect(limitText({ limit: null }, null)).toBe('Bez limitu zakupów')
    expect(limitText({ limit: 0 }, 0)).toMatch(/^Niedostępny: prowadzący/)
    expect(limitText({ limit: 1 }, 0)).toBe('Niedostępny: wykorzystano limit (1 z 1)')
    expect(limitText({ limit: 3 }, 1)).toBe('Możesz kupić jeszcze 1 raz')
    expect(limitText({ limit: 3 }, 2)).toBe('Możesz kupić jeszcze 2 razy')
  })

  it('names the missing amount and the conflicts', () => {
    expect(missingText(180, 'Złote monety')).toBe('Brakuje Ci 180 Złotych monet.')
    expect(conflictText('limit_reached', 'Punkty')).toBe(
      'Wykorzystano już limit zakupów tego bonusu.',
    )
    expect(conflictText('insufficient_balance', 'Punkty')).toMatch(/^Masz za mało \(Punkty\)/)
  })

  it('tells the purchase status', () => {
    expect(purchaseStatusText({ redeemedAt: null })).toBe('Czeka na realizację')
    expect(purchaseStatusText({ redeemedAt: '2026-11-21T10:00:00Z' })).toMatch(/^Zrealizowany 21/)
  })
})
