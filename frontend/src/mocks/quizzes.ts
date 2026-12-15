import { delay, http, HttpResponse } from 'msw'
import type { CourseActivity } from '../api/course'
import {
  QUESTION_TYPES,
  QUIZ_GRADINGS,
  QUIZ_REVEALS,
  QUIZ_SUBMIT_GRACE_SECONDS,
  type MyQuiz,
  type QuestionType,
  type QuizAnswers,
  type QuizAttemptReview,
  type QuizAttemptSheet,
  type QuizAttemptSummary,
  type QuizQuestionKey,
  type QuizQuestionRequest,
  type QuizResults,
  type QuizSaved,
  type QuizSettings,
  type QuizSetup,
} from '../api/quizzes'
import { hasErrors, type Errors } from '../pages/course/courseForm'
import { checkQuizQuestions, checkQuizSettings, cleanAnswers } from '../pages/course/quiz/quizForm'
import {
  attemptDeadline,
  attemptScore,
  countedScore,
  isPastDeadline,
  questionScore,
  quizMaxPoints,
  reviewState,
  rewardDelta,
  startState,
} from '../pages/course/quiz/quizRules'
import {
  access,
  activityHooks,
  courseOf,
  findActivity,
  invalid,
  notFound,
  problem,
  readJson,
  type ActivityViewer,
} from './course'
import { mockGroups, mockRewards, mockUsers, type MockGroup } from './data'
import { readMockBearer } from './jwt'

// Quizzes (SCRUM-46, proposed; SCRUM-47 frontend), kept in memory for the tab's life with the
// rules of api/quizzes.ts: the window, the attempt limit, the time limit (an attempt past its
// deadline plus the grace is closed with its saved answers on the next read), grading on the
// server, the review by the reveal setting, and the reward to Game (`Test: <title>`) when the
// rounded score grows. The settings live on the course activity (dueAt, quiz, maxPoints).

interface MockAttempt {
  id: string
  studentId: string
  number: number
  startedAt: string
  deadline: string | null
  submittedAt: string | null
  points: number | null
  timedOut: boolean
  answers: QuizAnswers
}

interface MockQuiz {
  questions: QuizQuestionKey[]
  attempts: MockAttempt[]
  /** Whole points already sent to Game, by student. */
  sent: Map<string, number>
}

/** By activity id. */
const quizzes = new Map<string, MockQuiz>()

function quizOf(activityId: string): MockQuiz {
  let quiz = quizzes.get(activityId)
  if (quiz === undefined) {
    quiz = { questions: [], attempts: [], sent: new Map() }
    quizzes.set(activityId, quiz)
  }
  return quiz
}

function toSummary(attempt: MockAttempt): QuizAttemptSummary {
  const { id, number, startedAt, deadline, submittedAt, points, timedOut } = attempt
  return { id, number, startedAt, deadline, submittedAt, points, timedOut }
}

function attemptsOf(quiz: MockQuiz, studentId: string): MockAttempt[] {
  return quiz.attempts
    .filter((attempt) => attempt.studentId === studentId)
    .sort((a, b) => a.number - b.number)
}

function scoreOf(quiz: MockQuiz, activity: CourseActivity, studentId: string): number | null {
  return countedScore(activity.quiz!.grading, attemptsOf(quiz, studentId))
}

/** Grades a submitted attempt and sends Game the whole points the student's score gained. */
function grade(
  quiz: MockQuiz,
  activity: CourseActivity,
  group: MockGroup,
  attempt: MockAttempt,
  at: string,
  timedOut: boolean,
) {
  attempt.submittedAt = at
  attempt.timedOut = timedOut
  attempt.points = attemptScore(quiz.questions, attempt.answers).total
  const sent = quiz.sent.get(attempt.studentId) ?? 0
  const delta = rewardDelta(scoreOf(quiz, activity, attempt.studentId), sent)
  if (delta === 0) return
  quiz.sent.set(attempt.studentId, sent + delta)
  mockRewards.push({
    id: Math.max(0, ...mockRewards.map((item) => item.id)) + 1,
    groupId: group.id,
    studentId: attempt.studentId,
    points: delta,
    reason: `Test: ${activity.title}`,
    awardedBy: group.teacherId,
    createdAt: at,
    revokedAt: null,
    revokeReason: null,
  })
}

