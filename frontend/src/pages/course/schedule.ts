import type { Course, CourseActivity, CourseBreak } from '../../api/course'
import { isoDay } from './courseDates'

/**
 * Harmonogram: the term as weeks (Monday to Sunday). A week whose class days (Monday to Friday
 * inside the term) all fall in breaks is a break row without a number; a break covering only
 * part of a week is noted on that week. Meetings land in the week of their local start day.
 * Without term dates the plan spans the weeks from the first to the last meeting. Later parts add
 * their dated activities (deadlines, quiz windows) as more entries of a week.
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
  /** Meetings before or after the term. */
  outside: PlanEntry[]
  /** False when the plan comes from the meetings because the term has no dates. */
  fromTerm: boolean
}

const DAY = 86_400_000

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
  const meetings = course.sections
    .flatMap((section) =>
      section.activities
        .filter((activity) => activity.kind === 'meeting' && activity.startsAt !== null)
        .map((activity) => ({ activity, sectionId: section.id })),
    )
    .sort((a, b) => a.activity.startsAt!.localeCompare(b.activity.startsAt!))
  const dayOf = (entry: PlanEntry) => isoDay(new Date(entry.activity.startsAt!))

  const fromTerm = course.startsOn !== null && course.endsOn !== null
  let termStart: string
  let termEnd: string
  if (fromTerm) {
    termStart = course.startsOn!
    termEnd = course.endsOn!
  } else if (meetings.length > 0) {
    termStart = dayOf(meetings[0]!)
    termEnd = dayOf(meetings.at(-1)!)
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
  for (const entry of meetings) {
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
