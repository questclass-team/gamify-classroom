import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { CourseActivity } from '../../../api/course'
import { apiErrorMessage } from '../../../api/errorMessage'
import {
  fetchQuizAttempt,
  fetchQuizResults,
  fetchQuizSetup,
  type QuizResults,
} from '../../../api/quizzes'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { PenIcon } from '../../../components/blask/icons'
import { Skeleton } from '../../../components/blask/States'
import { Table } from '../../../components/blask/Table'
import { plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { useScrollTo } from '../../../lib/lenis'
import { meetingWhen } from '../courseDates'
import { putActivity, useCourseOutlet } from '../courseState'
import type { OpenWorkState } from '../grades/openWork'
import { QuizEditor } from './QuizEditor'
import { GRADING_LABEL } from './quizForm'
import { QuestionKeyList, QuizFacts, QuizPanel, ReviewDoc } from './QuizParts'
import { formatPoints, roundPoints } from './quizRules'

/**
 * A quiz for its teacher: the rules and the editor, the results of every student with their
 * attempts (each opens its review with the key), and the questions with the correct answers.
 */

type View = { mode: 'summary' } | { mode: 'edit' } | { mode: 'review'; attemptId: string }

function PanelSkeleton({ label }: { label: string }) {
  return (
    <div className="blask-panel grid gap-3 p-6" aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-16 w-full" />
    </div>
  )
}

export function TeacherQuiz({ groupId, activity }: { groupId: string; activity: CourseActivity }) {
  const { notify } = useShell()
  const outlet = useCourseOutlet()
  const scrollTo = useScrollTo()
  const rootRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  // Opened from "Nowa aktywność": the editor first; from a gradebook cell: the review of that
  // attempt. Once each (not again after a reload).
  const opened = location.state as ({ quizEditor?: boolean } & OpenWorkState) | null
  const openedForEdit = opened?.quizEditor === true
  const openedAttempt = opened?.quizAttemptId
  const [view, setView] = useState<View>(() =>
    openedForEdit
      ? { mode: 'edit' }
      : openedAttempt !== undefined
        ? { mode: 'review', attemptId: openedAttempt }
        : { mode: 'summary' },
  )
  useEffect(() => {
    if (openedForEdit || openedAttempt !== undefined)
      navigate(location.pathname, { replace: true, state: null })
  }, [openedForEdit, openedAttempt, navigate, location.pathname])
  const loadSetup = useCallback(
    (signal: AbortSignal) => fetchQuizSetup(groupId, activity.id, signal),
    [groupId, activity.id],
  )
  const loadResults = useCallback(
    (signal: AbortSignal) => fetchQuizResults(groupId, activity.id, signal),
    [groupId, activity.id],
  )
  const setup = useApiData(loadSetup)
  const results = useApiData(loadResults)

  const go = (next: View) => {
    setView(next)
    requestAnimationFrame(() => {
      const root = rootRef.current
      if (root !== null && root.getBoundingClientRect().top < 0) scrollTo(root, -96)
    })
  }

  if (setup.state.status === 'loading') return <PanelSkeleton label="Ładowanie testu…" />
  if (setup.state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać testu.">
        <p className="text-sm">{apiErrorMessage(setup.state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={setup.reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  const quiz = setup.state.data

  if (view.mode === 'edit')
    return (
      <div ref={rootRef}>
        <QuizEditor
          groupId={groupId}
          setup={quiz}
          onCancel={() => go({ mode: 'summary' })}
          onSaved={(saved) => {
            outlet.update((course) => putActivity(course, saved.activity))
            setup.update(() => saved.quiz)
            results.reload()
            notify(`Zapisano test „${saved.activity.title}”.`)
            go({ mode: 'summary' })
          }}
        />
      </div>
    )

  if (view.mode === 'review')
    return (
      <div ref={rootRef}>
        <TeacherReview
          groupId={groupId}
          activityId={activity.id}
          attemptId={view.attemptId}
          onClose={() => go({ mode: 'summary' })}
        />
      </div>
    )

  return (
    <div ref={rootRef} className="grid gap-5">
      <QuizPanel
        id="blask-quiz-rules"
        title="Test"
        action={
          <Button variant="outline" size="sm" onClick={() => go({ mode: 'edit' })}>
            <PenIcon />
            Edytuj test
          </Button>
        }
      >
        {quiz.questions.length === 0 && (
          <div className="mb-5">
            <BlaskNotice tone="info" title="Test nie ma jeszcze pytań.">
              <p className="text-sm">
                Studenci zobaczą go, ale nie rozpoczną. Dodaj pytania w edytorze testu.
              </p>
            </BlaskNotice>
          </div>
        )}
        <QuizFacts activity={activity} />
      </QuizPanel>

      {results.state.status === 'loading' ? (
        <PanelSkeleton label="Ładowanie wyników…" />
      ) : results.state.status === 'error' ? (
        <BlaskNotice tone="error" title="Nie udało się wczytać wyników.">
          <p className="text-sm">{apiErrorMessage(results.state.error)}</p>
          <Button variant="quiet" size="sm" className="self-start" onClick={results.reload}>
            Spróbuj ponownie
          </Button>
        </BlaskNotice>
      ) : (
        <ResultsPanel
          results={results.state.data}
          onReview={(attemptId) => go({ mode: 'review', attemptId })}
        />
      )}

      {quiz.questions.length > 0 && (
        <QuizPanel id="blask-quiz-key" title="Pytania i klucz odpowiedzi">
          <QuestionKeyList questions={quiz.questions} />
        </QuizPanel>
      )}
    </div>
  )
}

function ResultsPanel({
  results,
  onReview,
}: {
  results: QuizResults
  onReview: (attemptId: string) => void
}) {
  const scores = results.students.flatMap((student) =>
    student.score === null ? [] : [student.score],
  )
  const average =
    scores.length > 0
      ? roundPoints(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : null
  const total = results.students.length
  return (
    <section aria-labelledby="blask-quiz-results" className="blask-panel">
      <div className="blask-panel-head flex-wrap gap-y-1">
        <h3 id="blask-quiz-results" className="blask-act-panel__title">
          Wyniki
        </h3>
        <p className="text-sm text-blask-graphite">
          Oddało <span className="blask-num">{scores.length}</span> z{' '}
          {plural(total, '1 studenta', `${total} studentów`, `${total} studentów`)}
          {average !== null && (
            <>
              , średnio{' '}
              <span className="blask-num">
                {formatPoints(average)} / {formatPoints(results.maxPoints)} pkt
              </span>
            </>
          )}
          . {GRADING_LABEL[results.grading]}.
        </p>
      </div>
      {total === 0 ? (
        <p className="blask-act-panel__body text-blask-graphite">
          W grupie nie ma jeszcze studentów.
        </p>
      ) : (
        <Table caption="Wyniki studentów">
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col" data-numeric>
                Wynik
              </th>
              <th scope="col">Podejścia</th>
            </tr>
          </thead>
          <tbody>
            {results.students.map((student) => (
              <tr key={student.studentId}>
                <th scope="row" data-label="Student" className="font-semibold">
                  {student.displayName}
                </th>
                <td data-label="Wynik" data-numeric className="blask-num">
                  {student.score === null ? (
                    <span className="text-blask-graphite">–</span>
                  ) : (
                    <span>
                      <strong>{formatPoints(student.score)}</strong>
                      <span className="text-blask-graphite">
                        {' '}
                        / {formatPoints(results.maxPoints)}
                      </span>
                    </span>
                  )}
                </td>
                <td data-label="Podejścia">
                  {student.attempts.length === 0 ? (
                    <span className="text-blask-graphite">Bez podejścia</span>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {student.attempts.map((attempt) =>
                        attempt.submittedAt === null ? (
                          <li key={attempt.id} className="blask-chip blask-chip-line blask-num">
                            {attempt.number}: w trakcie
                          </li>
                        ) : (
                          <li key={attempt.id}>
                            <button
                              type="button"
                              className="blask-quiz-attempt-chip blask-num"
                              title={`Oddane ${meetingWhen(attempt.submittedAt, null)}`}
                              onClick={() => onReview(attempt.id)}
                            >
                              <span className="sr-only">
                                Przegląd: {student.displayName}, podejście{' '}
                              </span>
                              {attempt.number}: {formatPoints(attempt.points ?? 0)} pkt
                              {attempt.timedOut && ', po czasie'}
                            </button>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  )
}

function TeacherReview({
  groupId,
  activityId,
  attemptId,
  onClose,
}: {
  groupId: string
  activityId: string
  attemptId: string
  onClose: () => void
}) {
  const load = useCallback(
    (signal: AbortSignal) => fetchQuizAttempt(groupId, activityId, attemptId, signal),
    [groupId, activityId, attemptId],
  )
  const { state, reload } = useApiData(load)
  if (state.status === 'loading') return <PanelSkeleton label="Ładowanie podejścia…" />
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać podejścia.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <div className="flex gap-2">
          <Button variant="quiet" size="sm" onClick={reload}>
            Spróbuj ponownie
          </Button>
          <Button variant="quiet" size="sm" onClick={onClose}>
            Wróć do wyników
          </Button>
        </div>
      </BlaskNotice>
    )
  const review = state.data
  return (
    <ReviewDoc
      review={review}
      title={`${review.studentName}: podejście ${review.attempt.number}`}
      onClose={onClose}
    />
  )
}
