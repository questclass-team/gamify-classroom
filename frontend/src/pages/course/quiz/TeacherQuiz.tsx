import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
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
import { dateTimeFormat, plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { useScrollTo } from '../../../lib/lenis'
import { putActivity, useCourseOutlet } from '../courseState'
import type { OpenWorkState } from '../grades/openWork'
import { MoodleBox } from '../moodle/MoodleParts'
import { QuizEditor } from './QuizEditor'
import { GRADING_LABEL } from './quizForm'
import { QuizDatesBox, QuizRules } from './QuizParts'
import { attemptStateText } from './quizText'
import { ReviewDoc } from './ReviewDoc'
import { formatDuration, formatGrade, roundPoints, secondsBetween } from './quizRules'

/**
 * A quiz for its teacher in the Moodle look: the same dates box and rule lines as the students
 * see, "Wyniki" with every attempt of every student (each opens its review), and the editor of
 * the questions and settings in the style of Moodle's "Pytania" page.
 */

type View = { mode: 'summary' } | { mode: 'edit' } | { mode: 'review'; attemptId: string }

function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="grid gap-3" aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-5 w-48" />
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
  const [now] = useState(() => Date.now())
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

  if (setup.state.status === 'loading') return <LoadingBlock label="Ładowanie testu…" />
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
      <div ref={rootRef} className="blask-quiz">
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
      <div ref={rootRef} className="blask-quiz">
        <TeacherReview
          groupId={groupId}
          activityId={activity.id}
          attemptId={view.attemptId}
          onClose={() => go({ mode: 'summary' })}
        />
      </div>
    )

  return (
    <div ref={rootRef} className="blask-quiz blask-quiz-page">
      <QuizDatesBox activity={activity} now={now} />
      {activity.quiz !== null && <QuizRules quiz={activity.quiz} />}
      <p className="blask-quiz-editor__top">
        Pytania: <span className="blask-num">{quiz.questions.length}</span> · Maksymalna ocena:{' '}
        <span className="blask-num">{formatGrade(quiz.maxPoints)}</span>
      </p>
      {quiz.questions.length === 0 && (
        <MoodleBox tone="info">
          Do tego testu nie dodano jeszcze pytań. Studenci widzą test, ale nie mogą go rozpocząć.
        </MoodleBox>
      )}
      <div>
        <Button variant="outline" onClick={() => go({ mode: 'edit' })}>
          <PenIcon />
          Edytuj pytania i ustawienia
        </Button>
      </div>

      <section aria-labelledby="blask-quiz-results" className="blask-quiz-results">
        <h2 id="blask-quiz-results" className="blask-mdl-h2">
          Wyniki
        </h2>
        {results.state.status === 'loading' ? (
          <LoadingBlock label="Ładowanie wyników…" />
        ) : results.state.status === 'error' ? (
          <BlaskNotice tone="error" title="Nie udało się wczytać wyników.">
            <p className="text-sm">{apiErrorMessage(results.state.error)}</p>
            <Button variant="quiet" size="sm" className="self-start" onClick={results.reload}>
              Spróbuj ponownie
            </Button>
          </BlaskNotice>
        ) : (
          <ResultsTable
            results={results.state.data}
            onReview={(attemptId) => go({ mode: 'review', attemptId })}
          />
        )}
      </section>
    </div>
  )
}

