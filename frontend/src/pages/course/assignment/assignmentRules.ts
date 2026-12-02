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

/** "jeszcze 40 min", "jeszcze 5 h", "jeszcze 3 dni", "po terminie"; `soon` under a day. */
export function timeLeft(
  dueAt: string,
  now: number,
): { text: string; soon: boolean; past: boolean } {
  const ms = Date.parse(dueAt) - now
  if (ms < 0) return { text: 'po terminie', soon: false, past: true }
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 60) return { text: `jeszcze ${Math.max(1, minutes)} min`, soon: true, past: false }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { text: `jeszcze ${hours} h`, soon: true, past: false }
  const days = Math.floor(hours / 24)
  return {
    text: `jeszcze ${days} ${plural(days, 'dzień', 'dni', 'dni')}`,
    soon: false,
    past: false,
  }
}

/** "po terminie o 5 h", "po terminie o 2 dni". */
export function lateBy(submittedAt: string, dueAt: string): string {
  const hours = (Date.parse(submittedAt) - Date.parse(dueAt)) / 3_600_000
  if (hours < 24) return `po terminie o ${Math.max(1, Math.round(hours))} h`
  const days = Math.round(hours / 24)
  return `po terminie o ${days} ${plural(days, 'dzień', 'dni', 'dni')}`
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
