import { apiRequest } from './client'
import type { CourseActivity } from './course'

// PROPOSED contract for SCRUM-46 (Core, no backend yet, served by MSW): adapt here when it lands.
// Quizzes are course activities of kind `quiz` (created, renamed, moved, hidden and deleted
// through the SCRUM-42 activity endpoints). The activity carries what everyone may see:
// `maxPoints` (the sum of the question points), `dueAt` (the closing time, null = no end) and
// `quiz` (the window start, limits and rules, QuizInfo). The questions with their answer key and
// the results are owner-only, under /api/core/groups/{groupId}/course/activities/{activityId}/quiz.
// A student works with their own attempts only, under /api/core/me/quizzes/{activityId}; the
// questions reach them WITHOUT the correct answers and every attempt is graded on the server.
//
// Rules (the mocks apply the same ones, pages/course/quiz/quizRules.ts):
// - An attempt can start while the quiz is open (opensAt ≤ now < dueAt, each when set), it has
//   questions and the student has attempts left; starting again while one runs resumes it.
// - Deadline of an attempt = min(startedAt + timeLimitMinutes, dueAt), null without both. A
//   submit is accepted up to QUIZ_SUBMIT_GRACE_SECONDS after it; later the server closes the
//   attempt itself with the answers saved so far (`timedOut: true`), also lazily on any read.
// - Scoring: single choice gives the question's points for the one correct option; multiple
//   choice gives points × max(0, (correct picked − wrong picked) / correct options), so a wrong
//   pick cancels a right one and a question never goes below 0. Two decimals.
// - The quiz's score is the best (`grading: 'best'`) or the last (`'last'`) submitted attempt.
// - Review of an attempt (answers, points per question, the key): `reveal: 'immediately'` right
//   after submitting, `'afterClose'` once dueAt has passed (requires dueAt), `'never'` not at all.
//   The score itself is always shown.
// - Questions cannot change once the quiz has an attempt (409 Quiz.HasAttempts); the settings can.
// - When an attempt is graded and the quiz's score, rounded to whole points, is higher than what
//   Core already sent for this quiz and student, Core sends the difference to Game as a reward
//   with reason `Test: <title>` (Kronika and balance). Points are never taken back.
// Errors: problem details with the code in `title` (409 Quiz.NotOpen, Quiz.Closed,
// Quiz.NoAttemptsLeft, Quiz.NoQuestions, Quiz.HasAttempts, Quiz.AttemptFinished; 403
// Quiz.ReviewNotAvailable), PascalCase validation keys (`errors.ClosesAt`,
// `errors["Questions[0].Options"]`, `errors.Answers`); 401 without a token, 403 for an admin and
// for a role calling the other role's endpoint, 404 for a group or activity the caller cannot see
// (a hidden quiz for a student, another student's attempt, a non-quiz activity).

// ---- limits ----

export const QUIZ_QUESTIONS_MAX = 50
export const QUIZ_PROMPT_MAX_LENGTH = 2000
export const QUIZ_OPTIONS_MIN = 2
export const QUIZ_OPTIONS_MAX = 10
export const QUIZ_OPTION_MAX_LENGTH = 300
/** Points of one question: 0.5 to 100 in steps of 0.5. */
export const QUIZ_POINTS_MIN = 0.5
export const QUIZ_POINTS_MAX = 100
export const QUIZ_TIME_LIMIT_MAX_MINUTES = 300
export const QUIZ_ATTEMPTS_MAX = 10
/** How late a submit may arrive after the attempt's deadline (network, clock skew). */
export const QUIZ_SUBMIT_GRACE_SECONDS = 30

// ---- shapes (camelCase JSON) ----

export const QUESTION_TYPES = ['single', 'multiple'] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]

/** Which submitted attempt counts. */
export const QUIZ_GRADINGS = ['best', 'last'] as const
export type QuizGrading = (typeof QUIZ_GRADINGS)[number]

