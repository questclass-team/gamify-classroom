import {
  FEEDBACK_MAX_LENGTH,
  SUBMISSION_FILES_MAX,
  SUBMISSION_TEXT_MAX_LENGTH,
  type AssignmentGrade,
  type Submission,
  type SubmissionStatus,
} from '../../../api/assignments'
import type { CourseActivity } from '../../../api/course'
import { plural } from '../../../format'
import { checkActivityFile, type Errors } from '../courseForm'

/**
 * The rules of handing in and grading assignments (SCRUM-45), in one place: the pages show what
 * they allow and the MSW handlers enforce the same. Messages are Polish, for the person acting.
 */

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  none: 'Nie oddano',
  submitted: 'Oddano',
  late: 'Oddano po terminie',
  graded: 'Ocenione',
}

/** Handed in after the deadline (to the millisecond; a moved deadline moves this too). */
export function isLate(submittedAt: string, dueAt: string): boolean {
  return Date.parse(submittedAt) > Date.parse(dueAt)
}

/** A grade wins; otherwise the hand-in and its time against the deadline. */
export function submissionStatus(
  submittedAt: string | null,
  grade: AssignmentGrade | null,
  dueAt: string,
): SubmissionStatus {
  if (grade !== null) return 'graded'
  if (submittedAt === null) return 'none'
  return isLate(submittedAt, dueAt) ? 'late' : 'submitted'
}

export type SubmitWindow =
  { open: true; late: boolean } | { open: false; reason: 'graded' | 'closed' }

/**
 * Whether the student may hand in (or replace, or withdraw) at `now`: never once graded; before
 * the deadline on time; after it only when the assignment takes late work, and then late.
 */
export function submitWindow(
  activity: Pick<CourseActivity, 'dueAt' | 'lateAllowed'>,
  status: SubmissionStatus,
  now: number,
): SubmitWindow {
  if (status === 'graded') return { open: false, reason: 'graded' }
  const passed = activity.dueAt !== null && now > Date.parse(activity.dueAt)
  if (!passed) return { open: true, late: false }
  return activity.lateAllowed === true
    ? { open: true, late: true }
    : { open: false, reason: 'closed' }
}

// ---- Moodle's wording of time and grades ----

/** Moodle's "Status przesłanego zadania" of a hand-in (a grade does not change it). */
export function submittedText(submission: Pick<Submission, 'submittedAt' | 'late'>): string {
  if (submission.submittedAt === null) return 'Nie przesłano jeszcze żadnej pracy'
  return submission.late ? 'Przesłane po terminie' : 'Przesłane do oceny'
}

/** "2 dni 3 godz.", "5 godz. 10 min", "40 min": the two largest units of a span, as Moodle says it. */
export function spanText(ms: number): string {
  const minutes = Math.max(1, Math.floor(Math.abs(ms) / 60_000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60
  if (days > 0)
    return `${days} ${plural(days, 'dzień', 'dni', 'dni')}${hours > 0 ? ` ${hours} godz.` : ''}`
  if (hours > 0) return `${hours} godz.${rest > 0 ? ` ${rest} min` : ''}`
  return `${rest} min`
}

/**
 * The "Pozostały czas" row: the time left before the deadline, how early or late the work came
 * ("Zadanie oddane 5 godz. przed terminem"), or how long ago the deadline passed. `late` marks
 * the two that read as overdue.
 */
export function timeRemaining(
  dueAt: string,
  submittedAt: string | null,
  now: number,
): { text: string; late: boolean } {
  const due = Date.parse(dueAt)
  if (submittedAt !== null) {
    const early = due - Date.parse(submittedAt)
    return early >= 0
      ? { text: `Zadanie oddane ${spanText(early)} przed terminem`, late: false }
      : { text: `Zadanie oddane ${spanText(early)} po terminie`, late: true }
  }
  const left = due - now
  return left >= 0
    ? { text: spanText(left), late: false }
    : { text: `Termin minął ${spanText(left)} temu`, late: true }
}

/** "8,00 / 10,00": a grade the way Moodle prints it. */
export function gradeText(points: number, max: number): string {
  const two = (value: number) =>
    value.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${two(points)} / ${two(max)}`
}

const WEEKDAYS = ['niedz', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob']
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']

/** "pt, 27 lis 2026, 23:59": the deadline in a course row, in the browser's time zone. */
export function rowDate(iso: string): string {
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// ---- handing in ----

export type SubmissionField = 'text' | 'files' | 'submission'

/** The new hand-in: the text, the new files and how many earlier files it keeps. */
export function checkSubmission(work: {
  text: string
  files: readonly { name: string; size: number }[]
  kept: number
}): Errors<SubmissionField> {
  const errors: Errors<SubmissionField> = {}
  if (work.text.length > SUBMISSION_TEXT_MAX_LENGTH)
    errors.text = `Odpowiedź może mieć najwyżej ${SUBMISSION_TEXT_MAX_LENGTH.toLocaleString('pl-PL')} znaków.`
  const count = work.files.length + work.kept
  if (count > SUBMISSION_FILES_MAX)
    errors.files = `Możesz dołączyć najwyżej ${SUBMISSION_FILES_MAX} plików.`
  else
    for (const file of work.files) {
      const error = checkActivityFile(file)
      if (error !== undefined) {
        errors.files = `${file.name}: ${error}`
        break
      }
    }
  if (count === 0 && work.text.trim() === '')
    errors.submission = 'Dołącz plik albo wpisz odpowiedź, zanim oddasz pracę.'
  return errors
}

// ---- grading ----

export type GradeField = 'points' | 'feedback'

/** "8" as 8; anything that is not a whole number (also "8,5") as NaN. */
export function parsePoints(text: string): number {
  const clean = text.trim()
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN
}

/** Whole points from 0 to the assignment's maximum, a comment of a sensible length. */
export function checkGrade(
  grade: { points: number; feedback: string },
  maxPoints: number,
): Errors<GradeField> {
  const { points, feedback } = grade
  return {
    points:
      Number.isInteger(points) && points >= 0 && points <= maxPoints
        ? undefined
        : `Wpisz liczbę całkowitą od 0 do ${maxPoints}.`,
    feedback:
      feedback.length > FEEDBACK_MAX_LENGTH
        ? `Komentarz może mieć najwyżej ${FEEDBACK_MAX_LENGTH.toLocaleString('pl-PL')} znaków.`
        : undefined,
  }
}

/** The points of a (re)grade still to send to Game: only a raise above what went before. */
export function rewardDelta(rewardedSoFar: number, points: number): number {
  return Math.max(0, points - rewardedSoFar)
}

// ---- the teacher's list ----

export interface SubmissionTally {
  students: number
  /** Handed in, graded or not. */
  submitted: number
  late: number
  graded: number
  /** Handed in and waiting for a grade. */
  pending: number
  /** Nothing handed in and no grade. */
  missing: number
}

export function tally(rows: readonly Pick<Submission, 'status' | 'submittedAt' | 'late'>[]) {
  const result: SubmissionTally = {
    students: rows.length,
    submitted: 0,
    late: 0,
    graded: 0,
    pending: 0,
    missing: 0,
  }
  for (const row of rows) {
    if (row.submittedAt !== null) result.submitted += 1
    if (row.submittedAt !== null && row.late) result.late += 1
    if (row.status === 'graded') result.graded += 1
    else if (row.status === 'none') result.missing += 1
    else result.pending += 1
  }
  return result
}
