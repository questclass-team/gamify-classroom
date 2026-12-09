import { describe, expect, it } from 'vitest'
import type { CourseActivity } from '../../api/course'
import type { AgendaItem } from '../../api/kokpit'
import { isoDay } from '../course/courseDates'
import {
  dayHeading,
  groupBy,
  itemDay,
  keyMove,
  mergeAgenda,
  monthGrid,
  monthRange,
  monthsCovering,
  toAgendaItem,
  touches,
  upcoming,
  weekLabel,
  weekOf,
} from './agenda'

/** A meeting starting at a local time; `hours` long. */
function meeting(id: string, start: Date, hours = 1.5): AgendaItem {
  return {
    id: `meeting:${id}`,
    kind: 'meeting',
    groupId: 'g-1',
    groupName: 'Inżynieria oprogramowania',
    activityId: id,
    title: id,
    at: start.toISOString(),
    endsAt: new Date(start.getTime() + hours * 3_600_000).toISOString(),
    place: null,
    url: null,
    hidden: false,
    myStatus: null,
  }
}

describe('months', () => {
  it('lists every month a range of days touches, across the year end', () => {
    expect(monthsCovering(new Date(2026, 10, 30), new Date(2027, 1, 1))).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ])
    expect(monthsCovering(new Date(2026, 11, 2), new Date(2026, 11, 31))).toEqual(['2026-12'])
  })

  it('fetches a month from its local midnight to the next one', () => {
    const { from, to } = monthRange('2026-12')
    expect(from).toEqual(new Date(2026, 11, 1))
    expect(to).toEqual(new Date(2027, 0, 1))
  })

  it('lays a month out in whole weeks from Monday', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const days = monthGrid(new Date(2026, 11, 15))
    expect(days).toHaveLength(35)
    expect(isoDay(days[0]!)).toBe('2026-11-30')
    expect(isoDay(days.at(-1)!)).toBe('2027-01-03')
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(monthGrid(new Date(2027, 1, 10))).toHaveLength(28)
  })

  it('moves a month with Page keys and keeps the day where the month allows', () => {
    expect(isoDay(keyMove('PageDown', new Date(2027, 0, 31, 12))!)).toBe('2027-02-28')
    expect(isoDay(keyMove('PageUp', new Date(2026, 11, 15, 12))!)).toBe('2026-11-15')
    expect(isoDay(keyMove('Home', new Date(2026, 11, 3, 12))!)).toBe('2026-11-30')
    expect(isoDay(keyMove('End', new Date(2026, 11, 3, 12))!)).toBe('2026-12-06')
    expect(keyMove('Enter', new Date())).toBeNull()
  })

  it('names a week across two months and two years', () => {
    expect(weekLabel(weekOf(new Date(2026, 11, 2, 12)))).toBe('30 listopada – 6 grudnia 2026')
    expect(weekLabel(weekOf(new Date(2026, 11, 9, 12)))).toBe('7–13 grudnia 2026')
    expect(weekLabel(weekOf(new Date(2026, 11, 30, 12)))).toBe('28 grudnia 2026 – 3 stycznia 2027')
  })
})

describe('agenda', () => {
  const now = new Date(2026, 11, 2, 10, 0)

  it('keeps each item once when loaded months overlap, soonest first', () => {
    const a = meeting('a', new Date(2026, 11, 4, 10, 15))
    const b = meeting('b', new Date(2026, 11, 3, 9, 0))
    expect(mergeAgenda([[a], [b, a]]).map((item) => item.id)).toEqual([b.id, a.id])
  })

  it('shows what has not ended and starts within the range, counting whole days', () => {
    const running = meeting('running', new Date(2026, 11, 2, 9, 30))
    const over = meeting('over', new Date(2026, 11, 2, 7, 0))
    const lastDay = meeting('last-day', new Date(2026, 11, 8, 23, 0))
    const beyond = meeting('beyond', new Date(2026, 11, 9, 0, 30))
    const ahead = upcoming([over, running, lastDay, beyond], now, 7).map((item) => item.activityId)
    expect(ahead).toEqual(['running', 'last-day'])
  })

  it('groups items by their local day and words the day', () => {
    const items = [
      meeting('a', new Date(2026, 11, 2, 23, 30)),
      meeting('b', new Date(2026, 11, 3, 0, 15)),
      meeting('c', new Date(2026, 11, 3, 12, 0)),
    ]
    const groups = groupBy(items, itemDay)
    expect(groups.map(([day, list]) => [day, list.length])).toEqual([
      ['2026-12-02', 1],
      ['2026-12-03', 2],
    ])
    expect(dayHeading('2026-12-02', '2026-12-02')).toBe('Dziś')
    expect(dayHeading('2026-12-03', '2026-12-02')).toBe('Jutro')
    expect(dayHeading('2026-12-04', '2026-12-02')).toBe('Pt, 4 grudnia')
    expect(dayHeading('2027-01-15', '2026-12-02')).toBe('Pt, 15 stycznia 2027')
  })
})