/** When a student may see the review of their attempt (the score is always shown). */
export const QUIZ_REVEALS = ['immediately', 'afterClose', 'never'] as const
export type QuizReveal = (typeof QUIZ_REVEALS)[number]

/** `CourseActivity.quiz` (kind quiz only); the closing time is the activity's `dueAt`. */
export interface QuizInfo {
  opensAt: string | null
  /** null = no time limit. */
  timeLimitMinutes: number | null
  attemptsAllowed: number
  grading: QuizGrading
  reveal: QuizReveal
  questionCount: number
}

/** What a quiz created through POST …/activities starts with: no questions, no window, one attempt. */
export const NEW_QUIZ_INFO: QuizInfo = {
  opensAt: null,
  timeLimitMinutes: null,
  attemptsAllowed: 1,
  grading: 'best',
  reveal: 'immediately',
  questionCount: 0,
}

/** The owner's settings; `closesAt` becomes the activity's `dueAt`. */
export interface QuizSettings {
  opensAt: string | null
  closesAt: string | null
  timeLimitMinutes: number | null
  attemptsAllowed: number
  grading: QuizGrading
  reveal: QuizReveal
}

export interface QuizOptionKey {
  id: string
  text: string
  correct: boolean
}

export interface QuizQuestionKey {
  id: string
  type: QuestionType
  prompt: string
  points: number
  options: QuizOptionKey[]
}

/** GET …/activities/{activityId}/quiz (owner): the settings and the questions with the key. */
export interface QuizSetup extends QuizSettings {
  activityId: string
  questions: QuizQuestionKey[]
  maxPoints: number
  /** Every attempt, running ones too; questions are locked while it is above 0. */
  attemptCount: number
}

/** One question as PUT sends it: ids are assigned by the server. */
export interface QuizQuestionRequest {
  type: QuestionType
  prompt: string
  points: number
  options: { text: string; correct: boolean }[]
}

/** PUT …/activities/{activityId}/quiz: `questions` omitted keeps them (needed once attempted). */
export interface QuizRequest extends QuizSettings {
  questions?: QuizQuestionRequest[]
}

/** PUT …/quiz → 200: the activity (maxPoints, dueAt, quiz) and the setup as saved. */
export interface QuizSaved {
  activity: CourseActivity
  quiz: QuizSetup
}

/** Question id → the picked option ids (single choice: at most one). */
export type QuizAnswers = Record<string, string[]>

export interface QuizAttemptSummary {
  id: string
  /** 1-based among the student's attempts of this quiz. */
  number: number
  startedAt: string
  /** min(start + time limit, dueAt); null when neither is set. */
  deadline: string | null
  /** null while it runs. */
  submittedAt: string | null
  /** null while it runs. */
  points: number | null
  /** Closed by the server at the deadline with the answers saved so far. */
  timedOut: boolean
}

/** GET /api/core/me/quizzes/{activityId}: the student's own attempts and score. */
export interface MyQuiz {
  activityId: string
  maxPoints: number
  /** By the quiz's grading over the submitted attempts; null before the first one. */
  score: number | null
  /** Oldest first; the running one (submittedAt null) last. */
  attempts: QuizAttemptSummary[]
  /** Whether the submitted attempts can be reviewed now. */
  reviewAvailable: boolean
  /** When the review opens (reveal afterClose before dueAt), else null. */
  reviewFrom: string | null
}

/** A question as a student gets it: no `correct` anywhere. */
export interface QuizSheetQuestion {
  id: string
  type: QuestionType
  prompt: string
  points: number
  options: { id: string; text: string }[]
}

/** POST /api/core/me/quizzes/{activityId}/attempts: the running attempt (201 new, 200 resumed). */
export interface QuizAttemptSheet {
  attempt: QuizAttemptSummary
  questions: QuizSheetQuestion[]
  /** Saved so far (empty for a new attempt). */
  answers: QuizAnswers
}

