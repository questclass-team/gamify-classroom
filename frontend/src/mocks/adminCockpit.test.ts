import { describe, expect, it } from 'vitest'
import type { CurrentUser } from '../api/types'
import {
  coreStatsOf,
  gameStatsOf,
  shiftedSources,
  warsawDay,
  type GameSources,
} from './adminCockpit'
import type { MockBadgeAward, MockGroup, MockPurchase, MockReward } from './data'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-18T12:00:00Z')

function reward(
  id: number,
  groupId: string,
  points: number,
  createdAt: string,
  revokedAt: string | null = null,
): MockReward {
  return {
    id,
    groupId,
    studentId: 'u-student',
    points,
    reason: '',
    awardedBy: 'u-teacher',
    createdAt,
    revokedAt,
    revokeReason: null,
  }
}

function purchase(id: number, groupId: string, purchasedAt: string): MockPurchase {
  return {
    id,
    groupId,
    studentId: 'u-student',
    bonusId: 1,
    bonusName: 'Joker',
    price: 15,
    purchasedAt,
    redeemedAt: null,
  }
}

function badge(id: number, createdAt: string, revokedAt: string | null = null): MockBadgeAward {
  return {
    id,
    groupId: 'g-1',
    badgeId: 1,
    studentId: 'u-student',
    awardedBy: 'u-teacher',
    createdAt,
    revokedAt,
  }
}

describe('coreStatsOf', () => {
  const users: CurrentUser[] = [
    { id: 'a', login: 'admin', displayName: 'A', role: 'admin' },
    { id: 't', login: 'teacher', displayName: 'T', role: 'teacher' },
    { id: 's1', login: 's1', displayName: 'S1', role: 'student' },
    { id: 's2', login: 's2', displayName: 'S2', role: 'student' },
  ]
  const group = (id: string, archivedAt: string | null): MockGroup => ({
    id,
    name: id,
    teacherId: 't',
    members: [],
    createdAt: '2026-10-01T08:00:00Z',
    archivedAt,
  })

  it('counts accounts by role, the ones never signed in, groups and active users', () => {
    const lastLoginAt = new Map([
      ['a', NOW],
      ['t', NOW - 10 * DAY],
      ['s1', NOW - 31 * DAY],
    ])
    const groups = [group('g-1', null), group('g-2', null), group('g-3', '2026-07-03T14:00:00Z')]
    expect(coreStatsOf(users, groups, lastLoginAt, 2, NOW)).toEqual({
      accounts: { total: 4, admins: 1, teachers: 1, students: 2, deleted: 2, neverLoggedIn: 1 },
      groups: { active: 2, archived: 1 },
      activeUsers: { last7Days: 1, last30Days: 2 },
    })
  })
})