describe('agenda items of course activities', () => {
  const group = { id: 'g-1', name: 'Inżynieria oprogramowania' }
  /** An activity of any kind; fields unused by the agenda stay null. */
  function activity(
    fields: Partial<CourseActivity> & Pick<CourseActivity, 'kind'>,
  ): CourseActivity {
    return {
      id: 'a-1',
      sectionId: 's-1',
      title: 'Projekt',
      summary: '',
      hidden: false,
      body: null,
      url: null,
      startsAt: null,
      endsAt: null,
      place: null,
      file: null,
      dueAt: null,
      maxPoints: null,
      lateAllowed: null,
      quiz: null,
      myResult: null,
      submissionCounts: null,
      createdAt: '2026-10-01T08:00:00Z',
      updatedAt: '2026-10-01T08:00:00Z',
      ...fields,
    } as CourseActivity
  }
  const result = (status: 'none' | 'submitted' | 'graded') => ({
    status,
    points: null,
    gradedAt: null,
  })

  it("puts a deadline on the agenda as an instant with the student's own status", () => {
    const item = toAgendaItem(
      activity({
        kind: 'assignment',
        dueAt: '2026-12-11T22:59:00Z',
        place: 'Sala 2.41',
        myResult: result('submitted'),
      }),
      group,
      false,
    )
    expect(item).toMatchObject({
      id: 'assignment:a-1',
      kind: 'assignment',
      at: '2026-12-11T22:59:00Z',
      endsAt: null,
      place: null,
      myStatus: 'submitted',
    })
    const quiz = toAgendaItem(
      activity({ kind: 'quiz', dueAt: '2026-12-09T22:59:00Z', myResult: result('graded') }),
      group,
      false,
    )
    expect(quiz).toMatchObject({ id: 'quiz:a-1', at: '2026-12-09T22:59:00Z', myStatus: 'graded' })
  })

  it('keeps meetings spanning their hours and gives the owner no own status', () => {
    const meeting = toAgendaItem(
      activity({
        kind: 'meeting',
        startsAt: '2026-12-04T09:15:00Z',
        endsAt: '2026-12-04T10:45:00Z',
      }),
      group,
      false,
    )
    expect(meeting).toMatchObject({
      at: '2026-12-04T09:15:00Z',
      endsAt: '2026-12-04T10:45:00Z',
      myStatus: null,
    })
    const owned = toAgendaItem(
      activity({
        kind: 'assignment',
        dueAt: '2026-12-11T22:59:00Z',
        hidden: true,
        myResult: result('none'),
      }),
      group,
      true,
    )
    expect(owned).toMatchObject({ hidden: true, myStatus: null })
  })

  it('leaves out hidden work for students, undated activities and kinds without a date', () => {
    expect(
      toAgendaItem(
        activity({ kind: 'quiz', dueAt: '2026-12-09T22:59:00Z', hidden: true }),
        group,
        false,
      ),
    ).toBeNull()
    expect(toAgendaItem(activity({ kind: 'assignment' }), group, false)).toBeNull()
    expect(toAgendaItem(activity({ kind: 'page' }), group, true)).toBeNull()
  })

  it('takes a deadline into a range up to its instant, a meeting until it ends', () => {
    const from = Date.parse('2026-12-01T00:00:00Z')
    const to = Date.parse('2027-01-01T00:00:00Z')
    expect(touches({ at: '2026-12-31T23:59:00Z', endsAt: null }, from, to)).toBe(true)
    expect(touches({ at: '2027-01-01T00:00:00Z', endsAt: null }, from, to)).toBe(false)
    expect(touches({ at: '2026-11-30T23:00:00Z', endsAt: null }, from, to)).toBe(false)
    expect(touches({ at: '2026-11-30T23:00:00Z', endsAt: '2026-12-01T00:30:00Z' }, from, to)).toBe(
      true,
    )
  })
})
