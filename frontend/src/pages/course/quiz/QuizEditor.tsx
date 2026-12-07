import { useId, useRef, useState, type FormEvent } from 'react'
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
import { AlertIcon, ChevronIcon, PenIcon, PlusIcon } from '../../../components/blask/icons'
import { plural } from '../../../format'
import type { Errors } from '../courseForm'
import { TrashIcon } from '../courseIcons'
import { MoodleBox } from '../moodle/MoodleParts'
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
import { QuestionKeyList, QuestionTypeIcon } from './QuizParts'
import { formatGrade, quizMaxPoints } from './quizRules'

/**
 * The teacher's quiz editor in the style of Moodle's "Pytania" page: the count and the maximum
 * grade on top, the numbered questions (type icon, text, points) each opening its form in place,
 * "Dodaj pytanie", then the settings as a plain Moodle form. Once a student has an attempt the
 * questions are locked (the contract's 409) and only the settings can change.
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
  // Questions with their form open: a fresh quiz opens its first, empty question.
  const [open, setOpen] = useState<ReadonlySet<string>>(() =>
    setup.questions.length === 0
      ? new Set(draft.questions.map((question) => question.key))
      : new Set(),
  )
  const [adding, setAdding] = useState(false)
  const [settingErrors, setSettingErrors] = useState<Errors<SettingsField>>({})
  const [questionErrors, setQuestionErrors] = useState<QuestionsErrors>({ items: {} })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const addId = useId()

  const set = (change: Partial<QuizDraft>) => setDraft((current) => ({ ...current, ...change }))
  const toggle = (key: string, value: boolean) =>
    setOpen((current) => {
      const next = new Set(current)
      if (value) next.add(key)
      else next.delete(key)
      return next
    })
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

  function addQuestion(type: QuestionType) {
    const question = emptyQuestion(type)
    set({ questions: [...draft.questions, question] })
    toggle(question.key, true)
    setAdding(false)
    requestAnimationFrame(() => document.getElementById(`blask-qe-${question.key}-prompt`)?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateQuizDraft(draft, !locked)
    if (!result.valid) {
      setSettingErrors(result.settings)
      setQuestionErrors(result.questions)
      // Open every question with an error so its field can take the focus.
      setOpen((current) => {
        const next = new Set(current)
        for (const index of Object.keys(result.questions.items))
          next.add(draft.questions[Number(index)]!.key)
        return next
      })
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
  const count = locked ? setup.questions.length : draft.questions.length

  return (
    <form
      ref={formRef}
      noValidate
      aria-labelledby="blask-quiz-edit-title"
      className="blask-quiz-editor"
      onSubmit={(event) => void submit(event)}
    >
      <h2 id="blask-quiz-edit-title" className="blask-mdl-h2">
        Pytania
      </h2>
      <p className="blask-quiz-editor__top">
        Pytania: <span className="blask-num">{count}</span> · Maksymalna ocena:{' '}
        <span className="blask-num">{formatGrade(total)}</span>
      </p>

      {locked ? (
        <>
          <MoodleBox tone="info">
            Nie możesz dodawać, usuwać ani zmieniać pytań, ponieważ ten test ma już próby (
            {plural(
              setup.attemptCount,
              '1 podejście',
              `${setup.attemptCount} podejścia`,
              `${setup.attemptCount} podejść`,
            )}
            ); dzięki temu wyniki pozostają porównywalne. Ustawienia testu możesz nadal zmieniać.
          </MoodleBox>
          <QuestionKeyList questions={setup.questions} />
        </>
      ) : (
        <>
          <p className="blask-quiz-editor__hint">
            Jednokrotny wybór: punkty za jedną poprawną odpowiedź. Wielokrotny wybór: punkty
            proporcjonalnie do trafionych odpowiedzi, każda błędnie zaznaczona odejmuje tyle samo;
            nigdy poniżej zera. Studenci dostają pytania bez zaznaczonych odpowiedzi, a test ocenia
            serwer.
          </p>
          {questionErrors.list !== undefined && (
            <BlaskNotice tone="error">{questionErrors.list}</BlaskNotice>
          )}
          {draft.questions.length > 0 ? (
            <ol className="blask-quiz-slots">
              {draft.questions.map((question, index) => (
                <QuestionSlot
                  key={question.key}
                  question={question}
                  index={index}
                  count={draft.questions.length}
                  open={open.has(question.key)}
                  errors={questionErrors.items[index] ?? {}}
                  onToggle={(value) => toggle(question.key, value)}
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
          ) : (
            <p className="text-[0.9375rem] text-blask-graphite">
              Test bez pytań zapiszesz, ale studenci nie rozpoczną go, dopóki ich nie dodasz.
            </p>
          )}
          {draft.questions.length < QUIZ_QUESTIONS_MAX && (
            <div className="blask-quiz-add">
              <Button
                variant="outline"
                size="sm"
                aria-expanded={adding}
                aria-controls={addId}
                onClick={() => setAdding((value) => !value)}
              >
                <PlusIcon />
                Dodaj pytanie
              </Button>
              <div
                id={addId}
                hidden={!adding}
                role="group"
                aria-label="Rodzaj nowego pytania"
                className="blask-quiz-add__menu"
              >
                {QUESTION_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="blask-quiz-add__item"
                    onClick={() => addQuestion(type)}
                  >
                    <QuestionTypeIcon type={type} />
                    {QUESTION_TYPE_LABEL[type]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <h2 className="blask-mdl-h2 blask-quiz-editor__settings">Ustawienia</h2>
      <fieldset className="blask-quiz-form">
        <legend className="blask-quiz-form__legend">Czas</legend>
        <TextField
          label="Otwórz test"
          hint="Puste: test jest otwarty od razu."
          type="datetime-local"
          value={draft.opensAt}
          error={settingErrors.opensAt ?? null}
          onChange={(event) => set({ opensAt: event.target.value })}
        />
        <TextField
          label="Zamknij test"
          hint="Pokazuje się w Harmonogramie. Puste: bez terminu."
          type="datetime-local"
          value={draft.closesAt}
          error={settingErrors.closesAt ?? null}
          onChange={(event) => set({ closesAt: event.target.value })}
        />
        <TextField
          label="Limit czasu (min)"
          hint={`Od 1 do ${QUIZ_TIME_LIMIT_MAX_MINUTES}. Puste: bez limitu. Zamknięcie testu też kończy próbę.`}
          type="number"
          inputMode="numeric"
          min={1}
          max={QUIZ_TIME_LIMIT_MAX_MINUTES}
          value={draft.timeLimit}
          error={settingErrors.timeLimitMinutes ?? null}
          onChange={(event) => set({ timeLimit: event.target.value })}
        />
      </fieldset>
      <fieldset className="blask-quiz-form">
        <legend className="blask-quiz-form__legend">Ocena</legend>
        <TextField
          label="Dozwolonych podejść"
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
          label="Metoda oceniania"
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
      </fieldset>
      <fieldset className="blask-quiz-form">
        <legend className="blask-quiz-form__legend">Opcje przeglądu</legend>
        <SelectField
          label="Przegląd odpowiedzi"
          hint="Ocenę student widzi zawsze od razu po przesłaniu próby."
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
      </fieldset>

      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      <div className="blask-quiz-editor__save">
        <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
          Zapisz zmiany
        </Button>
        <Button variant="quiet" disabled={saving} onClick={onCancel}>
          Anuluj
        </Button>
      </div>
    </form>
  )
}

/** One numbered question row; "Edytuj" opens its form in place under the row. */
function QuestionSlot({
  question,
  index,
  count,
  open,
  errors,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  question: QuestionDraft
  index: number
  count: number
  open: boolean
  errors: Errors<'prompt' | 'points' | 'options' | 'correct'>
  onToggle: (open: boolean) => void
  onChange: (change: (question: QuestionDraft) => QuestionDraft) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const number = index + 1
  const multiple = question.type === 'multiple'
  const optionsError = errors.options ?? errors.correct
  const invalid = Object.keys(errors).length > 0
  const points = Number(question.points)
  const formId = `blask-qe-${question.key}`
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
    <li className="blask-quiz-slot" data-invalid-slot={invalid || undefined}>
      <div className="blask-quiz-slot__row">
        <span className="blask-quiz-slot__no blask-num">{number}</span>
        <QuestionTypeIcon type={question.type} />
        <span className="sr-only">{QUESTION_TYPE_LABEL[question.type]}: </span>
        <p
          className="blask-quiz-slot__text"
          data-empty={question.prompt.trim() === '' || undefined}
        >
          {question.prompt.trim() === '' ? 'Nowe pytanie (bez treści)' : question.prompt}
          {invalid && (
            <span className="blask-quiz-slot__error">
              <AlertIcon className="size-3.5" />
              Popraw pytanie
            </span>
          )}
        </p>
        <span className="blask-quiz-slot__points blask-num">
          {Number.isFinite(points) && question.points !== '' ? formatGrade(points) : '–'}
          <span className="sr-only"> pkt</span>
        </span>
        <span className="blask-quiz-slot__tools">
          <button
            type="button"
            className="blask-quiz-tool"
            aria-label={`Przesuń wyżej: pytanie ${number}`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ChevronIcon className="size-4 rotate-180" />
          </button>
          <button
            type="button"
            className="blask-quiz-tool"
            aria-label={`Przesuń niżej: pytanie ${number}`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ChevronIcon className="size-4" />
          </button>
          <button
            type="button"
            className="blask-quiz-tool"
            aria-label={`Edytuj pytanie ${number}`}
            aria-expanded={open}
            aria-controls={formId}
            onClick={() => onToggle(!open)}
          >
            <PenIcon className="size-4" />
          </button>
          <button
            type="button"
            className="blask-quiz-tool blask-quiz-tool--danger"
            aria-label={`Usuń pytanie ${number}`}
            onClick={onRemove}
          >
            <TrashIcon />
          </button>
        </span>
      </div>
      <div id={formId} hidden={!open} className="blask-quiz-slot__form blask-quiz-form">
        <SelectField
          label="Rodzaj pytania"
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
        <TextArea
          id={`${formId}-prompt`}
          label="Treść pytania"
          rows={3}
          value={question.prompt}
          counter={{ length: question.prompt.trim().length, max: QUIZ_PROMPT_MAX_LENGTH }}
          error={errors.prompt ?? null}
          onChange={(event) => {
            const prompt = event.target.value
            onChange((current) => ({ ...current, prompt }))
          }}
        />
        <TextField
          label="Domyślna ocena (pkt)"
          type="number"
          inputMode="decimal"
          min={0.5}
          step={0.5}
          className="blask-quiz-form__short"
          value={question.points}
          error={errors.points ?? null}
          onChange={(event) => {
            const value = event.target.value
            onChange((current) => ({ ...current, points: value }))
          }}
        />
        <fieldset
          className="blask-quiz-form__options"
          aria-describedby={optionsError !== undefined ? `${formId}-error` : undefined}
        >
          <legend className="blask-label">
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
                className="blask-quiz-tool blask-quiz-tool--danger"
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
            <p id={`${formId}-error`} className="blask-field-error">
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
      </div>
    </li>
  )
}
