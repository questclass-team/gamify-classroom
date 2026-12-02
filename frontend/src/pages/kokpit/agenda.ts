import type { CourseActivity } from '../../api/course'
import { AGENDA_KINDS, type AgendaItem, type AgendaKind, type Note } from '../../api/kokpit'
import { plural } from '../../format'
import { dayDate, isoDay } from '../course/courseDates'

/**
 * Kokpit's dates (ported from the lab's agenda.ts and appData.ts): calendar days 'YYYY-MM-DD' and
 * months 'YYYY-MM' in the browser's time zone, the months the agenda is loaded by, and the
 * groupings the Najbliższe list and the calendar show. Agenda items are instants; an item lies
 * on the local day of its `at`.
 */

export const WEEKDAYS = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'niedz']
export const WEEKDAYS_FULL = [
  'poniedziałek',
  'wtorek',
  'środa',
  'czwartek',
  'piątek',
  'sobota',
  'niedziela',
]
const MONTHS = [
  'styczeń',
  'luty',
  'marzec',
  'kwiecień',
  'maj',
  'czerwiec',
  'lipiec',
  'sierpień',
  'wrzesień',
  'październik',
  'listopad',
  'grudzień',
]
const MONTHS_OF = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'września',
  'października',
  'listopada',
  'grudnia',
]
const WEEKDAYS_SHORT = ['niedz', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob']

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** The Monday of the date's week. */
export function weekStart(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7))
}

/** The first of the date's month at noon. */
export function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12)
}

/** 'YYYY-MM' of a local date. */
export function monthKey(date: Date): string {
  return isoDay(date).slice(0, 7)
}

/** Local midnight at the start of the month and of the next one: the range one fetch covers. */
export function monthRange(key: string): { from: Date; to: Date } {
  const [y, m] = key.split('-').map(Number)
  return { from: new Date(y!, m! - 1, 1), to: new Date(y!, m!, 1) }
}

/** The months touched by the days from `first` to `last`, in order. */
export function monthsCovering(first: Date, last: Date): string[] {
  const keys: string[] = []
  const end = monthKey(last)
  for (
    let month = monthStart(first);
    ;
    month = new Date(month.getFullYear(), month.getMonth() + 1, 1, 12)
  ) {
    const key = monthKey(month)
    keys.push(key)
    if (key >= end) return keys
  }
}

/** The days of the month grid: whole weeks, Monday first, from the week of the 1st. */
export function monthGrid(month: Date): Date[] {
  const first = monthStart(month)
  const offset = (first.getDay() + 6) % 7
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const start = addDays(first, -offset)
  return Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => addDays(start, i))
}

/** The seven days of the date's week, Monday first. */
export function weekOf(date: Date): Date[] {
  const start = weekStart(date)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** The day the calendar's arrow keys move to, or null for other keys. */
export function keyMove(key: string, current: Date): Date | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(current, -1)
    case 'ArrowRight':
      return addDays(current, 1)
    case 'ArrowUp':
      return addDays(current, -7)
    case 'ArrowDown':
      return addDays(current, 7)
    case 'Home':
      return weekStart(current)
    case 'End':
      return addDays(weekStart(current), 6)
    case 'PageUp':
    case 'PageDown': {
      const step = key === 'PageUp' ? -1 : 1
      const target = new Date(current.getFullYear(), current.getMonth() + step, 1, 12)
      // The same day of the month, or the last one when the month is shorter.
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
      target.setDate(Math.min(current.getDate(), last))
      return target
    }
    default:
      return null
  }
}

/** The local day an item lies on. */
export function itemDay(item: Pick<AgendaItem, 'at'>): string {
  return isoDay(new Date(item.at))
}

/** "10:15" of an instant. */
export function clock(instant: string): string {
  const date = new Date(instant)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** "10:15–11:45" of a meeting, "10:15" without an end on the same day. */
export function itemTime(item: Pick<AgendaItem, 'at' | 'endsAt'>): string {
  const sameDay = item.endsAt !== null && isoDay(new Date(item.endsAt)) === itemDay(item)
  return sameDay ? `${clock(item.at)}–${clock(item.endsAt!)}` : clock(item.at)
}

/** The loaded month lists as one list: each item once, soonest first. */
export function mergeAgenda(lists: readonly (readonly AgendaItem[])[]): AgendaItem[] {
  const byId = new Map<string, AgendaItem>()
  for (const list of lists) for (const item of list) byId.set(item.id, item)
  return [...byId.values()].sort(
    (a, b) => a.at.localeCompare(b.at) || a.title.localeCompare(b.title, 'pl'),
  )
}

/** Items that have not ended at `now` and start before the end of the `days`-th day from today. */
export function upcoming(items: readonly AgendaItem[], now: Date, days: number): AgendaItem[] {
  const time = now.getTime()
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime()
  return items.filter(
    (item) => Date.parse(item.endsAt ?? item.at) >= time && Date.parse(item.at) < end,
  )
}

/** What lies on a day in the calendar: its items and its dated notes. */
export function dayContents(day: string, items: readonly AgendaItem[], notes: readonly Note[]) {
  return {
    items: items.filter((item) => itemDay(item) === day),
    notes: notes.filter((note) => note.date === day),
  }
}

/** Consecutive runs of items by a key, in the items' order. */
export function groupBy<T>(items: readonly T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    const list = groups.get(k)
    if (list === undefined) groups.set(k, [item])
    else list.push(item)
  }
  return [...groups.entries()]
}

