import type { ReactNode } from 'react'
import type { QuestionType, QuizAttemptSummary, QuizReviewQuestion } from '../../../api/quizzes'
import { longDateTime } from '../courseDates'
import type { MoodleRow } from '../moodle/MoodleParts'
import { formatDuration, formatGrade, secondsBetween } from './quizRules'

/** The quiz's Moodle wording: attempt and question states, the attempt rows, option letters. */

/** Moodle's "Stan" of an attempt. */
export function attemptStateText(attempt: QuizAttemptSummary): string {
  if (attempt.submittedAt === null) return 'W toku'
  return attempt.timedOut ? 'Zakończone po upływie czasu' : 'Ukończone'
}

/** "6,00 pkt. na 6,00 pkt. możliwych do uzyskania (100%)". */
function gradeText(points: number, max: number): ReactNode {
  const percent = max > 0 ? Math.round((points / max) * 100) : 0
  return (
    <>
      <strong className="blask-num">{formatGrade(points)}</strong> pkt. na{' '}
      <span className="blask-num">{formatGrade(max)}</span> pkt. możliwych do uzyskania (
      <strong className="blask-num">{percent}</strong>%)
    </>
  )
}

/** The rows of an attempt's summary table: Stan, Rozpoczęto, Ukończono, Czas trwania, Ocena. */
export function attemptRows(attempt: QuizAttemptSummary, maxPoints: number): MoodleRow[] {
  const rows: MoodleRow[] = [
    { label: 'Stan', value: attemptStateText(attempt) },
    { label: 'Rozpoczęto', value: longDateTime(attempt.startedAt) },
  ]
  if (attempt.submittedAt === null) return rows
  rows.push(
    { label: 'Ukończono', value: longDateTime(attempt.submittedAt) },
    {
      label: 'Czas trwania',
      value: formatDuration(secondsBetween(attempt.startedAt, attempt.submittedAt)),
    },
    { label: 'Ocena', value: gradeText(attempt.points ?? 0, maxPoints) },
  )
  return rows
}

export type QuestionState = 'right' | 'partial' | 'wrong' | 'answered' | 'empty'

/** The question's state in its info box and in the navigation panel. */
export const STATE_TEXT: Record<QuestionState, string> = {
  right: 'Poprawnie',
  partial: 'Częściowo poprawnie',
  wrong: 'Niepoprawnie',
  answered: 'Udzielono odpowiedzi',
  empty: 'Jeszcze nie udzielono odpowiedzi',
}

/** In a review an empty answer is no longer "yet". */
export function reviewStateText(state: QuestionState): string {
  return state === 'empty' ? 'Nie udzielono odpowiedzi' : STATE_TEXT[state]
}

export function reviewQuestionState(question: QuizReviewQuestion): QuestionState {
  if (question.selected.length === 0) return 'empty'
  if (question.awarded >= question.points) return 'right'
  return question.awarded > 0 ? 'partial' : 'wrong'
}

/** "Wybierz jedną:" / "Wybierz jedną lub więcej:". */
export function chooseText(type: QuestionType): string {
  return type === 'multiple' ? 'Wybierz jedną lub więcej:' : 'Wybierz jedną:'
}

/** "a.", "b.", … before each option, as Moodle numbers them. */
export function optionLetter(index: number): string {
  return `${String.fromCharCode(97 + (index % 26))}.`
}