/** Moodle's results report: one row per attempt, students without one listed too. */
function ResultsTable({
  results,
  onReview,
}: {
  results: QuizResults
  onReview: (attemptId: string) => void
}) {
  const scores = results.students.flatMap((student) =>
    student.score === null ? [] : [student.score],
  )
  const attempts = results.students.reduce((sum, student) => sum + student.attempts.length, 0)
  const average =
    scores.length > 0
      ? roundPoints(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : null
  const total = results.students.length
  const max = formatGrade(results.maxPoints)
  if (total === 0) return <p className="text-blask-graphite">W grupie nie ma jeszcze studentów.</p>
  return (
    <>
      <p className="blask-quiz-results__line">
        Podejścia: <span className="blask-num">{attempts}</span> · Ukończyło{' '}
        <span className="blask-num">{scores.length}</span> z{' '}
        {plural(total, '1 studenta', `${total} studentów`, `${total} studentów`)}
        {average !== null && (
          <>
            {' '}
            · Średnia ocena:{' '}
            <span className="blask-num">
              {formatGrade(average)}/{max}
            </span>
          </>
        )}{' '}
        · Metoda oceniania: {GRADING_LABEL[results.grading]}
      </p>
      <div
        className="blask-quiz-table-wrap"
        role="region"
        aria-labelledby="blask-quiz-results"
        tabIndex={0}
      >
        <table className="blask-quiz-table blask-quiz-table--results">
          <thead>
            <tr>
              <th scope="col">Imię i nazwisko</th>
              <th scope="col">Stan</th>
              <th scope="col">Rozpoczęto</th>
              <th scope="col">Ukończono</th>
              <th scope="col">Czas</th>
              <th scope="col" data-numeric>
                Ocena/{max}
              </th>
              <th scope="col">Przegląd</th>
            </tr>
          </thead>
          <tbody>
            {results.students.map((student) =>
              student.attempts.length === 0 ? (
                <tr key={student.studentId} data-empty>
                  <th scope="row">{student.displayName}</th>
                  <td data-label="Stan" className="text-blask-graphite">
                    Brak próby
                  </td>
                  <td data-label="Rozpoczęto">–</td>
                  <td data-label="Ukończono">–</td>
                  <td data-label="Czas">–</td>
                  <td data-label={`Ocena/${max}`} data-numeric>
                    –
                  </td>
                  <td data-label="Przegląd">–</td>
                </tr>
              ) : (
                <Fragment key={student.studentId}>
                  {student.attempts.map((attempt) => {
                    const done = attempt.submittedAt !== null
                    // Which attempt gives the final grade, when there is more than one.
                    const counted =
                      done && student.attempts.length > 1 && attempt.points === student.score
                    return (
                      <tr key={attempt.id}>
                        <th scope="row">
                          {student.displayName}
                          <span className="blask-quiz-table__sub">Próba {attempt.number}</span>
                        </th>
                        <td data-label="Stan">{attemptStateText(attempt)}</td>
                        <td data-label="Rozpoczęto" className="blask-num">
                          {dateTimeFormat.format(new Date(attempt.startedAt))}
                        </td>
                        <td data-label="Ukończono" className="blask-num">
                          {done ? dateTimeFormat.format(new Date(attempt.submittedAt!)) : '–'}
                        </td>
                        <td data-label="Czas">
                          {done
                            ? formatDuration(
                                secondsBetween(attempt.startedAt, attempt.submittedAt!),
                              )
                            : '–'}
                        </td>
                        <td data-label={`Ocena/${max}`} data-numeric>
                          <span>
                            <span className="blask-num">
                              {done ? formatGrade(attempt.points ?? 0) : '–'}
                            </span>
                            {counted && (
                              <span className="blask-quiz-table__sub">ocena końcowa</span>
                            )}
                          </span>
                        </td>
                        <td data-label="Przegląd">
                          {done ? (
                            <button
                              type="button"
                              className="blask-mdl-link blask-quiz-linkbtn"
                              onClick={() => onReview(attempt.id)}
                            >
                              Przegląd próby
                              <span className="sr-only">
                                {' '}
                                {attempt.number}: {student.displayName}
                              </span>
                            </button>
                          ) : (
                            <span className="text-blask-graphite">W toku</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </Fragment>
              ),
            )}
          </tbody>
        </table>
      </div>
    </>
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
  if (state.status === 'loading') return <LoadingBlock label="Ładowanie próby…" />
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać próby.">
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
      title={`Przegląd próby ${review.attempt.number}: ${review.studentName}`}
      studentName={review.studentName}
      onClose={onClose}
    />
  )
}
