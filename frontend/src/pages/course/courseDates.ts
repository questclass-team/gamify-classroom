/**
 * Dates on the course pages, said the way people say them (ported from the lab): "pt 4 gru",
 * "pt 4 gru, 10:15–11:45", "piątek, 4 grudnia 2026, 10:15". Instants are shown in the browser's
 * time zone; calendar days ('YYYY-MM-DD') as they are.
 */
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']
const MONTHS_LONG = [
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
const WEEKDAYS = ['niedz', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob']
const WEEKDAYS_LONG = [
  'niedziela',
  'poniedziałek',
  'wtorek',
  'środa',
  'czwartek',
  'piątek',
  'sobota',
]

/** 'YYYY-MM-DD' of a local date. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A calendar day 'YYYY-MM-DD' as a local date at noon (safe from DST edges). */
export function dayDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d!, 12)
}

function timeOf(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** "pt 4 gru"; another year adds it and drops the weekday ("8 sty 2028"). */
export function shortDate(date: Date, withWeekday = true, now = new Date()): string {
  const year = date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : ''
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`
  return withWeekday && !year ? `${WEEKDAYS[date.getDay()]} ${day}` : day
}

/** "4 gru" of a calendar day. */
export function dayLabel(day: string, now = new Date()): string {
  return shortDate(dayDate(day), false, now)
}

/** "21–27 gru", "28 gru – 3 sty" of two calendar days. */
export function rangeLabel(start: string, end: string, now = new Date()): string {
  if (start === end) return dayLabel(start, now)
  const [from, to] = [dayDate(start), dayDate(end)]
  if (from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear())
    return `${from.getDate()}–${dayLabel(end, now)}`
  return `${dayLabel(start, now)} – ${dayLabel(end, now)}`
}

/** "dziś", "jutro", "wczoraj" or the short date. */
function dayWord(date: Date, now: Date): string {
  const diff = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  )
  if (diff === 0) return 'dziś'
  if (diff === 1) return 'jutro'
  if (diff === -1) return 'wczoraj'
  return shortDate(date, true, now)
}

/** "jutro, 10:15–11:45", "pt 4 gru, 10:15": a meeting in a row or a card. */
export function meetingWhen(startsAt: string, endsAt: string | null, now = new Date()): string {
  const start = new Date(startsAt)
  const end = endsAt === null ? null : new Date(endsAt)
  const sameDay = end !== null && isoDay(end) === isoDay(start)
  return `${dayWord(start, now)}, ${timeOf(start)}${sameDay ? `–${timeOf(end)}` : ''}`
}

/** "piątek, 4 grudnia 2026, 10:15": the full form for titles and the activity page. */
export function longDateTime(iso: string): string {
  const date = new Date(iso)
  return `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}, ${timeOf(date)}`
}

/** "10:15" of an instant, for the end of a meeting on the same day. */
export function timeLabel(iso: string): string {
  return timeOf(new Date(iso))
}

/** The day and the month for a small date tile: ["4", "gru"]. */
export function dateTile(iso: string): [string, string] {
  const date = new Date(iso)
  return [String(date.getDate()), MONTHS[date.getMonth()]!]
}
