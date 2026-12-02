import { describe, expect, it } from 'vitest'
import type { QuizAttemptSummary, QuizQuestionRequest, QuizSettings } from '../../../api/quizzes'
import { checkQuizQuestion, checkQuizSettings, cleanAnswers } from './quizForm'
import {
  attemptDeadline,
  attemptScore,
  countedScore,
  questionScore,
  reviewState,
  rewardDelta,
  startState,
  type ScoredQuestion,
} from './quizRules'

const single: ScoredQuestion = {
  id: 'q1',
  type: 'single',
  points: 1,
  options: [
    { id: 'a', correct: false },
    { id: 'b', correct: true },
    { id: 'c', correct: false },
  ],
}

// Three correct options out of five, worth 2 points.
const multiple: ScoredQuestion = {
  id: 'q2',
  type: 'multiple',
  points: 2,
  options: [
    { id: 'a', correct: true },
    { id: 'b', correct: true },
    { id: 'c', correct: true },
    { id: 'd', correct: false },
    { id: 'e', correct: false },
  ],
}

function attempt(
  number: number,
  points: number | null,
  extra: Partial<QuizAttemptSummary> = {},
): QuizAttemptSummary {
  return {
    id: `t${number}`,
    number,
    startedAt: '2026-12-01T10:00:00Z',
    deadline: null,
    submittedAt: points === null ? null : '2026-12-01T10:10:00Z',
    points,
    timedOut: false,
    ...extra,
  }
}

describe('questionScore', () => {
  it('gives single choice all or nothing', () => {
    expect(questionScore(single, ['b'])).toBe(1)
    expect(questionScore(single, ['a'])).toBe(0)
    expect(questionScore(single, [])).toBe(0)
    // A forged request with two picks never scores, even with the right one among them.
    expect(questionScore(single, ['a', 'b'])).toBe(0)
  })

  it('gives multiple choice a share per right pick, a wrong pick cancelling one, never below 0', () => {
    expect(questionScore(multiple, ['a', 'b', 'c'])).toBe(2)
    expect(questionScore(multiple, ['a', 'b'])).toBe(1.33)
    expect(questionScore(multiple, ['a', 'b', 'c', 'd'])).toBe(1.33)
    expect(questionScore(multiple, ['a', 'b', 'c', 'd', 'e'])).toBe(0.67)
    expect(questionScore(multiple, ['a', 'd', 'e'])).toBe(0)
    expect(questionScore(multiple, ['a', 'a', 'x'])).toBe(0.67)
  })

  it('adds the questions of an attempt, unanswered ones as 0', () => {
    expect(attemptScore([single, multiple], { q1: ['b'], q2: ['a'] })).toEqual({
      total: 1.67,
      byQuestion: { q1: 1, q2: 0.67 },
    })
  })
})

describe('countedScore', () => {
  const attempts = [attempt(1, 3), attempt(2, 6.5), attempt(3, 4), attempt(4, null)]

  it('takes the best or the last submitted attempt, ignoring a running one', () => {
    expect(countedScore('best', attempts)).toBe(6.5)
    expect(countedScore('last', attempts)).toBe(4)
  })

  it('is null before the first submitted attempt', () => {
    expect(countedScore('best', [attempt(1, null)])).toBeNull()
  })
})

describe('attemptDeadline', () => {
  it('ends at the time limit or at the closing, whichever comes first', () => {
    const start = '2026-12-01T10:00:00.000Z'
    expect(attemptDeadline(start, 15, null)).toBe('2026-12-01T10:15:00.000Z')
    expect(attemptDeadline(start, 15, '2026-12-01T10:05:00.000Z')).toBe('2026-12-01T10:05:00.000Z')
    expect(attemptDeadline(start, null, '2026-12-02T00:00:00.000Z')).toBe(
      '2026-12-02T00:00:00.000Z',
    )
    expect(attemptDeadline(start, null, null)).toBeNull()
  })
})

describe('startState', () => {
  const window = {
    opensAt: '2026-12-01T08:00:00Z',
    closesAt: '2026-12-10T22:00:00Z',
    attemptsAllowed: 2,
    questionCount: 5,
  }
  const at = (iso: string) => Date.parse(iso)

  it('lets a student start inside the window while attempts are left', () => {
    expect(startState(window, [attempt(1, 3)], at('2026-12-05T12:00:00Z'))).toEqual({
      kind: 'ready',
      attemptsLeft: 1,
    })
  })

  it('refuses before the opening, from the closing, and without questions', () => {
    expect(startState(window, [], at('2026-12-01T07:59:00Z')).kind).toBe('notOpen')
    expect(startState(window, [], at('2026-12-10T22:00:00Z')).kind).toBe('closed')
    expect(startState({ ...window, questionCount: 0 }, [], at('2026-12-05T12:00:00Z')).kind).toBe(
      'empty',
    )
  })

  it('counts every attempt against the limit, a timed-out one too', () => {
    const used = [attempt(1, 3), attempt(2, 0, { timedOut: true })]
    expect(startState(window, used, at('2026-12-05T12:00:00Z')).kind).toBe('noAttemptsLeft')
  })

  it('resumes a running attempt until its deadline instead of starting another', () => {
    const running = attempt(2, null, { deadline: '2026-12-05T12:15:00Z' })
    expect(startState(window, [attempt(1, 3), running], at('2026-12-05T12:10:00Z'))).toEqual({
      kind: 'running',
      attempt: running,
    })
    // Past its deadline it is no longer resumable (the server closes it on the next read).
    expect(startState(window, [attempt(1, 3), running], at('2026-12-05T12:16:00Z')).kind).toBe(
      'noAttemptsLeft',
    )
  })
})

