import {
  QUIZ_ATTEMPTS_MAX,
  QUIZ_GRADINGS,
  QUIZ_OPTION_MAX_LENGTH,
  QUIZ_OPTIONS_MAX,
  QUIZ_OPTIONS_MIN,
  QUIZ_POINTS_MAX,
  QUIZ_POINTS_MIN,
  QUIZ_PROMPT_MAX_LENGTH,
  QUIZ_QUESTIONS_MAX,
  QUIZ_REVEALS,
  QUIZ_TIME_LIMIT_MAX_MINUTES,
  type QuestionType,
  type QuizAnswers,
  type QuizGrading,
  type QuizQuestionRequest,
  type QuizRequest,
  type QuizReveal,
  type QuizSettings,
  type QuizSetup,
} from '../../../api/quizzes'
import { hasErrors, isoToLocal, localToIso, type Errors } from '../courseForm'

/**
 * The quiz editor's rules: the editor checks its draft with them and the MSW handlers check the
 * request the same way (keys there become PascalCase: `ClosesAt`, `Questions[0].Options`).
 */

export type SettingsField =
  'opensAt' | 'closesAt' | 'timeLimitMinutes' | 'attemptsAllowed' | 'grading' | 'reveal'

export type QuestionField = 'prompt' | 'points' | 'options' | 'correct'

export interface QuestionsErrors {
  /** About the list as a whole (too many questions). */
  list?: string
  /** By question index. */
  items: Record<number, Errors<QuestionField>>
}

function isInstant(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))
}

export function checkQuizSettings(settings: QuizSettings): Errors<SettingsField> {
  const errors: Errors<SettingsField> = {}
  const { opensAt, closesAt, timeLimitMinutes, attemptsAllowed, grading, reveal } = settings
  if (opensAt !== null && !isInstant(opensAt)) errors.opensAt = 'Podaj poprawny początek.'
  if (closesAt !== null && !isInstant(closesAt)) errors.closesAt = 'Podaj poprawne zamknięcie.'
  else if (
    closesAt !== null &&
    opensAt !== null &&
    errors.opensAt === undefined &&
    Date.parse(closesAt) <= Date.parse(opensAt)
  )
    errors.closesAt = 'Zamknięcie musi być po otwarciu.'
  if (
    timeLimitMinutes !== null &&
    (!Number.isInteger(timeLimitMinutes) ||
      timeLimitMinutes < 1 ||
      timeLimitMinutes > QUIZ_TIME_LIMIT_MAX_MINUTES)
  )
    errors.timeLimitMinutes = `Limit czasu to od 1 do ${QUIZ_TIME_LIMIT_MAX_MINUTES} minut albo bez limitu.`
  if (
    !Number.isInteger(attemptsAllowed) ||
    attemptsAllowed < 1 ||
    attemptsAllowed > QUIZ_ATTEMPTS_MAX
  )
    errors.attemptsAllowed = `Liczba podejść to od 1 do ${QUIZ_ATTEMPTS_MAX}.`
  if (!QUIZ_GRADINGS.includes(grading)) errors.grading = 'Wybierz, które podejście się liczy.'
  if (!QUIZ_REVEALS.includes(reveal)) errors.reveal = 'Wybierz, kiedy pokazać odpowiedzi.'
  else if (reveal === 'afterClose' && closesAt === null)
    errors.reveal = 'Odpowiedzi po zamknięciu wymagają daty zamknięcia testu.'
  return errors
}

export function checkQuizQuestion(question: QuizQuestionRequest): Errors<QuestionField> {
  const errors: Errors<QuestionField> = {}
  const prompt = question.prompt
  if (prompt === '') errors.prompt = 'Wpisz treść pytania.'
  else if (prompt.length > QUIZ_PROMPT_MAX_LENGTH)
    errors.prompt = `Treść może mieć najwyżej ${QUIZ_PROMPT_MAX_LENGTH.toLocaleString('pl-PL')} znaków.`
  if (
    !Number.isInteger(question.points * 2) ||
    question.points < QUIZ_POINTS_MIN ||
    question.points > QUIZ_POINTS_MAX
  )
    errors.points = `Od ${QUIZ_POINTS_MIN.toLocaleString('pl-PL')} do ${QUIZ_POINTS_MAX} pkt, co pół punktu.`
  const { options } = question
  if (options.length < QUIZ_OPTIONS_MIN || options.length > QUIZ_OPTIONS_MAX)
    errors.options = `Pytanie ma od ${QUIZ_OPTIONS_MIN} do ${QUIZ_OPTIONS_MAX} odpowiedzi.`
  else if (options.some((option) => option.text === ''))
    errors.options = 'Uzupełnij treść każdej odpowiedzi albo ją usuń.'
  else if (options.some((option) => option.text.length > QUIZ_OPTION_MAX_LENGTH))
    errors.options = `Odpowiedź może mieć najwyżej ${QUIZ_OPTION_MAX_LENGTH} znaków.`
  const correct = options.filter((option) => option.correct).length
  if (question.type === 'single' && correct !== 1)
    errors.correct = 'Zaznacz jedną poprawną odpowiedź.'
  else if (question.type === 'multiple' && correct === 0)
    errors.correct = 'Zaznacz co najmniej jedną poprawną odpowiedź.'
  return errors
}

export function checkQuizQuestions(questions: QuizQuestionRequest[]): QuestionsErrors {
  const result: QuestionsErrors = { items: {} }
  if (questions.length > QUIZ_QUESTIONS_MAX)
    result.list = `Test może mieć najwyżej ${QUIZ_QUESTIONS_MAX} pytań.`
  questions.forEach((question, index) => {
    const errors = checkQuizQuestion(question)
    if (hasErrors(errors)) result.items[index] = errors
  })
  return result
}

