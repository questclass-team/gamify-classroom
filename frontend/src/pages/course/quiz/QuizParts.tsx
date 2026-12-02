import { useMemo, useRef, type ReactNode } from 'react'
import type { CourseActivity } from '../../../api/course'
import type { QuizAttemptReview, QuizQuestionKey, QuizReviewQuestion } from '../../../api/quizzes'
import { Button } from '../../../components/blask/Button'
import { CheckIcon, CloseIcon } from '../../../components/blask/icons'
import { longDateTime } from '../courseDates'
import { GRADING_LABEL, QUESTION_TYPE_LABEL, REVEAL_LABEL } from './quizForm'
import { formatDuration, formatPoints, secondsBetween } from './quizRules'
import { useActiveQuestion, useJumpToQuestion } from './useQuizNavigation'

/**
 * Pieces of the quiz views (ported from the lab's AktywnoscQuiz): the titled panel, the score on
 * a line of light, the facts of a quiz, the sticky question navigator and the review of an
 * attempt as a clean document.
 */

/** A titled card on the activity page. */
export function QuizPanel({
  id,
  title,
  action,
  children,
}: {
  id: string
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="blask-panel">
      <div className="blask-panel-head flex-wrap gap-y-2">
        <h3 id={id} className="blask-act-panel__title">
          {title}
        </h3>
        {action}
      </div>
      <div className="blask-act-panel__body">{children}</div>
    </section>
  )
}

/** What the students are told about a quiz: its window, limits and rules. */
export function QuizFacts({ activity }: { activity: CourseActivity }) {
  const quiz = activity.quiz
  if (quiz === null) return null
  return (
    <dl className="blask-facts">
      <div>
        <dt>Otwarcie</dt>
        <dd>{quiz.opensAt === null ? 'Od razu' : longDateTime(quiz.opensAt)}</dd>
      </div>
      <div>
        <dt>Zamknięcie</dt>
        <dd>{activity.dueAt === null ? 'Bez terminu' : longDateTime(activity.dueAt)}</dd>
      </div>
      <div>
        <dt>Limit czasu</dt>
        <dd className="blask-num">
          {quiz.timeLimitMinutes === null ? 'Bez limitu' : `${quiz.timeLimitMinutes} min`}
        </dd>
      </div>
      <div>
        <dt>Podejścia</dt>
        <dd className="blask-num">{quiz.attemptsAllowed}</dd>
      </div>
      <div>
        <dt>Pytania</dt>
        <dd className="blask-num">
          {quiz.questionCount}, razem {formatPoints(activity.maxPoints ?? 0)} pkt
        </dd>
      </div>
      <div>
        <dt>Ocena</dt>
        <dd>{GRADING_LABEL[quiz.grading]}</dd>
      </div>
      <div>
        <dt>Przegląd odpowiedzi</dt>
        <dd>{REVEAL_LABEL[quiz.reveal]}</dd>
      </div>
    </dl>
  )
}

// ---- the navigator ----

export type QuestionState = 'right' | 'partial' | 'wrong' | 'answered' | 'empty'

const STATE_LABEL: Record<QuestionState, string> = {
  right: 'poprawnie',
  partial: 'częściowo poprawnie',
  wrong: 'niepoprawnie',
  answered: 'odpowiedziano',
  empty: 'bez odpowiedzi',
}

export function StateIcon({ state }: { state: QuestionState }) {
  if (state === 'right' || state === 'answered') return <CheckIcon className="size-3.5" />
  if (state === 'wrong') return <CloseIcon className="size-3.5" />
  if (state === 'partial')
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5" fill="currentColor">
        <path d="M8 1.5a6.5 6.5 0 0 1 0 13z" />
        <circle cx="8" cy="8" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  return null
}