describe('reviewState', () => {
  const closes = '2026-12-10T22:00:00Z'

  it('opens the review right away, after the closing, or never', () => {
    const before = Date.parse('2026-12-05T12:00:00Z')
    const after = Date.parse('2026-12-11T00:00:00Z')
    expect(reviewState('immediately', null, before)).toEqual({ available: true, from: null })
    expect(reviewState('afterClose', closes, before)).toEqual({ available: false, from: closes })
    expect(reviewState('afterClose', closes, after)).toEqual({ available: true, from: null })
    expect(reviewState('never', closes, after)).toEqual({ available: false, from: null })
  })
})

describe('rewardDelta', () => {
  it('sends only the whole points the score gained, never taking any back', () => {
    expect(rewardDelta(3.83, 0)).toBe(4)
    expect(rewardDelta(6.5, 4)).toBe(3)
    expect(rewardDelta(2, 7)).toBe(0)
    expect(rewardDelta(null, 0)).toBe(0)
  })
})

describe('checkQuizQuestion', () => {
  const question = (change: Partial<QuizQuestionRequest>): QuizQuestionRequest => ({
    type: 'single',
    prompt: 'Pytanie',
    points: 1,
    options: [
      { text: 'Tak', correct: true },
      { text: 'Nie', correct: false },
    ],
    ...change,
  })

  it('needs exactly one correct option for single choice and at least one for multiple', () => {
    const both = [
      { text: 'Tak', correct: true },
      { text: 'Nie', correct: true },
    ]
    expect(checkQuizQuestion(question({}))).toEqual({})
    expect(checkQuizQuestion(question({ options: both })).correct).toBeDefined()
    expect(checkQuizQuestion(question({ type: 'multiple', options: both }))).toEqual({})
    expect(
      checkQuizQuestion(
        question({
          type: 'multiple',
          options: both.map((option) => ({ ...option, correct: false })),
        }),
      ).correct,
    ).toBeDefined()
  })

  it('takes points in halves from 0.5 to 100 and 2 to 10 filled options', () => {
    expect(checkQuizQuestion(question({ points: 2.5 })).points).toBeUndefined()
    expect(checkQuizQuestion(question({ points: 0.3 })).points).toBeDefined()
    expect(checkQuizQuestion(question({ points: 0 })).points).toBeDefined()
    expect(checkQuizQuestion(question({ points: Number.NaN })).points).toBeDefined()
    expect(
      checkQuizQuestion(question({ options: [{ text: 'Tak', correct: true }] })).options,
    ).toBeDefined()
    expect(
      checkQuizQuestion(
        question({
          options: [
            { text: 'Tak', correct: true },
            { text: '', correct: false },
          ],
        }),
      ).options,
    ).toBeDefined()
  })
})

describe('checkQuizSettings', () => {
  const settings: QuizSettings = {
    opensAt: '2026-12-01T08:00:00.000Z',
    closesAt: '2026-12-10T22:00:00.000Z',
    timeLimitMinutes: 15,
    attemptsAllowed: 2,
    grading: 'best',
    reveal: 'afterClose',
  }

  it('accepts a full setup', () => {
    expect(checkQuizSettings(settings)).toEqual({})
  })

  it('wants the closing after the opening and a closing for answers shown after it', () => {
    expect(checkQuizSettings({ ...settings, closesAt: settings.opensAt }).closesAt).toBeDefined()
    expect(checkQuizSettings({ ...settings, closesAt: null }).reveal).toBeDefined()
    expect(checkQuizSettings({ ...settings, closesAt: null, reveal: 'never' })).toEqual({})
  })

  it('takes whole minutes and attempts within the limits', () => {
    expect(checkQuizSettings({ ...settings, timeLimitMinutes: 0 }).timeLimitMinutes).toBeDefined()
    expect(checkQuizSettings({ ...settings, timeLimitMinutes: 1.5 }).timeLimitMinutes).toBeDefined()
    expect(checkQuizSettings({ ...settings, timeLimitMinutes: null })).toEqual({})
    expect(checkQuizSettings({ ...settings, attemptsAllowed: 0 }).attemptsAllowed).toBeDefined()
    expect(checkQuizSettings({ ...settings, attemptsAllowed: 11 }).attemptsAllowed).toBeDefined()
  })
})

describe('cleanAnswers', () => {
  const questions = [
    { id: 'q1', type: 'single' as const, options: [{ id: 'a' }, { id: 'b' }] },
    { id: 'q2', type: 'multiple' as const, options: [{ id: 'c' }, { id: 'd' }] },
  ]

  it('keeps known picks once each', () => {
    expect(cleanAnswers(questions, { q1: ['b'], q2: ['c', 'd', 'c'] })).toEqual({
      q1: ['b'],
      q2: ['c', 'd'],
    })
  })

  it('rejects unknown questions and options, and two picks on single choice', () => {
    expect(cleanAnswers(questions, { q9: ['a'] })).toBeNull()
    expect(cleanAnswers(questions, { q1: ['c'] })).toBeNull()
    expect(cleanAnswers(questions, { q1: ['a', 'b'] })).toBeNull()
    expect(cleanAnswers(questions, ['a'])).toBeNull()
  })
})