export interface QuizReviewQuestion extends QuizQuestionKey {
  /** The option ids the student picked. */
  selected: string[]
  /** Points given for this question. */
  awarded: number
}

/** A submitted attempt with the key: the student's own (when revealed) or any (owner). */
export interface QuizAttemptReview {
  attempt: QuizAttemptSummary
  studentName: string
  maxPoints: number
  questions: QuizReviewQuestion[]
}

export interface QuizStudentResult {
  studentId: string
  displayName: string
  /** By the quiz's grading; null without a submitted attempt. */
  score: number | null
  /** Oldest first. */
  attempts: QuizAttemptSummary[]
}

/** GET …/activities/{activityId}/quiz/results (owner): every student of the group, by name. */
export interface QuizResults {
  maxPoints: number
  grading: QuizGrading
  students: QuizStudentResult[]
}

// ---- endpoints ----

function quizUrl(groupId: string, activityId: string): string {
  return `/api/core/groups/${encodeURIComponent(groupId)}/course/activities/${encodeURIComponent(activityId)}/quiz`
}

function myQuizUrl(activityId: string): string {
  return `/api/core/me/quizzes/${encodeURIComponent(activityId)}`
}

export function fetchQuizSetup(
  groupId: string,
  activityId: string,
  signal?: AbortSignal,
): Promise<QuizSetup> {
  return apiRequest<QuizSetup>(quizUrl(groupId, activityId), { signal })
}

export function saveQuiz(
  groupId: string,
  activityId: string,
  request: QuizRequest,
): Promise<QuizSaved> {
  return apiRequest<QuizSaved>(quizUrl(groupId, activityId), { method: 'PUT', json: request })
}

export function fetchQuizResults(
  groupId: string,
  activityId: string,
  signal?: AbortSignal,
): Promise<QuizResults> {
  return apiRequest<QuizResults>(`${quizUrl(groupId, activityId)}/results`, { signal })
}

export function fetchQuizAttempt(
  groupId: string,
  activityId: string,
  attemptId: string,
  signal?: AbortSignal,
): Promise<QuizAttemptReview> {
  return apiRequest<QuizAttemptReview>(
    `${quizUrl(groupId, activityId)}/attempts/${encodeURIComponent(attemptId)}`,
    { signal },
  )
}

export function fetchMyQuiz(activityId: string, signal?: AbortSignal): Promise<MyQuiz> {
  return apiRequest<MyQuiz>(myQuizUrl(activityId), { signal })
}

/** Starts an attempt, or resumes the running one. */
export function startQuizAttempt(activityId: string): Promise<QuizAttemptSheet> {
  return apiRequest<QuizAttemptSheet>(`${myQuizUrl(activityId)}/attempts`, { method: 'POST' })
}

/** Saves the answers of the running attempt (the server keeps them if time runs out). */
export function saveQuizAnswers(
  activityId: string,
  attemptId: string,
  answers: QuizAnswers,
): Promise<void> {
  return apiRequest<void>(
    `${myQuizUrl(activityId)}/attempts/${encodeURIComponent(attemptId)}/answers`,
    { method: 'PUT', json: { answers } },
  )
}

/** Submits the attempt; the server grades it and returns the student's quiz state. */
export function submitQuizAttempt(
  activityId: string,
  attemptId: string,
  answers: QuizAnswers,
): Promise<MyQuiz> {
  return apiRequest<MyQuiz>(
    `${myQuizUrl(activityId)}/attempts/${encodeURIComponent(attemptId)}/submit`,
    { method: 'POST', json: { answers } },
  )
}

export function fetchMyQuizAttempt(
  activityId: string,
  attemptId: string,
  signal?: AbortSignal,
): Promise<QuizAttemptReview> {
  return apiRequest<QuizAttemptReview>(
    `${myQuizUrl(activityId)}/attempts/${encodeURIComponent(attemptId)}`,
    { signal },
  )
}