/** Closes the attempts whose deadline (plus the grace) has passed, with their saved answers. */
function closeExpired(quiz: MockQuiz, activity: CourseActivity, group: MockGroup) {
  const now = Date.now()
  for (const attempt of quiz.attempts)
    if (
      attempt.submittedAt === null &&
      isPastDeadline(attempt.deadline, now, QUIZ_SUBMIT_GRACE_SECONDS)
    )
      grade(quiz, activity, group, attempt, attempt.deadline!, true)
}

function myQuiz(quiz: MockQuiz, activity: CourseActivity, studentId: string): MyQuiz {
  const review = reviewState(activity.quiz!.reveal, activity.dueAt, Date.now())
  return {
    activityId: activity.id,
    maxPoints: activity.maxPoints ?? 0,
    score: scoreOf(quiz, activity, studentId),
    attempts: attemptsOf(quiz, studentId).map(toSummary),
    reviewAvailable: review.available,
    reviewFrom: review.from,
  }
}

function toSheet(quiz: MockQuiz, attempt: MockAttempt): QuizAttemptSheet {
  return {
    attempt: toSummary(attempt),
    questions: quiz.questions.map(({ id, type, prompt, points, options }) => ({
      id,
      type,
      prompt,
      points,
      options: options.map((option) => ({ id: option.id, text: option.text })),
    })),
    answers: attempt.answers,
  }
}

function toReview(
  quiz: MockQuiz,
  activity: CourseActivity,
  attempt: MockAttempt,
): QuizAttemptReview {
  const student = mockUsers.find((user) => user.id === attempt.studentId)
  return {
    attempt: toSummary(attempt),
    studentName: student?.displayName ?? '',
    maxPoints: activity.maxPoints ?? 0,
    questions: quiz.questions.map((question) => {
      const selected = attempt.answers[question.id] ?? []
      return { ...question, selected, awarded: questionScore(question, selected) }
    }),
  }
}

function toSetup(quiz: MockQuiz, activity: CourseActivity): QuizSetup {
  const info = activity.quiz!
  return {
    activityId: activity.id,
    opensAt: info.opensAt,
    closesAt: activity.dueAt,
    timeLimitMinutes: info.timeLimitMinutes,
    attemptsAllowed: info.attemptsAllowed,
    grading: info.grading,
    reveal: info.reveal,
    questions: quiz.questions,
    maxPoints: activity.maxPoints ?? 0,
    attemptCount: quiz.attempts.length,
  }
}

// ---- the request bodies ----

function readSettings(body: Record<string, unknown>): QuizSettings | null {
  const { opensAt, closesAt, timeLimitMinutes, attemptsAllowed, grading, reveal } = body
  const instant = (value: unknown) => value === null || typeof value === 'string'
  return instant(opensAt) &&
    instant(closesAt) &&
    (timeLimitMinutes === null || typeof timeLimitMinutes === 'number') &&
    typeof attemptsAllowed === 'number' &&
    QUIZ_GRADINGS.includes(grading as never) &&
    QUIZ_REVEALS.includes(reveal as never)
    ? ({ opensAt, closesAt, timeLimitMinutes, attemptsAllowed, grading, reveal } as QuizSettings)
    : null
}

function readQuestions(value: unknown): QuizQuestionRequest[] | null {
  if (!Array.isArray(value)) return null
  const questions: QuizQuestionRequest[] = []
  for (const item of value as Record<string, unknown>[]) {
    const { type, prompt, points, options } = item ?? {}
    if (
      !QUESTION_TYPES.includes(type as QuestionType) ||
      typeof prompt !== 'string' ||
      typeof points !== 'number' ||
      !Array.isArray(options) ||
      !options.every(
        (option: Record<string, unknown>) =>
          typeof option?.text === 'string' && typeof option.correct === 'boolean',
      )
    )
      return null
    questions.push({
      type: type as QuestionType,
      prompt: prompt.trim(),
      points,
      options: (options as { text: string; correct: boolean }[]).map(({ text, correct }) => ({
        text: text.trim(),
        correct,
      })),
    })
  }
  return questions
}

// ---- access ----

