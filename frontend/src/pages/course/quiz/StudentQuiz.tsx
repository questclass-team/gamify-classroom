import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../../../api/client'
import type { CourseActivity } from '../../../api/course'
import { apiErrorMessage } from '../../../api/errorMessage'
import {
  fetchMyQuiz,
  fetchMyQuizAttempt,
  saveQuizAnswers,
  startQuizAttempt,
  submitQuizAttempt,
  type MyQuiz,
  type QuizAnswers,
  type QuizAttemptSheet,
} from '../../../api/quizzes'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../../components/blask/Button'
import { Dialog } from '../../../components/blask/Dialog'
import { Skeleton } from '../../../components/blask/States'
import { plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { useScrollTo } from '../../../lib/lenis'
import { longDateTime } from '../courseDates'
import { putActivity, useCourseOutlet } from '../courseState'
import { MoodleSummary } from '../moodle/MoodleParts'
import { QuestionInfo, QuizDatesBox, QuizNav, QuizRules, QuizTimer } from './QuizParts'
import { STATE_TEXT, attemptRows, chooseText, optionLetter, type QuestionState } from './quizText'
import { ReviewDoc } from './ReviewDoc'
import { formatGrade, startState, type StartState } from './quizRules'
import { useActiveQuestion, useJumpToQuestion } from './useQuizNavigation'

/**
 * A quiz for a student in the Moodle look: the dates and rules, the final grade, "Twoje
 * odpowiedzi" with every attempt, taking an attempt (answers save as they change, the clock runs
 * on the server, at zero the attempt goes in by itself) and the review when the quiz reveals it.
 */

type View =
  | { mode: 'summary' }
  | { mode: 'take'; sheet: QuizAttemptSheet }
  | { mode: 'review'; attemptId: string }

/** Polish messages for the quiz's 409 codes (problem `title`). */
const CONFLICTS: Record<string, string> = {
  'Quiz.NotOpen': 'Test jeszcze się nie otworzył.',
  'Quiz.Closed': 'Test jest już zamknięty.',
  'Quiz.NoAttemptsLeft': 'Wykorzystano już wszystkie podejścia.',
  'Quiz.NoQuestions': 'Test nie ma jeszcze pytań.',
  'Quiz.AttemptFinished':
    'Ta próba jest już przesłana: minął czas albo przesłano ją w innej karcie.',
}

function quizError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409)
    return CONFLICTS[error.problem?.title ?? ''] ?? 'Stan testu się zmienił. Odśwież stronę.'
  return apiErrorMessage(error, { 404: 'Tego testu już nie ma w kursie.' })
}

