import { describe, expect, it } from 'vitest'
import type { CourseActivity, CourseSection } from '../../api/course'
import { coursePlan, mondayOf, upcomingDates, upcomingMeetings } from './schedule'

function meeting(id: string, startsAt: string, endsAt: string | null = null): CourseActivity {
  return {
    id,
    sectionId: 's',
    kind: 'meeting',
    title: id,
    summary: '',
    hidden: false,
    body: null,
    url: null,
    startsAt,
    endsAt,
    place: '',
    file: null,
    dueAt: null,
    maxPoints: null,
    lateAllowed: null,
    quiz: null,
    myResult: null,
    submissionCounts: null,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  }
}

function assignment(id: string, dueAt: string): CourseActivity {
  return {
    ...meeting(id, ''),
    kind: 'assignment',
    startsAt: null,
    place: null,
    dueAt,
    maxPoints: 10,
  }
}

function sections(...activities: CourseActivity[]): CourseSection[] {
  return [{ id: 's', title: 'S', summary: '', activities }]
}

// Meetings at noon UTC keep their calendar day in every European time zone.
const term = {
  startsOn: '2026-10-01',
  endsOn: '2027-01-31',
  breaks: [{ startsOn: '2026-12-23', endsOn: '2027-01-01', label: 'Przerwa świąteczna' }],
}

describe('mondayOf', () => {
  it('finds the Monday of the week, also across a month and a year', () => {
    expect(mondayOf('2026-10-01')).toBe('2026-09-28')
    expect(mondayOf('2026-09-28')).toBe('2026-09-28')
    expect(mondayOf('2027-01-03')).toBe('2026-12-28')
  })
})

describe('coursePlan', () => {
  it('numbers the teaching weeks and turns a week fully in a break into an unnumbered row', () => {
    const plan = coursePlan({ ...term, sections: sections() }, '2026-12-02')!
    const breakRows = plan.rows.filter((row) => row.type === 'break')
    expect(breakRows).toEqual([
      expect.objectContaining({
        start: '2026-12-28',
        end: '2027-01-03',
        label: 'Przerwa świąteczna',
      }),
    ])
    expect(plan.weeks).toBe(17)
    expect(plan.rows[0]).toMatchObject({ type: 'week', n: 1, start: '2026-09-28' })
    expect(plan.rows.at(-1)).toMatchObject({ type: 'week', n: 17, start: '2027-01-25' })
  })

  it('keeps a week only partly in a break numbered, with the break noted on it', () => {
    const plan = coursePlan({ ...term, sections: sections() }, '2026-12-02')!
    const week = plan.rows.find((row) => row.start === '2026-12-21')
    expect(week).toMatchObject({ type: 'week', n: 13 })
    expect(week?.type === 'week' && week.breaks.map((item) => item.label)).toEqual([
      'Przerwa świąteczna',
    ])
  })

  it('puts meetings into their weeks and lists the ones outside the term apart', () => {
    const plan = coursePlan(
      {
        ...term,
        sections: sections(
          meeting('review', '2026-12-04T12:00:00Z'),
          meeting('early', '2026-09-20T12:00:00Z'),
          meeting('first', '2026-10-02T12:00:00Z'),
        ),
      },
      '2026-12-02',
    )!
    expect(plan.rows[0]!.entries.map((entry) => entry.activity.id)).toEqual(['first'])
    expect(plan.rows[plan.current]!.entries.map((entry) => entry.activity.id)).toEqual(['review'])
    expect(plan.outside.map((entry) => entry.activity.id)).toEqual(['early'])
  })

  it('puts a deadline into the week of its day, beside the meetings', () => {
    const plan = coursePlan(
      {
        ...term,
        sections: sections(
          meeting('review', '2026-12-04T12:00:00Z'),
          assignment('report', '2026-12-02T12:00:00Z'),
        ),
      },
      '2026-12-02',
    )!
    expect(plan.rows[plan.current]!.entries.map((entry) => entry.activity.id)).toEqual([
      'report',
      'review',
    ])
  })

  it('puts a quiz into the week it closes and leaves a quiz without a closing out', () => {
    const quiz = (id: string, dueAt: string | null): CourseActivity => ({
      ...assignment(id, ''),
      kind: 'quiz',
      dueAt,
      lateAllowed: null,
    })
    const plan = coursePlan(
      {
        ...term,
        sections: sections(
          quiz('quiz', '2026-12-06T12:00:00Z'),
          meeting('review', '2026-12-04T12:00:00Z'),
          quiz('draft', null),
        ),
      },
      '2026-12-02',
    )!
    expect(plan.rows[plan.current]!.entries.map((entry) => entry.activity.id)).toEqual([
      'review',
      'quiz',
    ])
    expect(plan.rows.flatMap((row) => row.entries).map((entry) => entry.activity.id)).not.toContain(
      'draft',
    )
  })

  it('tells where today is against the term', () => {
    const course = { ...term, sections: sections() }
    expect(coursePlan(course, '2026-12-02')).toMatchObject({ phase: 'during', current: 9 })
    expect(coursePlan(course, '2026-09-01')).toMatchObject({ phase: 'before', current: -1 })
    expect(coursePlan(course, '2027-03-01')).toMatchObject({ phase: 'after', current: -1 })
  })

  it('spans the meetings when the term has no dates, and has nothing to plan without both', () => {
    const noTerm = { startsOn: null, endsOn: null, breaks: [] }
    const plan = coursePlan(
      {
        ...noTerm,
        sections: sections(
          meeting('b', '2026-11-20T12:00:00Z'),
          meeting('a', '2026-11-04T12:00:00Z'),
        ),
      },
      '2026-11-10',
    )!
    expect(plan.fromTerm).toBe(false)
    expect(plan.rows.map((row) => row.start)).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
    expect(coursePlan({ ...noTerm, sections: sections() }, '2026-11-10')).toBeNull()
  })
})

describe('upcomingMeetings', () => {
  it('lists meetings that have not ended yet, soonest first', () => {
    const course = {
      sections: sections(
        meeting('later', '2026-12-10T09:00:00Z'),
        meeting('over', '2026-11-01T09:00:00Z', '2026-11-01T10:00:00Z'),
        meeting('running', '2026-12-02T09:00:00Z', '2026-12-02T11:00:00Z'),
      ),
    }
    const now = new Date('2026-12-02T10:00:00Z')
    expect(upcomingMeetings(course, now, 5).map((entry) => entry.activity.id)).toEqual([
      'running',
      'later',
    ])
  })
})

describe('upcomingDates', () => {
  it('mixes meetings and deadlines that are still ahead, soonest first', () => {
    const course = {
      sections: sections(
        meeting('later', '2026-12-10T09:00:00Z'),
        assignment('passed', '2026-12-01T22:59:00Z'),
        assignment('due', '2026-12-05T22:59:00Z'),
        meeting('running', '2026-12-02T09:00:00Z', '2026-12-02T11:00:00Z'),
      ),
    }
    const now = new Date('2026-12-02T10:00:00Z')
    expect(upcomingDates(course, now, 5).map((entry) => entry.activity.id)).toEqual([
      'running',
      'due',
      'later',
    ])
  })
})
