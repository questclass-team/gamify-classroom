import type {
  QuestionType,
  QuizAnswers,
  QuizAttemptSummary,
  QuizGrading,
  QuizReveal,
} from '../../../api/quizzes'
import { plural } from '../../../format'

/**
 * The quiz rules of the proposed contract (api/quizzes.ts) as pure functions: scoring, which
 * attempt counts, the attempt deadline, whether an attempt can start and when the review opens.
 * The MSW handlers grade with these, the pages use them to say what will happen.
 */

/** Two decimals, the precision of every score. */
export function roundPoints(points: number): number {
  return Math.round(points * 100) / 100
}

/** "2", "2,5", "3,33". */
export function formatPoints(points: number): string {
  return points.toLocaleString('pl-PL', { maximumFractionDigits: 2 })
}

/** "6,00", "2,50": Moodle's grades always show two decimals. */
export function formatGrade(points: number): string {
  return points.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export interface ScoredQuestion {
  id: string
  type: QuestionType
  points: number
  options: { id: string; correct: boolean }[]
}

/**
 * Points for one question. Single choice: all for the one correct option, else 0. Multiple
 * choice: points × max(0, (correct picked − wrong picked) / correct options). Unknown option ids
 * and repeats are ignored.
 */
export function questionScore(question: ScoredQuestion, selected: readonly string[]): number {
  const picked = new Set(selected)
  const chosen = question.options.filter((option) => picked.has(option.id))
  if (question.type === 'single')
    return chosen.length === 1 && chosen[0]!.correct ? question.points : 0
  const correct = question.options.filter((option) => option.correct).length
  if (correct === 0) return 0
  const right = chosen.filter((option) => option.correct).length
  const wrong = chosen.length - right
  return roundPoints(question.points * Math.max(0, (right - wrong) / correct))
}

/** The points of each question and their sum. */
export function attemptScore(
  questions: readonly ScoredQuestion[],
  answers: QuizAnswers,
): { total: number; byQuestion: Record<string, number> } {
  const byQuestion: Record<string, number> = {}
  let total = 0
  for (const question of questions) {
    const points = questionScore(question, answers[question.id] ?? [])
    byQuestion[question.id] = points
    total += points
  }
  return { total: roundPoints(total), byQuestion }
}

/** The sum of the question points. */
export function quizMaxPoints(questions: readonly { points: number }[]): number {
  return roundPoints(questions.reduce((sum, question) => sum + question.points, 0))
}

/** The score that counts: the best or the last submitted attempt; null before the first one. */
export function countedScore(
  grading: QuizGrading,
  attempts: readonly Pick<QuizAttemptSummary, 'number' | 'points' | 'submittedAt'>[],
): number | null {
  const done = attempts.filter((attempt) => attempt.submittedAt !== null && attempt.points !== null)
  if (done.length === 0) return null
  if (grading === 'last')
    return done.reduce((last, attempt) => (attempt.number > last.number ? attempt : last)).points
  return Math.max(...done.map((attempt) => attempt.points!))
}

/** min(start + time limit, closing); null when the attempt has neither. */
export function attemptDeadline(
  startedAt: string,
  timeLimitMinutes: number | null,
  closesAt: string | null,
): string | null {
  const limit = timeLimitMinutes === null ? null : Date.parse(startedAt) + timeLimitMinutes * 60_000
  const close = closesAt === null ? null : Date.parse(closesAt)
  if (limit === null && close === null) return null
  return new Date(Math.min(limit ?? Infinity, close ?? Infinity)).toISOString()
}

/** True once `now` is past the deadline by more than `graceSeconds`. */
export function isPastDeadline(deadline: string | null, now: number, graceSeconds = 0): boolean {
  return deadline !== null && now > Date.parse(deadline) + graceSeconds * 1000
}

export interface QuizWindow {
  opensAt: string | null
  /** The activity's dueAt. */
  closesAt: string | null
  attemptsAllowed: number
  questionCount: number
}

export type StartState =
  | { kind: 'running'; attempt: QuizAttemptSummary }
  | { kind: 'ready'; attemptsLeft: number }
  | { kind: 'empty' }
  | { kind: 'notOpen'; opensAt: string }
  | { kind: 'closed' }
  | { kind: 'noAttemptsLeft' }

/**
 * Whether the student can start an attempt now. A running attempt (not submitted, deadline not
 * passed) is resumed first; then the quiz needs questions, an open window and attempts left.
 */
export function startState(
  quiz: QuizWindow,
  attempts: readonly QuizAttemptSummary[],
  now: number,
): StartState {
  const running = attempts.find(
    (attempt) => attempt.submittedAt === null && !isPastDeadline(attempt.deadline, now),
  )
  if (running !== undefined) return { kind: 'running', attempt: running }
  if (quiz.questionCount === 0) return { kind: 'empty' }
  if (quiz.opensAt !== null && now < Date.parse(quiz.opensAt))
    return { kind: 'notOpen', opensAt: quiz.opensAt }
  if (quiz.closesAt !== null && now >= Date.parse(quiz.closesAt)) return { kind: 'closed' }
  const left = quiz.attemptsAllowed - attempts.length
  return left > 0 ? { kind: 'ready', attemptsLeft: left } : { kind: 'noAttemptsLeft' }
}

/** Whether a student may review their submitted attempts now, and from when if not yet. */
export function reviewState(
  reveal: QuizReveal,
  closesAt: string | null,
  now: number,
): { available: boolean; from: string | null } {
  if (reveal === 'immediately') return { available: true, from: null }
  if (reveal === 'never' || closesAt === null) return { available: false, from: null }
  return now >= Date.parse(closesAt)
    ? { available: true, from: null }
    : { available: false, from: closesAt }
}

/**
 * Whole points to send to Game after a graded attempt: the rounded score above what was sent
 * before for this quiz and student, never negative.
 */
export function rewardDelta(score: number | null, alreadySent: number): number {
  if (score === null) return 0
  return Math.max(0, Math.round(score) - alreadySent)
}

/** Moodle's "1 godzina 7 min.", "11 min. 30 sek.", "45 sek.". */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours} ${plural(hours, 'godzina', 'godziny', 'godzin')}`)
  if (minutes > 0) parts.push(`${minutes} min.`)
  if (hours === 0 && (rest > 0 || minutes === 0)) parts.push(`${rest} sek.`)
  return parts.join(' ')
}

/** Seconds between two instants, never negative. */
export function secondsBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000))
}