/** The sticky list of questions; marks where the reader is and the state of each. */
export function Navigator({
  states,
  active,
  onJump,
  timer,
  footer,
}: {
  states: { id: string; state: QuestionState }[]
  active: string
  onJump: (id: string) => void
  timer?: ReactNode
  footer: ReactNode
}) {
  return (
    <nav aria-label="Nawigacja w teście" className="blask-quiz-nav">
      <p className="blask-quiz-nav__title">Pytania</p>
      {timer}
      <ol className="blask-quiz-nav__list">
        {states.map(({ id, state }, index) => (
          <li key={id}>
            <button
              type="button"
              className="blask-quiz-nav__item"
              data-state={state}
              aria-current={active === id ? 'location' : undefined}
              aria-label={`Pytanie ${index + 1}, ${STATE_LABEL[state]}`}
              onClick={() => onJump(id)}
            >
              <span className="blask-num">{index + 1}</span>
              <span className="blask-quiz-nav__mark">
                <StateIcon state={state} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="blask-quiz-nav__footer">{footer}</div>
    </nav>
  )
}

// ---- the review of an attempt ----

function questionState(question: QuizReviewQuestion): QuestionState {
  if (question.selected.length === 0) return 'empty'
  if (question.awarded >= question.points) return 'right'
  return question.awarded > 0 ? 'partial' : 'wrong'
}

function OptionsReview({ question }: { question: QuizReviewQuestion }) {
  const picked = new Set(question.selected)
  return (
    <ul className="blask-quiz-options" aria-label="Odpowiedzi">
      {question.options.map((option) => {
        const chosen = picked.has(option.id)
        const state = chosen
          ? option.correct
            ? 'right'
            : 'wrong'
          : option.correct
            ? 'key'
            : 'none'
        return (
          <li key={option.id} className="blask-quiz-option" data-state={state}>
            <span
              aria-hidden="true"
              className="blask-quiz-option__mark"
              data-shape={question.type === 'multiple' ? 'square' : undefined}
            >
              {state === 'wrong' ? (
                <CloseIcon className="size-3.5" />
              ) : state !== 'none' ? (
                <CheckIcon className="size-3.5" />
              ) : null}
            </span>
            <span className="blask-quiz-option__text">{option.text}</span>
            {chosen && (
              <span className="blask-quiz-option__note">
                {option.correct ? 'Wybrano, poprawna' : 'Wybrano, niepoprawna'}
              </span>
            )}
            {!chosen && option.correct && (
              <span className="blask-quiz-option__note">Poprawna odpowiedź</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One submitted attempt as a clean document: its facts, then every question with the key. */
export function ReviewDoc({
  review,
  title,
  onClose,
}: {
  review: QuizAttemptReview
  title: string
  onClose: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const ids = useMemo(() => review.questions.map((question) => question.id), [review])
  const active = useActiveQuestion(rootRef, ids)
  const jump = useJumpToQuestion(rootRef)
  const { attempt } = review
  const states = review.questions.map((question) => ({
    id: question.id,
    state: questionState(question),
  }))
  const close = (
    <Button variant="primary" size="sm" className="w-full" onClick={onClose}>
      Zakończ przegląd
    </Button>
  )

  return (
    <div ref={rootRef} className="blask-quiz-layout">
      <article aria-labelledby="blask-review-title" className="blask-quiz-doc">
        <h3 id="blask-review-title" className="blask-act-panel__title">
          {title}
        </h3>
        <dl className="blask-facts mt-4">
          <div>
            <dt>Stan</dt>
            <dd>{attempt.timedOut ? 'Oddane automatycznie, gdy minął czas' : 'Oddane'}</dd>
          </div>
          <div>
            <dt>Rozpoczęto</dt>
            <dd>{longDateTime(attempt.startedAt)}</dd>
          </div>
          {attempt.submittedAt !== null && (
            <>
              <div>
                <dt>Oddano</dt>
                <dd>{longDateTime(attempt.submittedAt)}</dd>
              </div>
              <div>
                <dt>Czas trwania</dt>
                <dd className="blask-num">
                  {formatDuration(secondsBetween(attempt.startedAt, attempt.submittedAt))}
                </dd>
              </div>
            </>
          )}
          <div>
            <dt>Punkty</dt>
            <dd className="blask-num">
              <strong>{formatPoints(attempt.points ?? 0)}</strong> /{' '}
              {formatPoints(review.maxPoints)} pkt
            </dd>
          </div>
        </dl>

        <div className="blask-quiz-questions">
          {review.questions.map((question, index) => (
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
                <span className="blask-quiz-q__meta" data-state={states[index]!.state}>
                  <StateIcon state={states[index]!.state} />
                  {states[index]!.state === 'empty' && 'bez odpowiedzi, '}
                  {formatPoints(question.awarded)} z {formatPoints(question.points)} pkt
                </span>
              </header>
              <p className="max-w-[70ch] whitespace-pre-line">{question.prompt}</p>
              {question.type === 'multiple' && (
                <p className="mt-1 text-sm text-blask-graphite">Wielokrotny wybór</p>
              )}
              <OptionsReview question={question} />
            </section>
          ))}
        </div>
        <div className="mt-8 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Zakończ przegląd
          </Button>
        </div>
      </article>
      <Navigator states={states} active={active} onJump={jump} footer={close} />
    </div>
  )
}

/** The teacher's view of the questions: every option, the correct ones marked. */
export function QuestionKeyList({ questions }: { questions: QuizQuestionKey[] }) {
  return (
    <ol className="blask-quiz-questions blask-quiz-questions--flush">
      {questions.map((question, index) => (
        <li key={question.id} className="blask-quiz-q">
          <div className="blask-quiz-q__head">
            <p className="blask-quiz-q__title">Pytanie {index + 1}</p>
            <span className="blask-quiz-q__meta">
              {QUESTION_TYPE_LABEL[question.type]}, {formatPoints(question.points)} pkt
            </span>
          </div>
          <p className="max-w-[70ch] whitespace-pre-line">{question.prompt}</p>
          <ul className="blask-quiz-options" aria-label="Odpowiedzi">
            {question.options.map((option) => (
              <li
                key={option.id}
                className="blask-quiz-option"
                data-state={option.correct ? 'right' : 'none'}
              >
                <span
                  aria-hidden="true"
                  className="blask-quiz-option__mark"
                  data-shape={question.type === 'multiple' ? 'square' : undefined}
                >
                  {option.correct && <CheckIcon className="size-3.5" />}
                </span>
                <span className="blask-quiz-option__text">{option.text}</span>
                {option.correct && <span className="blask-quiz-option__note">Poprawna</span>}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

/** The quiz's lines in the activity page's Szczegóły panel. */
export function QuizSideFacts({ activity }: { activity: CourseActivity }) {
  return (
    <>
      {activity.dueAt !== null && (
        <div>
          <dt>Zamknięcie</dt>
          <dd>{longDateTime(activity.dueAt)}</dd>
        </div>
      )}
      <div>
        <dt>Punkty</dt>
        <dd className="blask-num">{formatPoints(activity.maxPoints ?? 0)} pkt</dd>
      </div>
      {activity.submissionCounts !== null && (
        <div>
          <dt>Rozwiązało</dt>
          <dd>
            <span className="blask-num">{activity.submissionCounts.submitted}</span> z{' '}
            <span className="blask-num">{activity.submissionCounts.students}</span> studentów
          </dd>
        </div>
      )}
    </>
  )
}

/**
 * The quiz's state in its Przegląd row: a student's counted score once they have one, the
 * teacher's count of students with a submitted attempt.
 */
export function QuizRowStatus({ activity }: { activity: CourseActivity }) {
  const { myResult, submissionCounts } = activity
  if (myResult !== null)
    return myResult.points === null ? null : (
      <span className="blask-chip blask-chip-done">
        Rozwiązany
        <span className="blask-num">
          {formatPoints(myResult.points)}/{formatPoints(activity.maxPoints ?? 0)}
          <span className="sr-only"> pkt</span>
        </span>
      </span>
    )
  if (submissionCounts === null) return null
  return (
    <span className="blask-chip blask-chip-line">
      <span className="sr-only">Rozwiązało: </span>
      <span className="blask-num">
        {submissionCounts.submitted}/{submissionCounts.students}
      </span>
      <span aria-hidden="true">rozwiązało</span>
    </span>
  )
}
