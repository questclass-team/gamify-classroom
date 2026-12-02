import type { Course, CourseActivity, CourseBreak } from '../../api/course'
import { isoDay, meetingWhen } from './courseDates'

/**
 * Harmonogram: the term as weeks (Monday to Sunday). A week whose class days (Monday to Friday
 * inside the term) all fall in breaks is a break row without a number; a break covering only
 * part of a week is noted on that week. Dated activities (a meeting by its start, an assignment by
 * its deadline, a quiz by its closing) land in the week of their local day. Without term dates the
 * plan spans the weeks from the first to the last of them.
 */

export interface PlanEntry {
  activity: CourseActivity
  sectionId: string
}

export type PlanRow =
  | {
      type: 'week'
      /** 1-based number of a teaching week. */
      n: number
      /** Monday and Sunday, 'YYYY-MM-DD'. */
      start: string
      end: string
      entries: PlanEntry[]
      /** Breaks covering only part of this week. */
      breaks: CourseBreak[]
    }
  | {
      type: 'break'
      start: string
      end: string
      label: string
      entries: PlanEntry[]
    }

export interface CoursePlan {
  rows: PlanRow[]
  weeks: number
  /** Index in `rows` of the row holding today, or -1. */
  current: number
  /** Where today is against the plan. */
  phase: 'before' | 'during' | 'after'
  /** Meetings and deadlines before or after the term. */
  outside: PlanEntry[]
  /** False when the plan comes from the dated activities because the term has no dates. */
  fromTerm: boolean
}

const DAY = 86_400_000

/**
 * Where a dated activity lands: a meeting's start, an assignment's deadline, a quiz's closing;
 * null otherwise.
 */
export function planTime(activity: CourseActivity): string | null {
  switch (activity.kind) {
    case 'meeting':
      return activity.startsAt
    case 'assignment':
    case 'quiz':
      return activity.dueAt
    default:
      return null
  }
}

/** The dated activities of the course, soonest first. */
/** How a dated activity is said on the plan and in Najbliższe terminy. */
export function planWhen(activity: CourseActivity): string {
  if (activity.kind === 'meeting')
    return `${meetingWhen(activity.startsAt!, activity.endsAt)}${activity.place ? `, ${activity.place}` : ''}`
  const what = activity.kind === 'quiz' ? 'Zamknięcie testu' : 'Termin oddania'
  return `${what}: ${meetingWhen(activity.dueAt!, null)}`
}

function datedEntries(course: Pick<Course, 'sections'>): PlanEntry[] {
  return course.sections
    .flatMap((section) =>
      section.activities
        .filter((activity) => planTime(activity) !== null)
        .map((activity) => ({ activity, sectionId: section.id })),
    )
    .sort((a, b) => planTime(a.activity)!.localeCompare(planTime(b.activity)!))
}

function toTime(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!)
}

function fromTime(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

export function addDays(day: string, days: number): string {
  return fromTime(toTime(day) + days * DAY)
}

/** The Monday of the week holding `day`. */
export function mondayOf(day: string): string {
  const weekday = (new Date(toTime(day)).getUTCDay() + 6) % 7
  return addDays(day, -weekday)
}

function breakOn(breaks: CourseBreak[], day: string): CourseBreak | undefined {
  return breaks.find((item) => item.startsOn <= day && day <= item.endsOn)
}

/** The plan of a course on `today` ('YYYY-MM-DD'); null when there is nothing to plan. */
export function coursePlan(
  course: Pick<Course, 'startsOn' | 'endsOn' | 'breaks' | 'sections'>,
  today: string,
): CoursePlan | null {
  const dated = datedEntries(course)
  const dayOf = (entry: PlanEntry) => isoDay(new Date(planTime(entry.activity)!))

  const fromTerm = course.startsOn !== null && course.endsOn !== null
  let termStart: string
  let termEnd: string
  if (fromTerm) {
    termStart = course.startsOn!
    termEnd = course.endsOn!
  } else if (dated.length > 0) {
    termStart = dayOf(dated[0]!)
    termEnd = dayOf(dated.at(-1)!)
  } else return null
  const breaks = fromTerm ? course.breaks : []

  const rows: PlanRow[] = []
  let weeks = 0
  for (let monday = mondayOf(termStart); monday <= termEnd; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6)
    const classDays = [0, 1, 2, 3, 4]
      .map((offset) => addDays(monday, offset))
      .filter((day) => termStart <= day && day <= termEnd)
    const covering = classDays.map((day) => breakOn(breaks, day))
    const whole = classDays.length > 0 && covering.every((item) => item !== undefined)
    if (whole) {
      const label = [...new Set(covering.map((item) => item!.label || 'Przerwa'))].join(', ')
      const previous = rows.at(-1)
      if (previous?.type === 'break' && previous.label === label) previous.end = sunday
      else rows.push({ type: 'break', start: monday, end: sunday, label, entries: [] })
      continue
    }
    weeks += 1
    rows.push({
      type: 'week',
      n: weeks,
      start: monday,
      end: sunday,
      entries: [],
      breaks: breaks.filter((item) => item.startsOn <= sunday && monday <= item.endsOn),
    })
  }

  const outside: PlanEntry[] = []
  for (const entry of dated) {
    const day = dayOf(entry)
    const row = rows.find((candidate) => candidate.start <= day && day <= candidate.end)
    if (row !== undefined && termStart <= day && day <= termEnd) row.entries.push(entry)
    else outside.push(entry)
  }

  const current = rows.findIndex((row) => row.start <= today && today <= row.end)
  const phase =
    current >= 0 ? 'during' : rows.length > 0 && today < rows[0]!.start ? 'before' : 'after'
  return { rows, weeks, current, phase, outside, fromTerm }
}

/** Meetings that have not ended at `now` (an instant), soonest first. */
export function upcomingMeetings(
  course: Pick<Course, 'sections'>,
  now: Date,
  count: number,
): PlanEntry[] {
  const time = now.getTime()
  return course.sections
    .flatMap((section) =>
      section.activities
        .filter(
          (activity) =>
            activity.kind === 'meeting' &&
            activity.startsAt !== null &&
            Date.parse(activity.endsAt ?? activity.startsAt) >= time,
        )
        .map((activity) => ({ activity, sectionId: section.id })),
    )
    .sort((a, b) => a.activity.startsAt!.localeCompare(b.activity.startsAt!))
    .slice(0, count)
}

/**
 * Meetings that have not ended and deadlines that have not passed at `now`, soonest first: the
 * dates of Przegląd's "Najbliższe terminy".
 */
export function upcomingDates(
  course: Pick<Course, 'sections'>,
  now: Date,
  count: number,
): PlanEntry[] {
  const time = now.getTime()
  return datedEntries(course)
    .filter(({ activity }) => Date.parse(activity.endsAt ?? planTime(activity)!) >= time)
    .slice(0, count)
}
