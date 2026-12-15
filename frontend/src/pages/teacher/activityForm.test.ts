import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import { POINTS_MAX, type RewardHistoryItem } from '../../api/types'
import { canRevoke, revokeConflictText, revokeReasonError, validateActivity } from './activityForm'

const board = { id: 1, name: 'Zadanie przy tablicy', points: 10 }

describe('validateActivity', () => {
  it('trims the name and reads the points', () => {
    expect(validateActivity({ name: '  Kartkówka ', points: ' 15 ' }, [board])).toEqual({
      valid: true,
      request: { name: 'Kartkówka', points: 15 },
    })
  })

  it('needs a name that is not taken in the group, case-insensitively', () => {
    expect(validateActivity({ name: ' ', points: '5' }, [])).toEqual({
      valid: false,
      errors: { name: 'Podaj nazwę aktywności.' },
    })
    expect(validateActivity({ name: 'zadanie PRZY tablicy', points: '5' }, [board])).toEqual({
      valid: false,
      errors: { name: 'Taka aktywność już jest.' },
    })
    expect(validateActivity({ name: 'x'.repeat(61), points: '5' }, []).valid).toBe(false)
  })

  it('needs a whole reward of 1 or more', () => {
    for (const points of ['', '0', '-5', '2.5', '1e3', 'dziesięć', String(POINTS_MAX + 1)]) {
      expect(validateActivity({ name: 'Kartkówka', points }, []).valid).toBe(false)
    }
    expect(validateActivity({ name: 'Kartkówka', points: String(POINTS_MAX) }, []).valid).toBe(true)
  })
})

describe('revokeReasonError', () => {
  it('needs a reason of at most 200 characters', () => {
    expect(revokeReasonError('  ')).toMatch(/Napisz, dlaczego/)
    expect(revokeReasonError('x'.repeat(201))).toMatch(/najwyżej 200/)
    expect(revokeReasonError(' Przyznane omyłkowo ')).toBeNull()
  })
})

describe('canRevoke', () => {
  const reward: RewardHistoryItem = {
    id: 7,
    points: 30,
    reason: 'Aktywność na zajęciach',
    studentId: 'u-student',
    awardedBy: 'u-teacher',
    createdAt: '2026-12-01T10:00:00Z',
    revokedAt: null,
    revokeReason: null,
  }

  it('allows a standing reward of points', () => {
    expect(canRevoke(reward)).toBe(true)
  })

  it('refuses a revoked reward, a purchase and a free purchase', () => {
    expect(canRevoke({ ...reward, revokedAt: '2026-12-02T08:00:00Z', revokeReason: 'x' })).toBe(
      false,
    )
    expect(canRevoke({ ...reward, points: -40, awardedBy: 'u-student' })).toBe(false)
    expect(canRevoke({ ...reward, points: 0, awardedBy: 'u-student' })).toBe(false)
  })
})

describe('revokeConflictText', () => {
  it('names the reason of a 409 by its code', () => {
    const conflict = (code: string) =>
      new ApiError(409, { detail: 'Conflict', code } as never, 'Conflict')
    expect(revokeConflictText(conflict('insufficient_balance'))).toMatch(/wydał już te punkty/)
    expect(revokeConflictText(conflict('already_revoked'))).toMatch(/już cofnięta/)
    expect(revokeConflictText(conflict('unknown'))).toBeNull()
    expect(revokeConflictText(new ApiError(404, null, 'Not found'))).toBeNull()
  })
})
