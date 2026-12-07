import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { CourseActivity } from '../../../api/course'
import type {
  QuestionType,
  QuizInfo,
  QuizQuestionKey,
  QuizReviewQuestion,
} from '../../../api/quizzes'
import { CheckIcon, ChevronIcon, CloseIcon } from '../../../components/blask/icons'
import { rowDate } from '../assignment/assignmentRules'
import { longDateTime } from '../courseDates'
import { MoodleBox, MoodleDates, type MoodleDate } from '../moodle/MoodleParts'
import { GRADING_LABEL } from './quizForm'
import { formatGrade, formatPoints } from './quizRules'
import { optionLetter, type QuestionState } from './quizText'

/**
 * Pieces of the quiz views in the Moodle look (SCRUM-41): the dates box and the rule lines on top,
 * the question's info box and options, the "Nawigacja w teście" panel
 * and the small lines under the quiz on the Kurs page. Styles: styles/blask/quiz.css.
 */

/** "Otwarto: …", "Zamknięcie: …", a divider and the summary, as on top of a Moodle quiz. */
export function QuizDatesBox({ activity, now }: { activity: CourseActivity; now: number }) {
  const opensAt = activity.quiz?.opensAt ?? null
  const { dueAt } = activity
  const dates: MoodleDate[] = []
  if (opensAt !== null)
    dates.push({
      label: Date.parse(opensAt) <= now ? 'Otwarto' : 'Otwarcie',
      value: longDateTime(opensAt),
    })
  if (dueAt !== null)
    dates.push({
      label: Date.parse(dueAt) <= now ? 'Zamknięto' : 'Zamknięcie',
      value: longDateTime(dueAt),
    })
  const summary = activity.summary.trim()
  if (dates.length === 0 && summary === '') return null
  return (
    <MoodleBox className="blask-quiz-intro">
      {dates.length > 0 && <MoodleDates items={dates} />}
      {dates.length > 0 && summary !== '' && <hr className="blask-quiz-intro__rule" />}
      {summary !== '' && <p className="blask-quiz-intro__text">{summary}</p>}
    </MoodleBox>
  )
}

/** "Dozwolonych podejść: 2", "Limit czasu: 15 min", "Metoda oceniania: Najwyższa ocena". */
export function QuizRules({ quiz }: { quiz: QuizInfo }) {
  return (
    <div className="blask-quiz-rules">
      <p>
        Dozwolonych podejść: <span className="blask-num">{quiz.attemptsAllowed}</span>
      </p>
      {quiz.timeLimitMinutes !== null && (
        <p>
          Limit czasu: <span className="blask-num">{quiz.timeLimitMinutes} min</span>
        </p>
      )}
      <p>Metoda oceniania: {GRADING_LABEL[quiz.grading]}</p>
    </div>
  )
}

// ---- a question ----

/** The small box on the left of a question: "Pytanie 1", its state, its points. */
export function QuestionInfo({
  id,
  number,
  state,
  status,
  points,
}: {
  id: string
  number: number
  state: QuestionState
  status: string
  points: string
}) {
  return (
    <div className="blask-quiz-qinfo">
      <h3 id={id} tabIndex={-1} className="blask-quiz-qinfo__title">
        Pytanie <span className="blask-quiz-qinfo__no blask-num">{number}</span>
      </h3>
      <p className="blask-quiz-qinfo__state" data-state={state}>
        {status}
      </p>
      <p className="blask-quiz-qinfo__points">{points}</p>
    </div>
  )
}

/** The mark of an option: a round radio or a square checkbox, filled when chosen. */
function OptionMark({ type, chosen }: { type: QuestionType; chosen: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="blask-quiz-mark"
      data-shape={type === 'multiple' ? 'square' : 'round'}
      data-chosen={chosen || undefined}
    />
  )
}