/** Whole days from `today` to `day` (negative in the past). */
export function daysBetween(today: string, day: string): number {
  return Math.round((dayDate(day).getTime() - dayDate(today).getTime()) / 86_400_000)
}

/** "Dziś", "Jutro", "Wczoraj", otherwise "Pt, 4 grudnia" (with the year when it is another). */
export function dayHeading(day: string, today: string): string {
  const diff = daysBetween(today, day)
  if (diff === 0) return 'Dziś'
  if (diff === 1) return 'Jutro'
  if (diff === -1) return 'Wczoraj'
  const date = dayDate(day)
  const year = day.slice(0, 4) !== today.slice(0, 4) ? ` ${date.getFullYear()}` : ''
  return `${capitalize(WEEKDAYS_SHORT[date.getDay()]!)}, ${date.getDate()} ${MONTHS_OF[date.getMonth()]}${year}`
}

/** The heading's inline form: "dziś", "jutro", "pt, 4 grudnia". */
export function dayInline(day: string, today: string): string {
  const heading = dayHeading(day, today)
  return heading.charAt(0).toLowerCase() + heading.slice(1)
}

/** "Środa, 2 grudnia". */
export function fullDayLabel(date: Date): string {
  return `${capitalize(WEEKDAYS_FULL[(date.getDay() + 6) % 7]!)}, ${date.getDate()} ${MONTHS_OF[date.getMonth()]}`
}

/** "Grudzień 2026". */
export function monthLabel(date: Date): string {
  return `${capitalize(MONTHS[date.getMonth()]!)} ${date.getFullYear()}`
}

/** "30 listopada – 6 grudnia 2026", "7–13 grudnia 2026". */
export function weekLabel(days: readonly Date[]): string {
  const first = days[0]!
  const last = days.at(-1)!
  const end = `${last.getDate()} ${MONTHS_OF[last.getMonth()]} ${last.getFullYear()}`
  if (first.getMonth() === last.getMonth()) return `${first.getDate()}–${end}`
  const year = first.getFullYear() !== last.getFullYear() ? ` ${first.getFullYear()}` : ''
  return `${first.getDate()} ${MONTHS_OF[first.getMonth()]}${year} – ${end}`
}

/** "2 spotkania, 1 notatka" / "brak wydarzeń". */
export function dayCountText(items: number, notes: number): string {
  const parts: string[] = []
  if (items > 0) parts.push(`${items} ${plural(items, 'wydarzenie', 'wydarzenia', 'wydarzeń')}`)
  if (notes > 0) parts.push(`${notes} ${plural(notes, 'notatka', 'notatki', 'notatek')}`)
  return parts.length > 0 ? parts.join(', ') : 'brak wydarzeń'
}

/** A day button's name: "4 grudnia, dziś, 1 wydarzenie". */
export function dayAria(date: Date, isToday: boolean, items: number, notes: number): string {
  return `${date.getDate()} ${MONTHS_OF[date.getMonth()]}${isToday ? ', dziś' : ''}, ${dayCountText(items, notes)}`
}

/**
 * The agenda item of a course activity for one caller, or null when it is not on the agenda:
 * no date, or hidden from a student. Meetings span their start and end; an assignment's deadline
 * and a quiz's closing time are instants (`endsAt` null). A student's own result status rides
 * along on deadlines (`activity.myResult`, filled per caller); the owner gets none. This is the
 * rule GET /me/agenda follows (the MSW handler uses it as is).
 */
export function toAgendaItem(
  activity: CourseActivity,
  group: { id: string; name: string },
  owner: boolean,
): AgendaItem | null {
  if (activity.hidden && !owner) return null
  const at = activity.kind === 'meeting' ? activity.startsAt : activity.dueAt
  if (at === null || !(AGENDA_KINDS as readonly string[]).includes(activity.kind)) return null
  const meeting = activity.kind === 'meeting'
  return {
    id: `${activity.kind}:${activity.id}`,
    kind: activity.kind as AgendaKind,
    groupId: group.id,
    groupName: group.name,
    activityId: activity.id,
    title: activity.title,
    at,
    endsAt: meeting ? activity.endsAt : null,
    place: meeting ? activity.place : null,
    url: meeting ? activity.url : null,
    hidden: owner && activity.hidden,
    myStatus: meeting || owner ? null : (activity.myResult?.status ?? null),
  }
}

/** Whether an item touches [from, to): it starts before `to` and has not ended before `from`. */
export function touches(
  item: Pick<AgendaItem, 'at' | 'endsAt'>,
  from: number,
  to: number,
): boolean {
  return Date.parse(item.at) < to && Date.parse(item.endsAt ?? item.at) >= from
}
