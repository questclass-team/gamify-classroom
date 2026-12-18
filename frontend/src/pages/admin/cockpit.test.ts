import { describe, expect, it } from 'vitest'
import type { AdminGroup, DayActivity } from '../../api/adminStats'
import { activeDays, axisScale, dayCenter, orderServices, topGroupRows } from './cockpit'

function day(date: string, values: Partial<Omit<DayActivity, 'date'>> = {}): DayActivity {
  return { date, rewards: 0, points: 0, revoked: 0, purchases: 0, badges: 0, ...values }
}

describe('axisScale', () => {
  it('keeps a quiet period low on the axis instead of stretching it to the top', () => {
    expect(axisScale(0)).toEqual({ top: 4, ticks: [0, 2, 4] })
    expect(axisScale(1)).toEqual({ top: 4, ticks: [0, 2, 4] })
  })

  it('leaves air above the highest day and rounds the top', () => {
    expect(axisScale(180)).toEqual({ top: 200, ticks: [0, 100, 200] })
    expect(axisScale(100)).toEqual({ top: 150, ticks: [0, 75, 150] })
  })

  it('skips a middle tick that would not be a whole number', () => {
    expect(axisScale(10)).toEqual({ top: 15, ticks: [0, 15] })
  })
})

describe('dayCenter', () => {
  it('centres each day in its own slot between the edges', () => {
    expect(dayCenter(0, 4, 0, 400)).toBe(50)
    expect(dayCenter(3, 4, 0, 400)).toBe(350)
    expect(dayCenter(0, 1, 40, 140)).toBe(90)
  })
})

describe('activeDays', () => {
  it('keeps the days on which any of the given measures happened', () => {
    const days = [
      day('2026-12-01', { badges: 2 }),
      day('2026-12-02', { points: 40, rewards: 1 }),
      day('2026-12-03'),
      day('2026-12-04', { revoked: 1 }),
    ]
    expect(activeDays(days, ['points', 'revoked']).map((d) => d.date)).toEqual([
      '2026-12-02',
      '2026-12-04',
    ])
  })
})

describe('topGroupRows', () => {
  const top = [
    { groupId: 'g-2', rewards: 3, points: 120, purchases: 1 },
    { groupId: '7f3c9a10-aaaa-bbbb-cccc-000000000000', rewards: 1, points: 30, purchases: 0 },
    { groupId: 'g-4', rewards: 1, points: 10, purchases: 0 },
  ]
  const groups: AdminGroup[] = [
    {
      id: 'g-4',
      name: 'Algorytmy',
      teacherName: 'Jan Kowalski',
      studentCount: 3,
      archivedAt: '2026-07-03T14:00:00Z',
    },
    {
      id: 'g-2',
      name: 'Programowanie',
      teacherName: 'Jan Kowalski',
      studentCount: 1,
      archivedAt: null,
    },
  ]

  it('names the groups in the game order and labels the ones Core left out by their id', () => {
    const rows = topGroupRows(top, groups)
    expect(rows.map((row) => [row.name, row.named, row.archived])).toEqual([
      ['Programowanie', true, false],
      ['Grupa 7f3c9a10', false, false],
      ['Algorytmy', true, true],
    ])
    expect(rows[0]).toMatchObject({
      points: 120,
      rewards: 3,
      purchases: 1,
      teacherName: 'Jan Kowalski',
    })
  })

  it('keeps the numbers with id labels when the lookup failed', () => {
    const rows = topGroupRows(top, null)
    expect(rows.every((row) => !row.named && row.teacherName === null)).toBe(true)
    expect(rows.map((row) => row.points)).toEqual([120, 30, 10])
  })
})

describe('orderServices', () => {
  it('shows core, game, the database and LDAP in that order, unknown services last', () => {
    const names = orderServices([
      { name: 'ldap' },
      { name: 'mail' },
      { name: 'database' },
      { name: 'core' },
      { name: 'game' },
    ]).map((service) => service.name)
    expect(names).toEqual(['core', 'game', 'database', 'ldap', 'mail'])
  })
})
