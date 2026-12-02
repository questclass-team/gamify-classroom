import { useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import {
  QUESTION_TYPES,
  QUIZ_ATTEMPTS_MAX,
  QUIZ_GRADINGS,
  QUIZ_OPTION_MAX_LENGTH,
  QUIZ_OPTIONS_MAX,
  QUIZ_OPTIONS_MIN,
  QUIZ_PROMPT_MAX_LENGTH,
  QUIZ_QUESTIONS_MAX,
  QUIZ_REVEALS,
  QUIZ_TIME_LIMIT_MAX_MINUTES,
  saveQuiz,
  type QuestionType,
  type QuizGrading,
  type QuizReveal,
  type QuizSaved,
  type QuizSetup,
} from '../../../api/quizzes'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { SelectField, TextArea, TextField } from '../../../components/blask/Field'
import { AlertIcon, ChevronIcon, PlusIcon } from '../../../components/blask/icons'
import { plural } from '../../../format'
import type { Errors } from '../courseForm'
import { TrashIcon } from '../courseIcons'
import {
  GRADING_LABEL,
  QUESTION_TYPE_LABEL,
  REVEAL_LABEL,
  draftQuestions,
  emptyOption,
  emptyQuestion,
  setupToDraft,
  validateQuizDraft,
  withType,
  type QuestionDraft,
  type QuestionsErrors,
  type QuizDraft,
  type SettingsField,
} from './quizForm'
import { QuestionKeyList, QuizPanel } from './QuizParts'
import { formatPoints, quizMaxPoints } from './quizRules'

/**
 * The teacher's quiz editor, in place on the activity page: the window, the limits and the
 * rules, then the questions with their options and the correct ones marked. Once a student has
 * an attempt the questions are locked (the contract's 409) and only the settings can change.
 */
export function QuizEditor({
  groupId,
  setup,
  onCancel,
  onSaved,
}: {
  groupId: string
  setup: QuizSetup
  onCancel: () => void
  onSaved: (saved: QuizSaved) => void
}) {
  const locked = setup.attemptCount > 0
  const formRef = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState<QuizDraft>(() => {
    const start = setupToDraft(setup)
    return start.questions.length === 0 && !locked
      ? { ...start, questions: [emptyQuestion()] }
      : start
  })
  const [settingErrors, setSettingErrors] = useState<Errors<SettingsField>>({})
  const [questionErrors, setQuestionErrors] = useState<QuestionsErrors>({ items: {} })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (change: Partial<QuizDraft>) => setDraft((current) => ({ ...current, ...change }))
  const setQuestion = (index: number, change: (question: QuestionDraft) => QuestionDraft) =>
    setDraft((current) => ({
      ...current,
      questions: current.questions.map((question, i) =>
        i === index ? change(question) : question,
      ),
    }))
  const moveQuestion = (index: number, by: -1 | 1) =>
    setDraft((current) => {
      const questions = [...current.questions]
      const [moved] = questions.splice(index, 1)
      questions.splice(index + by, 0, moved!)
      return { ...current, questions }
    })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateQuizDraft(draft, !locked)
    if (!result.valid) {
      setSettingErrors(result.settings)
      setQuestionErrors(result.questions)
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')
          ?.focus(),
      )
      return
    }
    setSettingErrors({})
    setQuestionErrors({ items: {} })
    setSaving(true)
    setError(null)
    try {
      onSaved(await saveQuiz(groupId, setup.activityId, result.request))
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 409
          ? 'Ktoś zaczął już rozwiązywać ten test, więc pytań nie można zmienić. Odśwież stronę; ustawienia nadal możesz zmienić.'
          : apiErrorMessage(caught, {
              400: 'Serwer odrzucił test. Sprawdź pola formularza.',
              404: 'Tego testu już nie ma w kursie.',
            }),
      )
      setSaving(false)
    }
  }

  const total = locked
    ? setup.maxPoints
    : quizMaxPoints(
        draftQuestions(draft).map((question) => ({
          points: Number.isFinite(question.points) ? question.points : 0,
        })),
      )

  return (
    <form
      ref={formRef}
      noValidate
      aria-labelledby="blask-quiz-edit-title"
      className="grid gap-5"
      onSubmit={(event) => void submit(event)}
    >
      <h3 id="blask-quiz-edit-title" className="sr-only">
        Edycja testu
      </h3>
      <QuizPanel id="blask-quiz-settings" title="Termin i zasady">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Otwarcie (opcjonalnie)"
            hint="Puste: test jest otwarty od razu."
            type="datetime-local"
            value={draft.opensAt}
            error={settingErrors.opensAt ?? null}
            onChange={(event) => set({ opensAt: event.target.value })}
          />
          <TextField
            label="Zamknięcie (opcjonalnie)"
            hint="Pokazuje się w Harmonogramie. Puste: bez terminu."
            type="datetime-local"
            value={draft.closesAt}
            error={settingErrors.closesAt ?? null}
            onChange={(event) => set({ closesAt: event.target.value })}
          />
          <TextField
            label="Limit czasu w minutach (opcjonalnie)"
            hint={`Od 1 do ${QUIZ_TIME_LIMIT_MAX_MINUTES}. Puste: bez limitu. Zamknięcie testu też kończy podejście.`}
            type="number"
            inputMode="numeric"
            min={1}
            max={QUIZ_TIME_LIMIT_MAX_MINUTES}
            value={draft.timeLimit}
            error={settingErrors.timeLimitMinutes ?? null}
            onChange={(event) => set({ timeLimit: event.target.value })}
          />
          <TextField
            label="Liczba podejść"
            hint={`Od 1 do ${QUIZ_ATTEMPTS_MAX}.`}
            type="number"
            inputMode="numeric"
            min={1}
            max={QUIZ_ATTEMPTS_MAX}
            value={draft.attempts}
            error={settingErrors.attemptsAllowed ?? null}
            onChange={(event) => set({ attempts: event.target.value })}
          />
          <SelectField
            label="Które podejście się liczy"
            value={draft.grading}
            error={settingErrors.grading ?? null}
            onChange={(event) => set({ grading: event.target.value as QuizGrading })}
          >
            {QUIZ_GRADINGS.map((grading) => (
              <option key={grading} value={grading}>
                {GRADING_LABEL[grading]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Kiedy student widzi odpowiedzi"
            hint="Wynik widzi zawsze od razu po oddaniu."
            value={draft.reveal}
            error={settingErrors.reveal ?? null}
            onChange={(event) => set({ reveal: event.target.value as QuizReveal })}
          >
            {QUIZ_REVEALS.map((reveal) => (
              <option key={reveal} value={reveal}>
                {REVEAL_LABEL[reveal]}
              </option>
            ))}
          </SelectField>
        </div>
      </QuizPanel>

      <QuizPanel id="blask-quiz-questions" title="Pytania">
        {locked ? (
          <div className="grid gap-5">
            <BlaskNotice tone="info" announce={false}>
              Studenci rozwiązywali już ten test (
              {plural(
                setup.attemptCount,
                '1 podejście',
                `${setup.attemptCount} podejścia`,
                `${setup.attemptCount} podejść`,
              )}
              ), więc pytań i punktów nie można zmienić; wyniki zostają porównywalne. Termin, limity
              i zasady możesz zmieniać.
            </BlaskNotice>
            <QuestionKeyList questions={setup.questions} />
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-sm text-blask-graphite">
              Jednokrotny wybór: punkty za jedną poprawną odpowiedź. Wielokrotny wybór: punkty
              proporcjonalnie do trafionych odpowiedzi, każda błędnie zaznaczona odejmuje tyle samo;
              nigdy poniżej zera. Studenci dostają pytania bez zaznaczonych odpowiedzi, a test
              ocenia serwer.
            </p>
            {questionErrors.list !== undefined && (
              <BlaskNotice tone="error">{questionErrors.list}</BlaskNotice>
            )}
            <ol className="grid gap-4">
              {draft.questions.map((question, index) => (
                <QuestionCard
                  key={question.key}
                  question={question}
                  index={index}
                  count={draft.questions.length}
                  errors={questionErrors.items[index] ?? {}}
                  onChange={(change) => setQuestion(index, change)}
                  onMove={(by) => moveQuestion(index, by)}
                  onRemove={() =>
                    setDraft((current) => ({
                      ...current,
                      questions: current.questions.filter((_, i) => i !== index),
                    }))
                  }
                />
              ))}
            </ol>
            {draft.questions.length === 0 && (
              <p className="text-[0.9375rem] text-blask-graphite">
                Test bez pytań zapiszesz, ale studenci nie rozpoczną go, dopóki ich nie dodasz.
              </p>
            )}
            {draft.questions.length < QUIZ_QUESTIONS_MAX && (
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPES.map((type) => (
                  <Button
                    key={type}
                    variant="outline"
                    size="sm"
                    onClick={() => set({ questions: [...draft.questions, emptyQuestion(type)] })}
                  >
                    <PlusIcon />
                    {QUESTION_TYPE_LABEL[type]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </QuizPanel>

      <div className="blask-panel flex flex-wrap items-center justify-end gap-3 p-4 sm:px-6">
        <p className="mr-auto text-sm text-blask-graphite">
          <span className="blask-num font-semibold text-blask-ink">
            {plural(
              draft.questions.length,
              '1 pytanie',
              `${draft.questions.length} pytania`,
              `${draft.questions.length} pytań`,
            )}
            , razem {formatPoints(total)} pkt
          </span>
        </p>
        {error !== null && (
          <div className="basis-full">
            <BlaskNotice tone="error">{error}</BlaskNotice>
          </div>
        )}
        <Button variant="quiet" disabled={saving} onClick={onCancel}>
          Anuluj
        </Button>
        <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
          Zapisz test
        </Button>
      </div>
    </form>
  )
}

function QuestionCard({
  question,
  index,
  count,
  errors,
  onChange,
  onMove,
  onRemove,
}: {
  question: QuestionDraft
  index: number
  count: number
  errors: Errors<'prompt' | 'points' | 'options' | 'correct'>
  onChange: (change: (question: QuestionDraft) => QuestionDraft) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const number = index + 1
  const multiple = question.type === 'multiple'
  const optionsError = errors.options ?? errors.correct
  const setOption = (key: string, change: Partial<QuestionDraft['options'][number]>) =>
    onChange((current) => ({
      ...current,
      options: current.options.map((option) =>
        option.key === key
          ? { ...option, ...change }
          : // Single choice: marking one unmarks the others.
            change.correct === true && current.type === 'single'
            ? { ...option, correct: false }
            : option,
      ),
    }))

  return (
    <li className="blask-quiz-edit-q">
      <div className="flex flex-wrap items-center gap-2">
        <h4 id={`blask-qe-${question.key}`} className="blask-quiz-q__title mr-auto">
          Pytanie {number}
        </h4>
        <button
          type="button"
          className="blask-icon-btn size-9"
          aria-label={`Przesuń wyżej: pytanie ${number}`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <ChevronIcon className="size-4 rotate-180" />
        </button>
        <button
          type="button"
          className="blask-icon-btn size-9"
          aria-label={`Przesuń niżej: pytanie ${number}`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <ChevronIcon className="size-4" />
        </button>
        <button
          type="button"
          className="blask-icon-btn size-9 hover:text-blask-raspberry"
          aria-label={`Usuń pytanie ${number}`}
          onClick={onRemove}
        >
          <TrashIcon />
        </button>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <SelectField
          label="Rodzaj"
          value={question.type}
          onChange={(event) =>
            onChange((current) => withType(current, event.target.value as QuestionType))
          }
        >
          {QUESTION_TYPES.map((type) => (
            <option key={type} value={type}>
              {QUESTION_TYPE_LABEL[type]}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Punkty"
          type="number"
          inputMode="decimal"
          min={0.5}
          step={0.5}
          value={question.points}
          error={errors.points ?? null}
          onChange={(event) => {
            const points = event.target.value
            onChange((current) => ({ ...current, points }))
          }}
        />
        <TextArea
          label="Treść pytania"
          rows={2}
          className="sm:col-span-2"
          value={question.prompt}
          counter={{ length: question.prompt.trim().length, max: QUIZ_PROMPT_MAX_LENGTH }}
          error={errors.prompt ?? null}
          onChange={(event) => {
            const prompt = event.target.value
            onChange((current) => ({ ...current, prompt }))
          }}
        />
      </div>
      <fieldset
        className="mt-4 grid gap-2"
        aria-describedby={optionsError !== undefined ? `blask-qe-${question.key}-error` : undefined}
      >
        <legend className="blask-label mb-1">
          Odpowiedzi{' '}
          <span className="font-normal text-blask-graphite">
            ({multiple ? 'zaznacz wszystkie poprawne' : 'zaznacz jedną poprawną'})
          </span>
        </legend>
        {question.options.map((option, optionIndex) => (
          <div key={option.key} className="blask-quiz-edit-option">
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={`correct-${question.key}`}
              className="blask-check"
              checked={option.correct}
              aria-label={`Pytanie ${number}, odpowiedź ${optionIndex + 1} jest poprawna`}
              data-invalid={errors.correct !== undefined || undefined}
              onChange={(event) => setOption(option.key, { correct: event.target.checked })}
            />
            <TextField
              label={`Pytanie ${number}, odpowiedź ${optionIndex + 1}`}
              labelHidden
              className="min-w-0 flex-1"
              value={option.text}
              maxLength={QUIZ_OPTION_MAX_LENGTH}
              aria-invalid={
                errors.options !== undefined && option.text.trim() === '' ? true : undefined
              }
              onChange={(event) => setOption(option.key, { text: event.target.value })}
            />
            <button
              type="button"
              className="blask-icon-btn size-9 hover:text-blask-raspberry"
              aria-label={`Usuń odpowiedź ${optionIndex + 1} z pytania ${number}`}
              disabled={question.options.length <= QUIZ_OPTIONS_MIN}
              onClick={() =>
                onChange((current) => ({
                  ...current,
                  options: current.options.filter((item) => item.key !== option.key),
                }))
              }
            >
              <TrashIcon />
            </button>
          </div>
        ))}
        {optionsError !== undefined && (
          <p id={`blask-qe-${question.key}-error`} className="blask-field-error">
            <AlertIcon className="mt-0.5 size-3.5" />
            {optionsError}
          </p>
        )}
        {question.options.length < QUIZ_OPTIONS_MAX && (
          <div>
            <Button
              variant="quiet"
              size="sm"
              onClick={() =>
                onChange((current) => ({
                  ...current,
                  options: [...current.options, emptyOption()],
                }))
              }
            >
              <PlusIcon />
              Dodaj odpowiedź
            </Button>
          </div>
        )}
      </fieldset>
    </li>
  )
}