describe('gameStatsOf', () => {
  const sources: GameSources = {
    rewards: [
      reward(1, 'g-1', 40, '2026-12-12T09:00:00Z'),
      // 23:30 in Warsaw on the 11th: the day before the window.
      reward(2, 'g-1', 30, '2026-12-11T22:30:00Z'),
      // 00:30 in Warsaw on the 18th: today.
      reward(3, 'g-2', 50, '2026-12-17T23:30:00Z'),
      reward(4, 'g-1', 20, '2026-12-14T10:00:00Z', '2026-12-15T08:00:00Z'),
      // A purchase's history entry is not a reward.
      reward(5, 'g-1', -15, '2026-12-16T10:00:00Z'),
      // Given long ago, taken back in the window: revoked there, nothing else.
      reward(6, 'g-3', 10, '2026-11-01T10:00:00Z', '2026-12-16T09:00:00Z'),
    ],
    purchases: [
      purchase(1, 'g-1', '2026-12-16T10:00:00Z'),
      purchase(2, 'g-2', '2026-12-01T10:00:00Z'),
    ],
    badgeAwards: [
      badge(1, '2026-12-13T10:00:00Z'),
      badge(2, '2026-12-13T10:00:00Z', '2026-12-13T10:01:00Z'),
    ],
  }

  it('lists every Warsaw day of the window, today last, zeros included', () => {
    const stats = gameStatsOf(sources, 7, NOW)
    expect(stats.from).toBe('2026-12-12')
    expect(stats.to).toBe('2026-12-18')
    expect(stats.days.map((day) => day.date)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ])
  })

  it('counts rewards, points without revoked ones, revocations on their own day, purchases and badges', () => {
    const stats = gameStatsOf(sources, 7, NOW)
    const byDate = Object.fromEntries(stats.days.map(({ date, ...rest }) => [date, rest]))
    expect(byDate['2026-12-12']).toEqual({
      rewards: 1,
      points: 40,
      revoked: 0,
      purchases: 0,
      badges: 0,
    })
    expect(byDate['2026-12-13']).toMatchObject({ badges: 1 })
    expect(byDate['2026-12-14']).toMatchObject({ rewards: 1, points: 0 })
    expect(byDate['2026-12-15']).toMatchObject({ revoked: 1 })
    expect(byDate['2026-12-16']).toEqual({
      rewards: 0,
      points: 0,
      revoked: 1,
      purchases: 1,
      badges: 0,
    })
    expect(byDate['2026-12-18']).toMatchObject({ rewards: 1, points: 50 })
    expect(stats.totals).toEqual({ rewards: 3, points: 90, revoked: 2, purchases: 1, badges: 1 })
  })

  it('ranks the groups active in the window by points', () => {
    expect(gameStatsOf(sources, 7, NOW).topGroups).toEqual([
      { groupId: 'g-2', rewards: 1, points: 50, purchases: 0 },
      { groupId: 'g-1', rewards: 2, points: 40, purchases: 1 },
    ])
  })

  it('keeps at most five groups', () => {
    const many: GameSources = {
      rewards: Array.from({ length: 7 }, (_, i) =>
        reward(i, `g-${i}`, 10 * (i + 1), '2026-12-17T10:00:00Z'),
      ),
      purchases: [],
      badgeAwards: [],
    }
    expect(gameStatsOf(many, 30, NOW).topGroups.map((group) => group.groupId)).toEqual([
      'g-6',
      'g-5',
      'g-4',
      'g-3',
      'g-2',
    ])
  })
})

describe('shiftedSources', () => {
  const anchor = Date.parse('2026-11-21T18:40:00Z')

  it('moves the seed by whole days so its last day is yesterday and leaves newer items alone', () => {
    const moved = shiftedSources(
      {
        rewards: [
          reward(1, 'g-1', 30, '2026-11-20T10:15:00Z', '2026-11-21T08:40:00Z'),
          reward(2, 'g-1', 5, '2026-12-18T10:00:00Z'),
        ],
        purchases: [purchase(1, 'g-1', '2026-11-21T18:40:00Z')],
        badgeAwards: [badge(1, '2026-11-12T13:00:00Z')],
      },
      anchor,
      NOW,
    )
    expect(warsawDay(Date.parse(moved.purchases[0].purchasedAt))).toBe('2026-12-17')
    expect(moved.rewards[0].createdAt).toBe(
      new Date(Date.parse('2026-11-20T10:15:00Z') + 26 * DAY).toISOString(),
    )
    expect(moved.rewards[0].revokedAt).toBe(
      new Date(Date.parse('2026-11-21T08:40:00Z') + 26 * DAY).toISOString(),
    )
    expect(moved.rewards[1].createdAt).toBe('2026-12-18T10:00:00Z')
    expect(moved.badgeAwards[0].createdAt).toBe(
      new Date(Date.parse('2026-11-12T13:00:00Z') + 26 * DAY).toISOString(),
    )
  })

  it('does not move anything while the seed is still recent', () => {
    const source = {
      rewards: [],
      purchases: [purchase(1, 'g-1', '2026-11-21T18:40:00Z')],
      badgeAwards: [],
    }
    expect(
      shiftedSources(source, anchor, Date.parse('2026-11-22T09:00:00Z')).purchases[0].purchasedAt,
    ).toBe('2026-11-21T18:40:00.000Z')
  })
})