/** A reviewed question's options: the chosen ones marked right or wrong, in words for readers. */
export function ReviewOptions({ question }: { question: QuizReviewQuestion }) {
  const picked = new Set(question.selected)
  return (
    <ul className="blask-quiz-answers" aria-label="Odpowiedzi">
      {question.options.map((option, index) => {
        const chosen = picked.has(option.id)
        const verdict = chosen ? (option.correct ? 'right' : 'wrong') : undefined
        return (
          <li key={option.id} className="blask-quiz-answer" data-verdict={verdict}>
            <OptionMark type={question.type} chosen={chosen} />
            <span className="blask-quiz-answer__letter">{optionLetter(index)}</span>
            <span className="blask-quiz-answer__text">{option.text}</span>
            {verdict !== undefined && (
              <span className="blask-quiz-answer__verdict">
                {verdict === 'right' ? (
                  <CheckIcon className="size-4" />
                ) : (
                  <CloseIcon className="size-4" />
                )}
                <span className="sr-only">
                  {verdict === 'right' ? 'Wybrano, poprawna' : 'Wybrano, niepoprawna'}
                </span>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** "Poprawna odpowiedź to: …" / "Poprawne odpowiedzi to: …, …". */
export function CorrectAnswer({ question }: { question: QuizQuestionKey }) {
  const correct = question.options.filter((option) => option.correct).map((option) => option.text)
  return (
    <MoodleBox tone="feedback" className="blask-quiz-feedback">
      {correct.length === 1 ? 'Poprawna odpowiedź to: ' : 'Poprawne odpowiedzi to: '}
      {correct.join(', ')}
    </MoodleBox>
  )
}

/** A drawn icon of the question type: a radio for single choice, a checkbox for multiple. */
export function QuestionTypeIcon({ type }: { type: QuestionType }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="blask-quiz-typeicon">
      {type === 'multiple' ? (
        <>
          <rect
            x="3"
            y="3"
            width="14"
            height="14"
            rx="3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="m6.5 10.2 2.3 2.3 4.7-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="10" cy="10" r="3" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

/** The teacher's read-only list of questions: number, type, prompt, points and the key. */
export function QuestionKeyList({ questions }: { questions: QuizQuestionKey[] }) {
  return (
    <ol className="blask-quiz-slots">
      {questions.map((question, index) => (
        <li key={question.id} className="blask-quiz-slot">
          <div className="blask-quiz-slot__row">
            <span className="blask-quiz-slot__no blask-num">{index + 1}</span>
            <QuestionTypeIcon type={question.type} />
            <span className="sr-only">
              {question.type === 'multiple' ? 'Wielokrotny wybór' : 'Jednokrotny wybór'}:{' '}
            </span>
            <p className="blask-quiz-slot__text blask-quiz-slot__text--full">{question.prompt}</p>
            <span className="blask-quiz-slot__points blask-num">
              {formatGrade(question.points)}
              <span className="sr-only"> pkt</span>
            </span>
          </div>
          <ul className="blask-quiz-slot__key" aria-label="Odpowiedzi">
            {question.options.map((option, optionIndex) => (
              <li key={option.id} data-correct={option.correct || undefined}>
                <span className="blask-quiz-answer__letter">{optionLetter(optionIndex)}</span>{' '}
                {option.text}
                {option.correct && (
                  <>
                    <CheckIcon className="ml-1 inline size-3.5 align-[-2px]" />
                    <span className="sr-only"> (poprawna)</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

// ---- the navigation panel ----

const NAV_LABEL: Record<QuestionState, string> = {
  right: 'poprawnie',
  partial: 'częściowo poprawnie',
  wrong: 'niepoprawnie',
  answered: 'udzielono odpowiedzi',
  empty: 'bez odpowiedzi',
}

function NavMark({ state }: { state: QuestionState }) {
  if (state === 'right') return <CheckIcon className="size-3" />
  if (state === 'wrong') return <CloseIcon className="size-3" />
  if (state === 'partial')
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3" fill="currentColor">
        <path d="M8 2.25a5.75 5.75 0 0 1 0 11.5z" />
        <circle cx="8" cy="8" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  return null
}

/** Open on wide screens, folded to its toggle on phones; read once on mount. */
function initiallyOpen(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(min-width: 64rem)').matches
}

/**
 * Moodle's "Nawigacja w teście": numbered boxes showing each question's state, the timer and the
 * way out. The × folds it to a toggle (which keeps the timer in view), the toggle opens it again.
 */
export function QuizNav({
  states,
  active,
  onJump,
  timer,
  timerText,
  footer,
}: {
  states: { id: string; state: QuestionState }[]
  active: string | null
  onJump: (id: string) => void
  timer?: ReactNode
  /** The remaining time for the folded toggle, e.g. "0:14:32". */
  timerText?: string
  footer: ReactNode
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const titleId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const moved = useRef(false)

  // After a fold or an unfold the focus goes to the control that replaced the pressed one.
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    ;(open ? closeRef : toggleRef).current?.focus()
  }, [open])

  const flip = (next: boolean) => {
    moved.current = true
    setOpen(next)
  }

  return (
    <aside className="blask-quiz-aside" data-open={open || undefined}>
      {open ? (
        <nav aria-labelledby={titleId} className="blask-quiz-nav">
          <div className="blask-quiz-nav__head">
            <h2 id={titleId} className="blask-quiz-nav__title">
              Nawigacja w teście
            </h2>
            <button
              ref={closeRef}
              type="button"
              className="blask-quiz-nav__close"
              aria-label="Zamknij nawigację w teście"
              aria-expanded="true"
              onClick={() => flip(false)}
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
          <ol className="blask-quiz-nav__list">
            {states.map(({ id, state }, index) => (
              <li key={id}>
                <button
                  type="button"
                  className="blask-quiz-nav__item"
                  data-state={state}
                  aria-current={active === id ? 'location' : undefined}
                  aria-label={`Pytanie ${index + 1}, ${NAV_LABEL[state]}`}
                  onClick={() => onJump(id)}
                >
                  <span className="blask-quiz-nav__no blask-num">{index + 1}</span>
                  <span className="blask-quiz-nav__mark">
                    <NavMark state={state} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {timer}
          <div className="blask-quiz-nav__footer">{footer}</div>
        </nav>
      ) : (
        <button
          ref={toggleRef}
          type="button"
          className="blask-quiz-nav-toggle"
          aria-expanded="false"
          onClick={() => flip(true)}
        >
          <ChevronIcon className="size-4" />
          Nawigacja w teście
          {timerText !== undefined && (
            <span className="blask-quiz-nav-toggle__time blask-num">
              <span className="sr-only">, pozostały czas </span>
              {timerText}
            </span>
          )}
        </button>
      )}
    </aside>
  )
}

/** "Pozostały czas 0:14:32" in the panel; raspberry in the last two minutes. */
export function QuizTimer({ text, low }: { text: string; low: boolean }) {
  return (
    <p className="blask-quiz-timer" data-low={low || undefined}>
      Pozostały czas <span className="blask-num">{text}</span>
    </p>
  )
}

// ---- the Kurs page row ----

/**
 * The quiz's small graphite lines under its title on the Kurs page: "Otwarto: … · Zamknięcie: …",
 * then the student's result ("Rozwiązany: 5/6", "Nie rozwiązano") or the teacher's count.
 */
export function QuizRowStatus({ activity }: { activity: CourseActivity }) {
  const { myResult, submissionCounts, dueAt, quiz } = activity
  const [now] = useState(() => Date.now())
  const dates: string[] = []
  if (quiz?.opensAt != null)
    dates.push(
      `${Date.parse(quiz.opensAt) <= now ? 'Otwarto' : 'Otwarcie'}: ${rowDate(quiz.opensAt)}`,
    )
  if (dueAt !== null)
    dates.push(`${Date.parse(dueAt) <= now ? 'Zamknięto' : 'Zamknięcie'}: ${rowDate(dueAt)}`)
  let status: string | null = null
  if (myResult !== null)
    status =
      myResult.points === null
        ? 'Nie rozwiązano'
        : `Rozwiązany: ${formatPoints(myResult.points)}/${formatPoints(activity.maxPoints ?? 0)}`
  else if (submissionCounts !== null)
    status = `Podejścia: ${submissionCounts.submitted} z ${submissionCounts.students}`
  if (dates.length === 0 && status === null) return null
  return (
    <span className="blask-quiz-row">
      {dates.length > 0 && <span>{dates.join(' · ')}</span>}
      {status !== null && <span>{status}</span>}
    </span>
  )
}
