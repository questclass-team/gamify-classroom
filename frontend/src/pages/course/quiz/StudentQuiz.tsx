import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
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
import { Button } from '../../../components/blask/Button'
import { Skeleton } from '../../../components/blask/States'
import { plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { useScrollTo } from '../../../lib/lenis'
import { longDateTime, meetingWhen, timeLabel } from '../courseDates'
import { ClockIcon, QuizIcon } from '../courseIcons'
import { putActivity, useCourseOutlet } from '../courseState'
import { ScoreLine } from '../assignment/ScoreLine'
import { GRADING_LABEL } from './quizForm'
import { Navigator, QuizFacts, QuizPanel, ReviewDoc, type QuestionState } from './QuizParts'
import {
  formatDuration,
  formatPoints,
  secondsBetween,
  startState,
  type StartState,
} from './quizRules'
import { useActiveQuestion, useJumpToQuestion } from './useQuizNavigation'

/**
 * A quiz for a student: the score and the rules, the attempts, taking an attempt (answers are
 * saved as they change, the clock runs on the server) and the review when the quiz reveals it.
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
  'Quiz.AttemptFinished': 'To podejście jest już oddane: minął czas albo oddano je w innej karcie.',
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
      <div className="blask-panel grid gap-3 p-6" aria-busy="true">
        <p role="status" className="sr-only">
          Ładowanie testu…
        </p>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-64 max-w-full" />
        <Skeleton className="h-20 w-full" />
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
            // Przegląd shows the score in the quiz's row too.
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
              `Oddano podejście ${view.sheet.attempt.number}: ${formatPoints(done?.points ?? 0)} / ${formatPoints(next.maxPoints)} pkt.`,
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
          onTake={(sheet) => go({ mode: 'take', sheet })}
          onReview={(attemptId) => go({ mode: 'review', attemptId })}
        />
      )}
    </div>
  )
}

function startText(start: StartState): string | null {
  switch (start.kind) {
    case 'empty':
      return 'Prowadzący jeszcze przygotowuje pytania.'
    case 'notOpen':
      return `Test otworzy się ${longDateTime(start.opensAt)}.`
    case 'closed':
      return 'Test jest zamknięty.'
    case 'noAttemptsLeft':
      return 'Wykorzystano wszystkie podejścia.'
    default:
      return null
  }
}

function Summary({
  activity,
  my,
  onTake,
  onReview,
}: {
  activity: CourseActivity
  my: MyQuiz
  onTake: (sheet: QuizAttemptSheet) => void
  onReview: (attemptId: string) => void
}) {
  const quiz = activity.quiz!
  const [now] = useState(() => Date.now())
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = startState({ ...quiz, closesAt: activity.dueAt }, my.attempts, now)
  const submitted = my.attempts.filter((attempt) => attempt.submittedAt !== null)

  async function begin() {
    setStarting(true)
    setError(null)
    try {
      onTake(await startQuizAttempt(activity.id))
    } catch (caught) {
      setError(quizError(caught))
      setStarting(false)
    }
  }

  const note = startText(start)
  return (
    <div className="grid gap-5">
      <QuizPanel id="blask-quiz-result" title="Wynik">
        {my.score !== null ? (
          <ScoreLine points={my.score} max={my.maxPoints} label={GRADING_LABEL[quiz.grading]} />
        ) : (
          <p className="text-[0.9375rem] text-blask-graphite">
            {note ?? 'Nie masz jeszcze oddanego podejścia.'}
          </p>
        )}
        {my.score !== null && note !== null && (
          <p className="mt-3 text-[0.9375rem] text-blask-graphite">{note}</p>
        )}

        {(start.kind === 'ready' || start.kind === 'running') && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="primary"
              busy={starting}
              busyLabel="Otwieranie…"
              onClick={() => void begin()}
            >
              <QuizIcon />
              {start.kind === 'running'
                ? 'Wróć do podejścia'
                : my.attempts.length > 0
                  ? 'Rozwiąż ponownie'
                  : 'Rozpocznij podejście'}
            </Button>
            <p className="text-sm text-blask-graphite">
              {start.kind === 'running'
                ? `Podejście ${start.attempt.number} trwa${start.attempt.deadline === null ? '' : ` do ${meetingWhen(start.attempt.deadline, null)}`}; czas płynie także po zamknięciu strony.`
                : `${plural(start.attemptsLeft, 'Zostało 1 podejście', `Zostały ${start.attemptsLeft} podejścia`, `Zostało ${start.attemptsLeft} podejść`)}${quiz.timeLimitMinutes === null ? '' : `; po rozpoczęciu masz ${quiz.timeLimitMinutes} min, czas płynie także po zamknięciu strony`}${activity.dueAt === null ? '' : `. Test zamyka się ${meetingWhen(activity.dueAt, null)}`}.`}
            </p>
          </div>
        )}
        {error !== null && (
          <div className="mt-4">
            <BlaskNotice tone="error">{error}</BlaskNotice>
          </div>
        )}
        <div className="mt-6">
          <QuizFacts activity={activity} />
        </div>
      </QuizPanel>

      {submitted.length > 0 && (
        <section aria-labelledby="blask-attempts-title" className="blask-panel">
          <div className="blask-panel-head flex-wrap gap-y-1">
            <h3 id="blask-attempts-title" className="blask-act-panel__title">
              Twoje podejścia
            </h3>
            <p className="text-sm text-blask-graphite">
              {my.reviewAvailable
                ? 'Otwórz przegląd, żeby zobaczyć odpowiedzi.'
                : my.reviewFrom !== null
                  ? `Odpowiedzi zobaczysz po zamknięciu testu, ${longDateTime(my.reviewFrom)}.`
                  : 'Prowadzący nie udostępnia odpowiedzi; widzisz tylko wynik.'}
            </p>
          </div>
          <ol>
            {submitted.map((attempt) => (
              <li key={attempt.id} className="blask-row blask-attempt">
                <div className="min-w-0">
                  <p className="font-semibold">Podejście {attempt.number}</p>
                  <p className="mt-0.5 text-sm text-blask-graphite">
                    Oddane {meetingWhen(attempt.submittedAt!, null)},{' '}
                    <span className="blask-num">
                      {formatDuration(secondsBetween(attempt.startedAt, attempt.submittedAt!))}
                    </span>
                    {attempt.timedOut && ', automatycznie po czasie'}
                  </p>
                </div>
                <p className="blask-attempt__points blask-num">
                  {formatPoints(attempt.points ?? 0)}
                  <span className="text-blask-graphite"> / {formatPoints(my.maxPoints)} pkt</span>
                </p>
                {my.reviewAvailable && (
                  <Button variant="outline" size="sm" onClick={() => onReview(attempt.id)}>
                    Przegląd
                    <span className="sr-only"> podejścia {attempt.number}</span>
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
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
      <div className="blask-quiz-doc grid gap-3" aria-busy="true">
        <p role="status" className="sr-only">
          Ładowanie przeglądu…
        </p>
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać przeglądu.">
        <p className="text-sm">
          {apiErrorMessage(state.error, {
            403: 'Przegląd tego podejścia nie jest jeszcze dostępny.',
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
      title={`Przegląd podejścia ${state.data.attempt.number}`}
      onClose={onClose}
    />
  )
}

// ---- taking an attempt ----

/** "14:05", "1:02:09". */
function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** The same document as the review, with answers to pick; saves each change after a moment. */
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
  const rootRef = useRef<HTMLFormElement>(null)
  const [answers, setAnswers] = useState<QuizAnswers>(sheet.answers)
  const [save, setSave] = useState<SaveState>('idle')
  const [submitting, setSubmitting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const timer = useRef<number | undefined>(undefined)
  const answersRef = useRef(answers)
  const { attempt, questions } = sheet
  const ids = useMemo(() => questions.map((question) => question.id), [questions])
  const active = useActiveQuestion(rootRef, ids)
  const jump = useJumpToQuestion(rootRef)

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
    setConfirming(false)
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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (unanswered > 0 && !confirming) {
      setConfirming(true)
      return
    }
    void submit()
  }

  const submitLabel = confirming && unanswered > 0 ? 'Oddaj mimo to' : 'Zakończ i oddaj'
  return (
    <form
      ref={rootRef}
      id="blask-quiz-take"
      className="blask-quiz-layout"
      aria-labelledby="blask-take-title"
      noValidate
      onSubmit={onSubmit}
    >
      <article className="blask-quiz-doc">
        <h3 id="blask-take-title" className="blask-act-panel__title">
          Podejście {attempt.number}
        </h3>
        <p className="mt-1 text-sm text-blask-graphite">
          Odpowiedzi zapisują się same; do oddania możesz je zmieniać.
          {attempt.deadline !== null &&
            ` Czas mija o ${timeLabel(attempt.deadline)}; wtedy test odda się sam.`}
        </p>
        <p role="status" className="mt-1 min-h-5 text-sm text-blask-graphite">
          {save === 'saving'
            ? 'Zapisywanie odpowiedzi…'
            : save === 'saved'
              ? 'Odpowiedzi zapisane.'
              : save === 'error'
                ? 'Nie udało się zapisać odpowiedzi; oddaj test, zanim minie czas.'
                : ''}
        </p>
        <div className="blask-quiz-questions">
          {questions.map((question, index) => {
            const picked = answers[question.id] ?? []
            const multiple = question.type === 'multiple'
            return (
              <section
                key={question.id}
                data-question={question.id}
                aria-labelledby={`blask-q-${question.id}`}
                className="blask-quiz-q"
              >
                <header className="blask-quiz-q__head">
                  <h4 id={`blask-q-${question.id}`} tabIndex={-1} className="blask-quiz-q__title">
                    Pytanie {index + 1}
                  </h4>
                  <span className="blask-quiz-q__meta">
                    maks. {formatPoints(question.points)} pkt
                  </span>
                </header>
                <p className="max-w-[70ch] whitespace-pre-line">{question.prompt}</p>
                <fieldset className="blask-quiz-options">
                  <legend className="mb-1 text-sm text-blask-graphite">
                    {multiple
                      ? 'Zaznacz wszystkie poprawne; błędnie zaznaczona odejmuje punkty.'
                      : 'Wybierz jedną odpowiedź.'}
                  </legend>
                  {question.options.map((option) => (
                    <label key={option.id} className="blask-quiz-option blask-quiz-option--pick">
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
                      <span className="blask-quiz-option__text">{option.text}</span>
                    </label>
                  ))}
                </fieldset>
                {!multiple && picked.length > 0 && (
                  <button
                    type="button"
                    className="blask-text-btn mt-2 text-sm"
                    disabled={submitting}
                    onClick={() => change(question.id, [])}
                  >
                    Wyczyść odpowiedź
                  </button>
                )}
              </section>
            )
          })}
        </div>
        {error !== null && (
          <div className="mt-6">
            <BlaskNotice tone="error">{error}</BlaskNotice>
          </div>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
          {confirming && unanswered > 0 && (
            <p role="alert" className="mr-auto text-sm font-medium text-blask-raspberry">
              {plural(unanswered, 'Jedno pytanie', `${unanswered} pytania`, `${unanswered} pytań`)}{' '}
              bez odpowiedzi. Oddać mimo to?
            </p>
          )}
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
          <Button type="submit" variant="primary" busy={submitting} busyLabel="Oddawanie…">
            {submitLabel}
          </Button>
        </div>
      </article>
      <Navigator
        states={states}
        active={active}
        onJump={jump}
        timer={
          left !== null ? (
            <p className="blask-quiz-nav__timer blask-num" data-low={left < 120 || undefined}>
              <ClockIcon />
              <span className="sr-only">Pozostały czas: </span>
              {clock(left)}
            </p>
          ) : undefined
        }
        footer={
          <Button
            type="submit"
            form="blask-quiz-take"
            variant="primary"
            size="sm"
            className="w-full"
            busy={submitting}
            busyLabel="Oddawanie…"
          >
            {submitLabel}
          </Button>
        }
      />
    </form>
  )
}
