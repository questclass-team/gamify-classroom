import { describe, expect, it } from 'vitest'
import type { GroupPurchase } from '../../../api/types'
import { limitLabel, splitPurchases } from './purchases'

function purchase(
  id: number,
  purchasedAt: string,
  redeemedAt: string | null = null,
): GroupPurchase {
  return {
    id,
    bonusId: 1,
    bonusName: 'Dodatkowa próba',
    price: 50,
    studentId: 'u-student',
    purchasedAt,
    redeemedAt,
  }
}

describe('splitPurchases', () => {
  it('lists waiting purchases oldest first and redeemed ones by redemption, newest first', () => {
    const { waiting, redeemed } = splitPurchases([
      purchase(1, '2026-11-30T10:00:00Z'),
      purchase(2, '2026-11-28T10:00:00Z', '2026-11-29T09:00:00Z'),
      purchase(3, '2026-11-29T10:00:00Z'),
      purchase(4, '2026-11-27T10:00:00Z', '2026-11-30T09:00:00Z'),
    ])
    expect(waiting.map((item) => item.id)).toEqual([3, 1])
    expect(redeemed.map((item) => item.id)).toEqual([4, 2])
  })

  it('returns empty lists for no purchases', () => {
    expect(splitPurchases([])).toEqual({ waiting: [], redeemed: [] })
  })
})

describe('limitLabel', () => {
  it('names no limit, limit 0 and a number', () => {
    expect(limitLabel(null)).toBe('bez limitu')
    expect(limitLabel(0)).toBe('nie na sprzedaż')
    expect(limitLabel(2)).toBe('2×')
  })
})
