import { ApiError, apiRequest } from './client'
import {
  PURCHASE_CONFLICT_CODES,
  type Bonus,
  type BonusRequest,
  type GroupPurchase,
  type Purchase,
  type PurchaseConflictCode,
} from './types'

// The bonus offer is SCRUM-56, the purchase endpoints SCRUM-57 (both in the game service).

function groupUrl(groupId: string): string {
  return `/api/game/groups/${encodeURIComponent(groupId)}`
}

export function fetchBonuses(groupId: string, signal?: AbortSignal): Promise<Bonus[]> {
  return apiRequest<Bonus[]>(`${groupUrl(groupId)}/bonuses`, { signal })
}

/** The signed-in student's purchases in the group, newest first. */
export function fetchMyPurchases(groupId: string, signal?: AbortSignal): Promise<Purchase[]> {
  return apiRequest<Purchase[]>(`${groupUrl(groupId)}/purchases/me`, { signal })
}

export type BuyResult = { ok: true; purchase: Purchase } | { ok: false; code: PurchaseConflictCode }

/**
 * Buys a bonus for the signed-in student. A 409 with a known `code` resolves as `{ ok: false }`;
 * every other failure (404 for an unknown or archived bonus, 403, 503, network) rejects.
 */
export async function buyBonus(groupId: string, bonusId: number): Promise<BuyResult> {
  try {
    const purchase = await apiRequest<Purchase>(
      `${groupUrl(groupId)}/bonuses/${encodeURIComponent(String(bonusId))}/purchases`,
      { method: 'POST' },
    )
    return { ok: true, purchase }
  } catch (error) {
    const code = conflictCode(error)
    if (code !== null) return { ok: false, code }
    throw error
  }
}

function conflictCode(error: unknown): PurchaseConflictCode | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const code = (error.problem as Record<string, unknown> | null)?.code
  return PURCHASE_CONFLICT_CODES.find((known) => known === code) ?? null
}

// ---- the teacher's side of the shop (SCRUM-58) ----

/** FR-24: adds a bonus to the group's offer. */
export function createBonus(groupId: string, request: BonusRequest): Promise<Bonus> {
  return apiRequest<Bonus>(`${groupUrl(groupId)}/bonuses`, { method: 'POST', json: request })
}

export function updateBonus(
  groupId: string,
  bonusId: number,
  request: Partial<BonusRequest>,
): Promise<Bonus> {
  return apiRequest<Bonus>(`${groupUrl(groupId)}/bonuses/${encodeURIComponent(String(bonusId))}`, {
    method: 'PATCH',
    json: request,
  })
}

/** Archives the bonus: it leaves the offer, the purchases made so far stay. */
export function archiveBonus(groupId: string, bonusId: number): Promise<void> {
  return apiRequest<void>(`${groupUrl(groupId)}/bonuses/${encodeURIComponent(String(bonusId))}`, {
    method: 'DELETE',
  })
}

/** Every purchase in the group with its buyer, newest first (teacher only). */
export function fetchGroupPurchases(
  groupId: string,
  signal?: AbortSignal,
): Promise<GroupPurchase[]> {
  return apiRequest<GroupPurchase[]>(`${groupUrl(groupId)}/purchases`, { signal })
}

/** FR-26: the teacher marks the bonus as done in class. */
export function redeemPurchase(groupId: string, purchaseId: number): Promise<GroupPurchase> {
  return apiRequest<GroupPurchase>(
    `${groupUrl(groupId)}/purchases/${encodeURIComponent(String(purchaseId))}/redeem`,
    { method: 'POST' },
  )
}