export function StudentQuiz({ activity }: { activity: CourseActivity }) {
  const { notify } = useShell()
  const outlet = useCourseOutlet()
  const scrollTo = useScrollTo()
  const rootRef = useRef<HTMLDivElement>(null)
  const load = useCallback((signal: AbortSignal) => fetchMyQuiz(activity.id, signal), [activity.id])
  const { state, reload, update } = useApiData(load)
  const [view, setView] = useState<View>({ mode: 'summary' })

  const go = (next: View) => {
    setView(next)
    requestAnimationFrame(() => {
      const root = rootRef.current
      if (root !== null && root.getBoundingClientRect().top < 0) scrollTo(root, -96)
    })
  }

  if (state.status === 'loading')
    return (
      <div className="blask-quiz grid gap-3" aria-busy="true">
        <p role="status" className="sr-only">
          Ładowanie testu…
        </p>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-5 w-40" />
      </div>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać testu.">
        <p className="text-sm">{quizError(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )

  const my = state.data
  return (
    <div ref={rootRef} className="blask-quiz">
      {view.mode === 'take' ? (
        <TakeAttempt
          activityId={activity.id}
          sheet={view.sheet}
          onLeave={() => {
            reload()
            go({ mode: 'summary' })
          }}
          onSubmitted={(next) => {
            update(() => next)
            const done = next.attempts.find((item) => item.id === view.sheet.attempt.id)
            // The Kurs page shows the score in the quiz's row too.
            outlet.update((course) =>
              putActivity(course, {
                ...activity,
                myResult: {
                  status: next.score === null ? 'none' : 'graded',
                  points: next.score,
                  gradedAt: done?.submittedAt ?? null,
                },
              }),
            )
            notify(
              `Przesłano próbę ${view.sheet.attempt.number}: ${formatGrade(done?.points ?? 0)} / ${formatGrade(next.maxPoints)} pkt.`,
            )
            go(
              next.reviewAvailable
                ? { mode: 'review', attemptId: view.sheet.attempt.id }
                : { mode: 'summary' },
            )
          }}
        />
      ) : view.mode === 'review' ? (
        <AttemptReview
          activityId={activity.id}
          attemptId={view.attemptId}
          onClose={() => go({ mode: 'summary' })}
        />
      ) : (
        <Summary
          activity={activity}
          my={my}
          courseHref={`${outlet.base}#sekcja-${activity.sectionId}`}
          onTake={(sheet) => go({ mode: 'take', sheet })}
          onReview={(attemptId) => go({ mode: 'review', attemptId })}
        />
      )}
    </div>
  )
}

/** Why no attempt can start now, in Moodle's words. */
function startText(start: StartState): string | null {
  switch (start.kind) {
    case 'empty':
      return 'Do tego testu nie dodano jeszcze pytań.'
    case 'notOpen':
      return `Test będzie dostępny od: ${longDateTime(start.opensAt)}.`
    case 'closed':
      return 'Ten test został zamknięty.'
    case 'noAttemptsLeft':
      return 'Dalsze podejścia nie są dostępne'
    default:
      return null
  }
}

function Summary({
  activity,
  my,
  courseHref,
  onTake,
  onReview,
}: {
  activity: CourseActivity
  my: MyQuiz
  courseHref: string
  onTake: (sheet: QuizAttemptSheet) => void
  onReview: (attemptId: string) => void
}) {
  const quiz = activity.quiz!
  const [now] = useState(() => Date.now())
  const [starting, setStarting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = startState({ ...quiz, closesAt: activity.dueAt }, my.attempts, now)

  async function begin() {
    setStarting(true)
    setError(null)
    try {
      onTake(await startQuizAttempt(activity.id))
    } catch (caught) {
      setError(quizError(caught))
      setStarting(false)
      setConfirming(false)
    }
  }

  // A new attempt on a timed quiz asks first, as Moodle does; resuming does not.
  const askFirst = start.kind === 'ready' && quiz.timeLimitMinutes !== null
  const note = startText(start)
  const reviewNote =
    my.reviewFrom !== null
      ? `Przegląd dostępny po zamknięciu testu (${longDateTime(my.reviewFrom)})`
      : 'Prowadzący nie udostępnia przeglądu; widoczna jest tylko ocena'

  return (
    <div className="blask-quiz-page">
      <QuizDatesBox activity={activity} now={now} />
      <QuizRules quiz={quiz} />

      {my.score !== null && (
        <h2 className="blask-mdl-h2 blask-quiz-final">
          Twoja końcowa ocena za ten test wynosi{' '}
          <span className="blask-num">
            {formatGrade(my.score)}/{formatGrade(my.maxPoints)}
          </span>
        </h2>
      )}

      {my.attempts.length > 0 && (
        <section aria-labelledby="blask-quiz-attempts" className="blask-quiz-attempts">
          <h2 id="blask-quiz-attempts" className="blask-mdl-h2">
            Twoje odpowiedzi
          </h2>
          {my.attempts.map((attempt) => (
            <MoodleSummary
              key={attempt.id}
              className="blask-quiz-attempt"
              caption={`Próba ${attempt.number}`}
              rows={attemptRows(attempt, my.maxPoints)}
              footer={
                attempt.submittedAt === null ? undefined : my.reviewAvailable ? (
                  <button
                    type="button"
                    className="blask-mdl-link blask-quiz-linkbtn"
                    onClick={() => onReview(attempt.id)}
                  >
                    Przegląd<span className="sr-only"> próby {attempt.number}</span>
                  </button>
                ) : (
                  <span className="text-sm text-blask-graphite">{reviewNote}</span>
                )
              }
            />
          ))}
        </section>
      )}

      <div className="blask-quiz-start">
        {note !== null && <p>{note}</p>}
        {(start.kind === 'ready' || start.kind === 'running') && (
          <Button
            variant="primary"
            busy={starting && !confirming}
            busyLabel="Otwieranie…"
            onClick={() => (askFirst ? setConfirming(true) : void begin())}
          >
            {start.kind === 'running'
              ? 'Kontynuuj ostatnią próbę'
              : my.attempts.length > 0
                ? 'Podejdź do testu ponownie'
                : 'Rozpocznij test'}
          </Button>
        )}
        {start.kind === 'running' && start.attempt.deadline !== null && (
          <p className="text-sm text-blask-graphite">
            Próba {start.attempt.number} musi zostać przesłana do{' '}
            {longDateTime(start.attempt.deadline)}; czas płynie także po zamknięciu strony.
          </p>
        )}
        {error !== null && !confirming && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>

      <div className="blask-quiz-back">
        <LinkButton variant="quiet" to={courseHref}>
          Powrót do kursu
        </LinkButton>
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Rozpocznij próbę"
        busy={starting}
        footer={
          <>
            <Button variant="quiet" disabled={starting} onClick={() => setConfirming(false)}>
              Anuluj
            </Button>
            <Button
              variant="primary"
              data-autofocus
              busy={starting}
              busyLabel="Otwieranie…"
              onClick={() => void begin()}
            >
              Rozpocznij próbę
            </Button>
          </>
        }
      >
        <div className="grid gap-3 text-[0.9375rem]">
          <p className="font-semibold">Limit czasu</p>
          <p>
            Test ma limit czasu <span className="blask-num">{quiz.timeLimitMinutes} min</span>. Czas
            zacznie biec od chwili rozpoczęcia próby i nie zatrzyma się, nawet gdy zamkniesz stronę.
            Próba zostanie przesłana automatycznie po upływie czasu
            {activity.dueAt !== null && ' albo w chwili zamknięcia testu, jeśli nastąpi wcześniej'}.
          </p>
          <p>Czy na pewno chcesz teraz rozpocząć?</p>
        </div>
      </Dialog>
    </div>
  )
}

function AttemptReview({
  activityId,
  attemptId,
  onClose,
}: {
  activityId: string
  attemptId: string
  onClose: () => void
}) {
  const load = useCallback(
    (signal: AbortSignal) => fetchMyQuizAttempt(activityId, attemptId, signal),
    [activityId, attemptId],
  )
  const { state, reload } = useApiData(load)
  if (state.status === 'loading')
    return (
      <div className="grid gap-3" aria-busy="true">
        <p role="status" className="sr-only">
          Ładowanie przeglądu…
        </p>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać przeglądu.">
        <p className="text-sm">
          {apiErrorMessage(state.error, {
            403: 'Przegląd tej próby nie jest jeszcze dostępny.',
          })}
        </p>
        <div className="flex gap-2">
          <Button variant="quiet" size="sm" onClick={reload}>
            Spróbuj ponownie
          </Button>
          <Button variant="quiet" size="sm" onClick={onClose}>
            Wróć do testu
          </Button>
        </div>
      </BlaskNotice>
    )
  return (
    <ReviewDoc
      review={state.data}
      title={`Przegląd próby ${state.data.attempt.number}`}
      onClose={onClose}
    />
  )
}

// ---- taking an attempt ----

/** "0:14:32", Moodle's timer. */
function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')
  const s = String(seconds % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/**
 * The attempt: each question as an info box beside its question box, the navigation panel with
 * the timer, then "Podsumowanie próby" before "Prześlij wszystko i zakończ". Every change saves
 * after a moment; the attempt goes in by itself when the time runs out.
 */
function TakeAttempt({
  activityId,
  sheet,
  onLeave,
  onSubmitted,
}: {
  activityId: string
  sheet: QuizAttemptSheet
  onLeave: () => void
  onSubmitted: (my: MyQuiz) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [answers, setAnswers] = useState<QuizAnswers>(sheet.answers)
  const [save, setSave] = useState<SaveState>('idle')
  const [step, setStep] = useState<'questions' | 'summary'>('questions')
  const [submitting, setSubmitting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const timer = useRef<number | undefined>(undefined)
  const answersRef = useRef(answers)
  const pendingJump = useRef<string | null>(null)
  const { attempt, questions } = sheet
  const ids = useMemo(
    () => (step === 'questions' ? questions.map((question) => question.id) : []),
    [questions, step],
  )
  const active = useActiveQuestion(rootRef, ids)
  const jump = useJumpToQuestion(rootRef)
  const scrollTo = useScrollTo()

  const states = questions.map((question): { id: string; state: QuestionState } => ({
    id: question.id,
    state: (answers[question.id]?.length ?? 0) > 0 ? 'answered' : 'empty',
  }))
  const unanswered = states.filter((item) => item.state === 'empty').length
  const left =
    attempt.deadline === null
      ? null
      : Math.max(0, Math.ceil((Date.parse(attempt.deadline) - now) / 1000))

  function persist(next: QuizAnswers) {
    setSave('saving')
    saveQuizAnswers(activityId, attempt.id, next).then(
      () => setSave((current) => (answersRef.current === next ? 'saved' : current)),
      () => setSave('error'),
    )
  }

  function change(questionId: string, picked: string[]) {
    const next = { ...answersRef.current, [questionId]: picked }
    answersRef.current = next
    setAnswers(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => persist(next), 700)
  }

  async function submit() {
    clearTimeout(timer.current)
    setSubmitting(true)
    setError(null)
    try {
      onSubmitted(await submitQuizAttempt(activityId, attempt.id, answersRef.current))
    } catch (caught) {
      setError(quizError(caught))
      setSubmitting(false)
      setConfirming(false)
    }
  }

  // The clock: a tick a second; at zero the answers go in by themselves.
  const submitRef = useRef(submit)
  useEffect(() => {
    submitRef.current = submit
  })
  useEffect(() => {
    if (attempt.deadline === null) return
    const deadline = Date.parse(attempt.deadline)
    const tick = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= deadline) {
        clearInterval(tick)
        void submitRef.current()
      }
    }, 1000)
    return () => clearInterval(tick)
  }, [attempt.deadline])

  useEffect(() => () => clearTimeout(timer.current), [])

  // Back from the summary to one question: jump once the questions are on the page again.
  useEffect(() => {
    if (step !== 'questions' || pendingJump.current === null) return
    const id = pendingJump.current
    pendingJump.current = null
    requestAnimationFrame(() => jump(id))
  }, [step, jump])

  function toTop() {
    requestAnimationFrame(() => {
      const root = rootRef.current
      if (root !== null) scrollTo(root, -96)
      document.getElementById('blask-take-title')?.focus({ preventScroll: true })
    })
  }

  function showSummary() {
    // Whatever waits for the autosave goes now, so the summary shows what the server has.
    if (timer.current !== undefined) {
      clearTimeout(timer.current)
      timer.current = undefined
      persist(answersRef.current)
    }
    setStep('summary')
    toTop()
  }

  function backTo(id: string | null) {
    if (step === 'questions') {
      if (id !== null) jump(id)
      return
    }
    pendingJump.current = id
    setStep('questions')
    if (id === null) toTop()
  }

  const timerText = left === null ? undefined : clock(left)
  const finish = (
    <button type="button" className="blask-mdl-link blask-quiz-linkbtn" onClick={showSummary}>
      Zakończ próbę…
    </button>
  )

  return (
    <div ref={rootRef} className="blask-quiz-layout">
      <div className="blask-quiz-main">
        <h2
          id="blask-take-title"
          tabIndex={-1}
          className={step === 'questions' ? 'sr-only' : 'blask-mdl-h2 blask-quiz-summary__title'}
        >
          {step === 'questions' ? `Próba ${attempt.number}` : 'Podsumowanie próby'}
        </h2>
        {step === 'questions' ? (
          <>
            <p role="status" className="blask-quiz-save">
              {save === 'saving'
                ? 'Zapisywanie odpowiedzi…'
                : save === 'saved'
                  ? 'Odpowiedzi zapisane.'
                  : save === 'error'
                    ? 'Nie udało się zapisać odpowiedzi; prześlij próbę, zanim minie czas.'
                    : ''}
            </p>
            {questions.map((question, index) => {
              const picked = answers[question.id] ?? []
              const multiple = question.type === 'multiple'
              const state = states[index]!.state
              return (
                <section
                  key={question.id}
                  data-question={question.id}
                  aria-labelledby={`blask-q-${question.id}`}
                  className="blask-quiz-q"
                >
                  <QuestionInfo
                    id={`blask-q-${question.id}`}
                    number={index + 1}
                    state={state}
                    status={STATE_TEXT[state]}
                    points={`Punkty: ${formatGrade(question.points)}`}
                  />
                  <div className="blask-quiz-qbox">
                    <p className="blask-quiz-qbox__prompt">{question.prompt}</p>
                    <fieldset className="blask-quiz-choices">
                      <legend className="blask-quiz-choices__legend">
                        {chooseText(question.type)}
                      </legend>
                      {question.options.map((option, optionIndex) => (
                        <label key={option.id} className="blask-quiz-choice">
                          <input
                            type={multiple ? 'checkbox' : 'radio'}
                            name={question.id}
                            className="blask-check"
                            checked={picked.includes(option.id)}
                            disabled={submitting}
                            onChange={(event) =>
                              change(
                                question.id,
                                multiple
                                  ? event.target.checked
                                    ? [...picked, option.id]
                                    : picked.filter((id) => id !== option.id)
                                  : [option.id],
                              )
                            }
                          />
                          <span className="blask-quiz-answer__letter">
                            {optionLetter(optionIndex)}
                          </span>
                          <span className="blask-quiz-answer__text">{option.text}</span>
                        </label>
                      ))}
                    </fieldset>
                    {!multiple && picked.length > 0 && (
                      <button
                        type="button"
                        className="blask-mdl-link blask-quiz-linkbtn mt-2 text-sm"
                        disabled={submitting}
                        onClick={() => change(question.id, [])}
                      >
                        Wyczyść mój wybór
                        <span className="sr-only"> w pytaniu {index + 1}</span>
                      </button>
                    )}
                  </div>
                </section>
              )
            })}
            <div className="blask-quiz-actions">
              <Button
                variant="quiet"
                disabled={submitting}
                onClick={() => {
                  clearTimeout(timer.current)
                  saveQuizAnswers(activityId, attempt.id, answersRef.current).then(onLeave, onLeave)
                }}
              >
                Zapisz i wróć później
              </Button>
              <Button variant="primary" disabled={submitting} onClick={showSummary}>
                Zakończ próbę…
              </Button>
            </div>
          </>
        ) : (
          <AttemptSummary
            states={states}
            deadline={attempt.deadline}
            timerText={timerText}
            low={left !== null && left < 120}
            error={confirming ? null : error}
            submitting={submitting}
            onBack={backTo}
            onSubmit={() => {
              setError(null)
              setConfirming(true)
            }}
          />
        )}
      </div>

      <QuizNav
        states={states}
        active={step === 'questions' ? active : null}
        onJump={(id) => backTo(id)}
        timer={
          timerText !== undefined ? (
            <QuizTimer text={timerText} low={left !== null && left < 120} />
          ) : undefined
        }
        timerText={timerText}
        footer={finish}
      />

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Potwierdzenie"
        busy={submitting}
        footer={
          <>
            <Button variant="quiet" disabled={submitting} onClick={() => setConfirming(false)}>
              Anuluj
            </Button>
            <Button
              variant="primary"
              data-autofocus
              busy={submitting}
              busyLabel="Przesyłanie…"
              onClick={() => void submit()}
            >
              Prześlij wszystko i zakończ
            </Button>
          </>
        }
      >
        <div className="grid gap-3 text-[0.9375rem]">
          <p>Po przesłaniu nie będziesz mógł już zmienić odpowiedzi w tej próbie.</p>
          {unanswered > 0 && (
            <p className="font-semibold text-blask-raspberry">
              {plural(
                unanswered,
                'Jedno pytanie nie ma odpowiedzi.',
                `${unanswered} pytania nie mają odpowiedzi.`,
                `${unanswered} pytań nie ma odpowiedzi.`,
              )}
            </p>
          )}
          {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
        </div>
      </Dialog>
    </div>
  )
}

/** Moodle's "Podsumowanie próby": every question with its state, then the way to submit. */
function AttemptSummary({
  states,
  deadline,
  timerText,
  low,
  error,
  submitting,
  onBack,
  onSubmit,
}: {
  states: { id: string; state: QuestionState }[]
  deadline: string | null
  timerText: string | undefined
  low: boolean
  error: string | null
  submitting: boolean
  onBack: (id: string | null) => void
  onSubmit: () => void
}) {
  return (
    <div className="blask-quiz-summary">
      <div className="blask-quiz-table-wrap">
        <table className="blask-quiz-table">
          <caption className="sr-only">Stan odpowiedzi na pytania</caption>
          <thead>
            <tr>
              <th scope="col">Pytanie</th>
              <th scope="col">Stan</th>
            </tr>
          </thead>
          <tbody>
            {states.map(({ id, state }, index) => (
              <tr key={id}>
                <th scope="row">
                  <button
                    type="button"
                    className="blask-mdl-link blask-quiz-linkbtn blask-num"
                    onClick={() => onBack(id)}
                  >
                    <span className="sr-only">Pytanie </span>
                    {index + 1}
                  </button>
                </th>
                <td data-state={state}>{STATE_TEXT[state]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="blask-quiz-summary__end">
        <Button variant="quiet" disabled={submitting} onClick={() => onBack(null)}>
          Powrót do próby
        </Button>
        {timerText !== undefined && <QuizTimer text={timerText} low={low} />}
        {deadline !== null && (
          <p className="text-sm text-blask-graphite">
            Ta próba musi zostać przesłana do {longDateTime(deadline)}.
          </p>
        )}
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
        <Button variant="primary" busy={submitting} busyLabel="Przesyłanie…" onClick={onSubmit}>
          Prześlij wszystko i zakończ
        </Button>
      </div>
    </div>
  )
}