/** The owner, the group and the quiz activity of an owner endpoint, or the error response. */
function ownerQuiz(request: Request, params: Record<string, unknown>) {
  const caller = access(request, params.groupId, true)
  if (caller instanceof Response) return caller
  const found = findActivity(caller.course, params.activityId)
  if (found === null || found.activity.kind !== 'quiz') return notFound()
  const quiz = quizOf(found.activity.id)
  closeExpired(quiz, found.activity, caller.group)
  return { ...caller, found, quiz }
}

/** A student of the group holding the quiz (visible to them), or the error response. */
function studentQuiz(request: Request, activityId: unknown) {
  const userId = readMockBearer(request.headers.get('Authorization'))
  const user = mockUsers.find((candidate) => candidate.id === userId)
  if (user === undefined) return problem(401, 'Unauthorized', 'Missing or expired token.')
  if (user.role !== 'student') return problem(403, 'Forbidden', 'Requires a student.')
  for (const group of mockGroups) {
    if (!group.members.some((member) => member.studentId === user.id)) continue
    const found = findActivity(courseOf(group.id), activityId)
    if (found === null) continue
    if (found.activity.kind !== 'quiz' || found.activity.hidden) return notFound()
    const quiz = quizOf(found.activity.id)
    closeExpired(quiz, found.activity, group)
    return { user, group, activity: found.activity, quiz }
  }
  return notFound()
}

const conflict = (code: string, detail: string) => problem(409, code, detail)

const COURSE = '/api/core/groups/:groupId/course/activities/:activityId/quiz'
const ME = '/api/core/me/quizzes/:activityId'

