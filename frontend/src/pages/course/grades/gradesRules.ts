import type {
  GradeEntry,
  GradeItem,
  GradeSection,
  Gradebook,
  StudentGrades,
} from '../../../api/grades'
import { roundPoints } from '../quiz/quizRules'

/**
 * The gradebook's arithmetic and its CSV (SCRUM-49, from the lab's grades.ts and Oceny.tsx), as
 * pure functions: the pages total and average with these, the MSW handler builds the export with
 * the same code the contract in api/grades.ts describes. Only activities members can see count.
 */

/** A cell as the teacher reads it: graded, waiting for a grade, missing, or still open. */
export type CellState = 'graded' | 'pending' | 'missing' | 'open'

export function cellState(entry: GradeEntry | undefined): CellState {
  if (entry === undefined) return 'open'
  if (entry.status === 'graded') return 'graded'
  if (entry.status === 'submitted' || entry.status === 'late') return 'pending'
  return entry.missing ? 'missing' : 'open'
}

export function entriesById(entries: readonly GradeEntry[]): Map<string, GradeEntry> {
  return new Map(entries.map((entry) => [entry.activityId, entry]))
}

/** The items that count in totals: the ones members can see, in course order. */
export function countedItems(sections: readonly GradeSection[]): GradeItem[] {
  return sections.flatMap((section) => section.items.filter((item) => !item.hidden))
}

/** One decimal of a percentage; null without anything to earn. */
export function percentOf(earned: number, max: number): number | null {
  return max > 0 ? Math.round((earned / max) * 1000) / 10 : null
}

/**
 * Points over a set of items. `earned` is what is graded; the rest of the maximum is `pending`
 * (handed in, not graded), `lost` (the part of a grade below the maximum, and missing work) or
 * `open` (still to earn). Hidden items are skipped.
 */
export interface Totals {
  earned: number
  max: number
  pending: number
  open: number
  lost: number
  /** earned / max, one decimal; null when max is 0. */
  percent: number | null
}

export function totalsOf(
  items: readonly GradeItem[],
  entries: ReadonlyMap<string, GradeEntry>,
): Totals {
  let earned = 0
  let max = 0
  let pending = 0
  let open = 0
  let lost = 0
  for (const item of items) {
    if (item.hidden) continue
    max += item.maxPoints
    const entry = entries.get(item.activityId)
    switch (cellState(entry)) {
      case 'graded': {
        const points = entry!.points ?? 0
        earned += points
        lost += item.maxPoints - points
        break
      }
      case 'pending':
        pending += item.maxPoints
        break
      case 'missing':
        lost += item.maxPoints
        break
      case 'open':
        open += item.maxPoints
    }
  }
  earned = roundPoints(earned)
  max = roundPoints(max)
  return {
    earned,
    max,
    pending: roundPoints(pending),
    open: roundPoints(open),
    lost: roundPoints(lost),
    percent: percentOf(earned, max),
  }
}

/** The mean, two decimals; null for no values. */
export function averageOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return roundPoints(values.reduce((sum, value) => sum + value, 0) / values.length)
}

/** One student's row of the gradebook with their totals, overall and per section. */
export interface GradeRow {
  student: StudentGrades
  entries: Map<string, GradeEntry>
  totals: Totals
  /** By section id. */
  sections: Map<string, Totals>
}

export function gradeRows(book: Gradebook): GradeRow[] {
  const items = countedItems(book.sections)
  return book.students.map((student) => {
    const entries = entriesById(student.entries)
    return {
      student,
      entries,
      totals: totalsOf(items, entries),
      sections: new Map(
        book.sections.map((section) => [section.sectionId, totalsOf(section.items, entries)]),
      ),
    }
  })
}

/** The class average of one activity: over the students it is graded for. */
export function itemAverage(rows: readonly GradeRow[], activityId: string): number | null {
  return averageOf(
    rows.flatMap((row) => {
      const entry = row.entries.get(activityId)
      return entry?.status === 'graded' && entry.points !== null ? [entry.points] : []
    }),
  )
}

export type RowSort = 'name' | 'totalDesc' | 'totalAsc'

/** By name (Polish order), or by the total with the name breaking ties. */
export function sortRows(rows: readonly GradeRow[], sort: RowSort): GradeRow[] {
  const byName = (a: GradeRow, b: GradeRow) =>
    a.student.displayName.localeCompare(b.student.displayName, 'pl')
  if (sort === 'name') return rows.toSorted(byName)
  const sign = sort === 'totalDesc' ? -1 : 1
  return rows.toSorted((a, b) => sign * (a.totals.earned - b.totals.earned) || byName(a, b))
}

// ---- the CSV export ----

const FORMULA_START = /^[=+\-@\t\r]/
const NEEDS_QUOTES = /[;"\r\n]/

/** One field: spreadsheet formulas defused with an apostrophe, quoted when it has to be. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** "4,5", "10": two decimals at most, a decimal comma, no grouping (Polish spreadsheets). */
export function csvNumber(value: number): string {
  return String(roundPoints(value)).replace('.', ',')
}

function csvEntry(entry: GradeEntry | undefined): string {
  switch (cellState(entry)) {
    case 'graded':
      return csvNumber(entry!.points ?? 0)
    case 'pending':
      return 'do oceny'
    case 'missing':
      return 'brak'
    case 'open':
      return ''
  }
}

/**
 * The gradebook as the export file: UTF-8 with a BOM, ";" between fields, CRLF after each row.
 * Visible activities only, each section followed by its sum, then the total and the percentage.
 */
export function buildGradesCsv(book: Gradebook): string {
  const sections = book.sections
    .map((section) => ({ ...section, items: section.items.filter((item) => !item.hidden) }))
    .filter((section) => section.items.length > 0)
  const items = sections.flatMap((section) => section.items)
  const courseMax = items.reduce((sum, item) => sum + item.maxPoints, 0)
  const header = [
    'Student',
    'Login',
    ...sections.flatMap((section) => [
      ...section.items.map((item) => `${item.title} (max ${csvNumber(item.maxPoints)})`),
      `Suma: ${section.title} (max ${csvNumber(section.items.reduce((sum, item) => sum + item.maxPoints, 0))})`,
    ]),
    `Razem (max ${csvNumber(courseMax)})`,
    'Procent',
  ]
  const rows = book.students
    .toSorted((a, b) => a.displayName.localeCompare(b.displayName, 'pl'))
    .map((student) => {
      const entries = entriesById(student.entries)
      const total = totalsOf(items, entries)
      return [
        student.displayName,
        student.login,
        ...sections.flatMap((section) => [
          ...section.items.map((item) => csvEntry(entries.get(item.activityId))),
          csvNumber(totalsOf(section.items, entries).earned),
        ]),
        csvNumber(total.earned),
        total.percent === null ? '' : csvNumber(total.percent),
      ]
    })
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`
}

/** The group's name for a file: ASCII lowercase words joined by "-" (at most 60 characters). */
export function fileSlug(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  return slug === '' ? 'grupa' : slug
}

/** "<grupa>-oceny-<YYYY-MM-DD>.csv" for the export of `day`. */
export function gradesFileName(groupName: string, day: string): string {
  return `${fileSlug(groupName)}-oceny-${day}.csv`
}