export function hasQuestionErrors(errors: QuestionsErrors): boolean {
  return errors.list !== undefined || Object.keys(errors.items).length > 0
}

/**
 * The answers of an attempt, checked against its questions: known question and option ids only,
 * each option once, at most one for single choice. Null when anything is off.
 */
export function cleanAnswers(
  questions: readonly { id: string; type: QuestionType; options: { id: string }[] }[],
  answers: unknown,
): QuizAnswers | null {
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) return null
  const clean: QuizAnswers = {}
  for (const [questionId, picked] of Object.entries(answers)) {
    const question = questions.find((item) => item.id === questionId)
    if (question === undefined || !Array.isArray(picked)) return null
    const ids = [...new Set(picked)]
    if (!ids.every((id) => question.options.some((option) => option.id === id))) return null
    if (question.type === 'single' && ids.length > 1) return null
    clean[questionId] = ids as string[]
  }
  return clean
}

// ---- the editor's draft ----

export interface OptionDraft {
  key: string
  text: string
  correct: boolean
}

export interface QuestionDraft {
  key: string
  type: QuestionType
  prompt: string
  /** The number field's text. */
  points: string
  options: OptionDraft[]
}

export interface QuizDraft {
  /** datetime-local values, '' = not set. */
  opensAt: string
  closesAt: string
  /** The number fields' text, '' = no limit. */
  timeLimit: string
  attempts: string
  grading: QuizGrading
  reveal: QuizReveal
  questions: QuestionDraft[]
}

let keySeed = 0
/** A key for a new row of the editor (React keys only; the server assigns the ids). */
export function draftKey(): string {
  keySeed += 1
  return `draft-${keySeed}`
}

export function emptyOption(): OptionDraft {
  return { key: draftKey(), text: '', correct: false }
}

export function emptyQuestion(type: QuestionType = 'single'): QuestionDraft {
  return {
    key: draftKey(),
    type,
    prompt: '',
    points: '1',
    options: [emptyOption(), emptyOption(), emptyOption()],
  }
}

/** Switching the type keeps the options; single choice keeps only the first correct one. */
export function withType(question: QuestionDraft, type: QuestionType): QuestionDraft {
  if (type === 'multiple') return { ...question, type }
  const first = question.options.findIndex((option) => option.correct)
  return {
    ...question,
    type,
    options: question.options.map((option, index) => ({ ...option, correct: index === first })),
  }
}

export function setupToDraft(setup: QuizSetup): QuizDraft {
  return {
    opensAt: isoToLocal(setup.opensAt),
    closesAt: isoToLocal(setup.closesAt),
    timeLimit: setup.timeLimitMinutes === null ? '' : String(setup.timeLimitMinutes),
    attempts: String(setup.attemptsAllowed),
    grading: setup.grading,
    reveal: setup.reveal,
    questions: setup.questions.map((question) => ({
      key: question.id,
      type: question.type,
      prompt: question.prompt,
      points: String(question.points),
      options: question.options.map((option) => ({
        key: option.id,
        text: option.text,
        correct: option.correct,
      })),
    })),
  }
}

/** A number field's text as a number (comma decimals too); NaN when it is not one. */
function readNumber(text: string): number {
  const value = text.trim().replace(',', '.')
  return value === '' ? Number.NaN : Number(value)
}

export function draftSettings(draft: QuizDraft): QuizSettings {
  return {
    opensAt: localToIso(draft.opensAt),
    closesAt: localToIso(draft.closesAt),
    timeLimitMinutes: draft.timeLimit.trim() === '' ? null : readNumber(draft.timeLimit),
    attemptsAllowed: readNumber(draft.attempts),
    grading: draft.grading,
    reveal: draft.reveal,
  }
}

export function draftQuestions(draft: QuizDraft): QuizQuestionRequest[] {
  return draft.questions.map((question) => ({
    type: question.type,
    prompt: question.prompt.trim(),
    points: readNumber(question.points),
    options: question.options.map((option) => ({
      text: option.text.trim(),
      correct: option.correct,
    })),
  }))
}

export type QuizValidation =
  | { valid: true; request: QuizRequest }
  | { valid: false; settings: Errors<SettingsField>; questions: QuestionsErrors }

/** Checks the draft; `withQuestions` false (questions locked) sends the settings only. */
export function validateQuizDraft(draft: QuizDraft, withQuestions: boolean): QuizValidation {
  const settings = draftSettings(draft)
  // A date field the browser could not read (half typed) is not the same as an empty one.
  const settingErrors = checkQuizSettings(settings)
  if (draft.opensAt !== '' && settings.opensAt === null)
    settingErrors.opensAt = 'Podaj poprawny początek.'
  if (draft.closesAt !== '' && settings.closesAt === null)
    settingErrors.closesAt = 'Podaj poprawne zamknięcie.'
  const questions = withQuestions ? draftQuestions(draft) : []
  const questionErrors = withQuestions ? checkQuizQuestions(questions) : { items: {} }
  if (hasErrors(settingErrors) || hasQuestionErrors(questionErrors))
    return { valid: false, settings: settingErrors, questions: questionErrors }
  return {
    valid: true,
    request: withQuestions ? { ...settings, questions } : settings,
  }
}

/** Moodle's "Metoda oceniania". */
export const GRADING_LABEL: Record<QuizGrading, string> = {
  best: 'Najwyższa ocena',
  last: 'Ostatnia próba',
}

/** When a student may open the review of a submitted attempt. */
export const REVEAL_LABEL: Record<QuizReveal, string> = {
  immediately: 'Od razu po przesłaniu próby',
  afterClose: 'Po zamknięciu testu',
  never: 'Nigdy (tylko ocena)',
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  single: 'Jednokrotny wybór',
  multiple: 'Wielokrotny wybór',
}