export const quizHandlers = [
  // ---- owner ----

  http.get(COURSE, async ({ request, params }) => {
    await delay(300)
    const caller = ownerQuiz(request, params)
    if (caller instanceof Response) return caller
    return HttpResponse.json(toSetup(caller.quiz, caller.found.activity))
  }),

  http.put(COURSE, async ({ request, params }) => {
    await delay(400)
    const caller = ownerQuiz(request, params)
    if (caller instanceof Response) return caller
    const { quiz, found } = caller
    const body = (await readJson(request)) ?? {}
    const settings = readSettings(body)
    const questions = body.questions === undefined ? undefined : readQuestions(body.questions)
    if (settings === null || questions === null) return invalid({ quiz: 'Invalid quiz.' })
    const errors: Errors<string> = { ...checkQuizSettings(settings) }
    if (questions !== undefined) {
      const checked = checkQuizQuestions(questions)
      errors.questions = checked.list
      for (const [index, items] of Object.entries(checked.items))
        for (const [field, message] of Object.entries(items))
          errors[`Questions[${index}].${field.charAt(0).toUpperCase()}${field.slice(1)}`] = message
    }
    if (hasErrors(errors)) return invalid(errors)
    if (questions !== undefined && quiz.attempts.length > 0)
      return conflict('Quiz.HasAttempts', 'Questions cannot change once the quiz has attempts.')

    if (questions !== undefined)
      quiz.questions = questions.map((question) => ({
        id: crypto.randomUUID(),
        ...question,
        options: question.options.map((option) => ({ id: crypto.randomUUID(), ...option })),
      }))
    const activity: CourseActivity = {
      ...found.activity,
      dueAt: settings.closesAt,
      maxPoints: quizMaxPoints(quiz.questions),
      quiz: {
        opensAt: settings.opensAt,
        timeLimitMinutes: settings.timeLimitMinutes,
        attemptsAllowed: settings.attemptsAllowed,
        grading: settings.grading,
        reveal: settings.reveal,
        questionCount: quiz.questions.length,
      },
      updatedAt: new Date().toISOString(),
    }
    found.section.activities[found.index] = activity
    const viewer = { userId: caller.user.id, groupId: caller.group.id, owner: true }
    return HttpResponse.json<QuizSaved>({
      activity: activityHooks.view.reduce((current, hook) => hook(current, viewer), activity),
      quiz: toSetup(quiz, activity),
    })
  }),

  http.get(`${COURSE}/results`, async ({ request, params }) => {
    await delay(300)
    const caller = ownerQuiz(request, params)
    if (caller instanceof Response) return caller
    const { quiz, group } = caller
    const activity = caller.found.activity
    const students = group.members
      .map(({ studentId }) => ({
        studentId,
        displayName: mockUsers.find((user) => user.id === studentId)?.displayName ?? studentId,
        score: scoreOf(quiz, activity, studentId),
        attempts: attemptsOf(quiz, studentId).map(toSummary),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pl'))
    return HttpResponse.json<QuizResults>({
      maxPoints: activity.maxPoints ?? 0,
      grading: activity.quiz!.grading,
      students,
    })
  }),

  http.get(`${COURSE}/attempts/:attemptId`, async ({ request, params }) => {
    await delay(300)
    const caller = ownerQuiz(request, params)
    if (caller instanceof Response) return caller
    const attempt = caller.quiz.attempts.find((item) => item.id === params.attemptId)
    if (attempt === undefined) return notFound()
    if (attempt.submittedAt === null)
      return conflict('Quiz.AttemptRunning', 'The attempt has not been submitted yet.')
    return HttpResponse.json(toReview(caller.quiz, caller.found.activity, attempt))
  }),

  // ---- the student's own ----

  http.get(ME, async ({ request, params }) => {
    await delay(250)
    const caller = studentQuiz(request, params.activityId)
    if (caller instanceof Response) return caller
    return HttpResponse.json(myQuiz(caller.quiz, caller.activity, caller.user.id))
  }),

  http.post(`${ME}/attempts`, async ({ request, params }) => {
    await delay(350)
    const caller = studentQuiz(request, params.activityId)
    if (caller instanceof Response) return caller
    const { quiz, activity, user } = caller
    const info = activity.quiz!
    const mine = attemptsOf(quiz, user.id)
    const now = Date.now()
    const state = startState({ ...info, closesAt: activity.dueAt }, mine.map(toSummary), now)
    switch (state.kind) {
      case 'running':
        return HttpResponse.json(
          toSheet(
            quiz,
            mine.find((item) => item.id === state.attempt.id)!,
          ),
        )
      case 'empty':
        return conflict('Quiz.NoQuestions', 'The quiz has no questions yet.')
      case 'notOpen':
        return conflict('Quiz.NotOpen', 'The quiz is not open yet.')
      case 'closed':
        return conflict('Quiz.Closed', 'The quiz is closed.')
      case 'noAttemptsLeft':
        return conflict('Quiz.NoAttemptsLeft', 'No attempts left.')
      case 'ready': {
        const startedAt = new Date(now).toISOString()
        const attempt: MockAttempt = {
          id: crypto.randomUUID(),
          studentId: user.id,
          number: mine.length + 1,
          startedAt,
          deadline: attemptDeadline(startedAt, info.timeLimitMinutes, activity.dueAt),
          submittedAt: null,
          points: null,
          timedOut: false,
          answers: {},
        }
        quiz.attempts.push(attempt)
        return HttpResponse.json(toSheet(quiz, attempt), { status: 201 })
      }
    }
  }),

  http.put(`${ME}/attempts/:attemptId/answers`, async ({ request, params }) => {
    await delay(200)
    const caller = studentQuiz(request, params.activityId)
    if (caller instanceof Response) return caller
    const attempt = caller.quiz.attempts.find(
      (item) => item.id === params.attemptId && item.studentId === caller.user.id,
    )
    if (attempt === undefined) return notFound()
    if (attempt.submittedAt !== null)
      return conflict('Quiz.AttemptFinished', 'The attempt is already submitted.')
    const answers = cleanAnswers(caller.quiz.questions, (await readJson(request))?.answers)
    if (answers === null) return invalid({ answers: 'Invalid answers.' })
    attempt.answers = answers
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${ME}/attempts/:attemptId/submit`, async ({ request, params }) => {
    await delay(400)
    const caller = studentQuiz(request, params.activityId)
    if (caller instanceof Response) return caller
    const { quiz, activity, group, user } = caller
    const attempt = quiz.attempts.find(
      (item) => item.id === params.attemptId && item.studentId === user.id,
    )
    if (attempt === undefined) return notFound()
    if (attempt.submittedAt !== null)
      return conflict('Quiz.AttemptFinished', 'The attempt is already submitted.')
    const answers = cleanAnswers(quiz.questions, (await readJson(request))?.answers)
    if (answers === null) return invalid({ answers: 'Invalid answers.' })
    attempt.answers = answers
    const now = Date.now()
    const late = attempt.deadline !== null && now > Date.parse(attempt.deadline)
    grade(quiz, activity, group, attempt, new Date(now).toISOString(), late)
    return HttpResponse.json(myQuiz(quiz, activity, user.id))
  }),

  http.get(`${ME}/attempts/:attemptId`, async ({ request, params }) => {
    await delay(250)
    const caller = studentQuiz(request, params.activityId)
    if (caller instanceof Response) return caller
    const { quiz, activity, user } = caller
    const attempt = quiz.attempts.find(
      (item) => item.id === params.attemptId && item.studentId === user.id,
    )
    if (attempt === undefined) return notFound()
    if (attempt.submittedAt === null)
      return conflict('Quiz.AttemptRunning', 'The attempt has not been submitted yet.')
    if (!reviewState(activity.quiz!.reveal, activity.dueAt, Date.now()).available)
      return problem(403, 'Quiz.ReviewNotAvailable', 'The review is not available.')
    return HttpResponse.json(toReview(quiz, activity, attempt))
  }),
]

// ---- per-caller fields on the course activity ----

function viewQuiz(activity: CourseActivity, viewer: ActivityViewer): CourseActivity {
  if (activity.kind !== 'quiz') return activity
  const group = mockGroups.find((item) => item.id === viewer.groupId)
  if (group === undefined) return activity
  const quiz = quizOf(activity.id)
  closeExpired(quiz, activity, group)
  if (viewer.owner) {
    const submitted = group.members.filter(({ studentId }) =>
      quiz.attempts.some((item) => item.studentId === studentId && item.submittedAt !== null),
    ).length
    return {
      ...activity,
      submissionCounts: { students: group.members.length, submitted, graded: submitted },
    }
  }
  const score = scoreOf(quiz, activity, viewer.userId)
  const last = attemptsOf(quiz, viewer.userId)
    .filter((item) => item.submittedAt !== null)
    .at(-1)
  return {
    ...activity,
    myResult: {
      status: score === null ? 'none' : 'graded',
      points: score,
      gradedAt: last?.submittedAt ?? null,
    },
  }
}

activityHooks.view.push(viewQuiz)

/**
 * A student's counted result in a quiz for the gradebook (mocks/grades.ts): the score by the
 * quiz's grading and the attempt it comes from (the best one, the earliest among equals, or the
 * last one), closing expired attempts first like every other read.
 */
export function quizStanding(
  activity: CourseActivity,
  group: MockGroup,
  studentId: string,
): { points: number | null; attemptId: string | null; submittedAt: string | null } {
  const quiz = quizOf(activity.id)
  closeExpired(quiz, activity, group)
  const done = attemptsOf(quiz, studentId).filter(
    (attempt) => attempt.submittedAt !== null && attempt.points !== null,
  )
  if (done.length === 0) return { points: null, attemptId: null, submittedAt: null }
  const counted =
    activity.quiz!.grading === 'last'
      ? done.at(-1)!
      : done.reduce((best, attempt) => (attempt.points! > best.points! ? attempt : best))
  return { points: counted.points, attemptId: counted.id, submittedAt: counted.submittedAt }
}

// ---- seed: a quiz in g-1 (Scrum w praktyce), open this week, taken by a few students ----

function seed() {
  const course = courseOf('g-1')
  const section = course.sections.find((item) => item.title === 'Scrum w praktyce')
  const group = mockGroups.find((item) => item.id === 'g-1')
  if (section === undefined || group === undefined) return

  const day = 86_400_000
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const at = (days: number, hours: number, minutes = 0) =>
    new Date(today.getTime() + days * day + (hours * 60 + minutes) * 60_000).toISOString()

  const question = (
    type: QuestionType,
    prompt: string,
    points: number,
    options: [string, boolean][],
  ): QuizQuestionKey => ({
    id: crypto.randomUUID(),
    type,
    prompt,
    points,
    options: options.map(([text, correct]) => ({ id: crypto.randomUUID(), text, correct })),
  })
  const questions = [
    question('single', 'Która historyjka użytkownika jest zapisana najlepiej?', 1, [
      [
        'Jako student chcę widzieć termin najbliższego spotkania na stronie kursu, żeby nie przegapić zajęć.',
        true,
      ],
      ['System ma pokazywać daty.', false],
      ['Dodać tabelę meetings w bazie danych.', false],
      ['Jako użytkownik chcę, żeby wszystko działało szybko.', false],
    ]),
    question('multiple', 'Które cechy dobrej historyjki opisuje skrót INVEST?', 2, [
      ['Niezależna (Independent)', true],
      ['Negocjowalna (Negotiable)', true],
      ['Natychmiastowa', false],
      ['Mała (Small)', true],
      ['Testowalna (Testable)', true],
      ['Ilustrowana', false],
    ]),
    question('single', 'Kto ustala kolejność elementów w backlogu produktu?', 1, [
      ['Scrum Master', false],
      ['Product Owner', true],
      ['Zespół deweloperski', false],
      ['Prowadzący zajęcia', false],
    ]),
    question('single', 'Co jest wynikiem planowania sprintu?', 1, [
      ['Notatki do wydania', false],
      ['Cel sprintu i backlog sprintu', true],
      ['Retrospektywa', false],
      ['Diagram klas', false],
    ]),
    question('multiple', 'Które z tych spotkań są wydarzeniami Scruma?', 2, [
      ['Sprint review', true],
      ['Retrospektywa sprintu', true],
      ['Daily Scrum', true],
      ['Code freeze', false],
      ['Demo dla zarządu', false],
    ]),
  ]

  const created = at(-8, 9)
  const activity: CourseActivity = {
    id: crypto.randomUUID(),
    sectionId: section.id,
    kind: 'quiz',
    title: 'Sprawdzian: historyjki i Scrum',
    summary:
      'Pięć pytań z wymagań i Scruma przed sprint review. Masz 15 minut i dwa podejścia; liczy się lepsze.',
    hidden: false,
    body: null,
    url: null,
    startsAt: null,
    endsAt: null,
    place: null,
    file: null,
    maxPoints: quizMaxPoints(questions),
    dueAt: at(9, 22, 59),
    lateAllowed: null,
    quiz: {
      opensAt: at(-7, 7),
      timeLimitMinutes: 15,
      attemptsAllowed: 2,
      grading: 'best',
      reveal: 'immediately',
      questionCount: questions.length,
    },
    myResult: null,
    submissionCounts: null,
    createdAt: created,
    updatedAt: created,
  }
  section.activities.splice(1, 0, activity)

  const quiz = quizOf(activity.id)
  quiz.questions = questions
  const pick = (index: number, ...options: number[]) => ({
    [questions[index]!.id]: options.map((option) => questions[index]!.options[option]!.id),
  })
  const all = {
    ...pick(0, 0),
    ...pick(1, 0, 1, 3, 4),
    ...pick(2, 1),
    ...pick(3, 1),
    ...pick(4, 0, 1, 2),
  }
  const taken: [string, number, number, QuizAnswers, number | null][] = [
    // student, day, start hour, answers, minutes taken (null: ran out of time)
    [
      'u-student2',
      -6,
      17,
      { ...pick(0, 1), ...pick(1, 0, 1, 2), ...pick(2, 1), ...pick(3, 1), ...pick(4, 0, 1) },
      11,
    ],
    ['u-student3', -5, 9, all, 8],
    ['u-student2', -3, 20, { ...all, ...pick(1, 0, 1, 3) }, 9],
    ['u-student4', -2, 12, { ...pick(0, 0), ...pick(1, 0, 4) }, null],
  ]
  for (const [studentId, days, hour, answers, minutes] of taken) {
    const startedAt = at(days, hour)
    const deadline = attemptDeadline(startedAt, 15, activity.dueAt)!
    const attempt: MockAttempt = {
      id: crypto.randomUUID(),
      studentId,
      number: attemptsOf(quiz, studentId).length + 1,
      startedAt,
      deadline,
      submittedAt: null,
      points: null,
      timedOut: false,
      answers,
    }
    quiz.attempts.push(attempt)
    grade(
      quiz,
      activity,
      group,
      attempt,
      minutes === null ? deadline : at(days, hour, minutes),
      minutes === null,
    )
  }
}

seed()
