import { useMemo, useRef } from 'react'
import type { QuizAttemptReview } from '../../../api/quizzes'
import { MoodleSummary } from '../moodle/MoodleParts'
import { CorrectAnswer, QuestionInfo, QuizNav, ReviewOptions } from './QuizParts'
import { attemptRows, chooseText, reviewQuestionState, reviewStateText } from './quizText'
import { formatGrade } from './quizRules'
import { useActiveQuestion, useJumpToQuestion } from './useQuizNavigation'

/**
 * The review of a submitted attempt, as Moodle shows it (6-przeglad-proby.png): the summary table,
 * then each question as an info box beside the question box with the chosen options marked and
 * "Poprawna odpowiedź to: …", the navigation panel and "Zakończ przegląd". The teacher's review
 * adds the student's name on top.
 */
export function ReviewDoc({
  review,
  title,
  studentName,
  onClose,
}: {
  review: QuizAttemptReview
  /** For readers only: "Przegląd próby 1". */
  title: string
  studentName?: string
  onClose: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const ids = useMemo(() => review.questions.map((question) => question.id), [review])
  const active = useActiveQuestion(rootRef, ids)
  const jump = useJumpToQuestion(rootRef)
  const states = review.questions.map((question) => ({
    id: question.id,
    state: reviewQuestionState(question),
  }))
  const rows = attemptRows(review.attempt, review.maxPoints)
  const close = (
    <button type="button" className="blask-mdl-link blask-quiz-linkbtn" onClick={onClose}>
      Zakończ przegląd
    </button>
  )

  return (
    <div ref={rootRef} className="blask-quiz-layout">
      <article aria-labelledby="blask-review-title" className="blask-quiz-main">
        <h2 id="blask-review-title" className="sr-only">
          {title}
        </h2>
        <MoodleSummary
          className="blask-quiz-review-summary"
          rows={
            studentName === undefined ? rows : [{ label: 'Student', value: studentName }, ...rows]
          }
        />
        {review.questions.map((question, index) => {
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
                status={reviewStateText(state)}
                points={`Punkty: ${formatGrade(question.awarded)} z ${formatGrade(question.points)}`}
              />
              <div className="blask-quiz-qcol">
                <div className="blask-quiz-qbox">
                  <p className="blask-quiz-qbox__prompt">{question.prompt}</p>
                  <p className="blask-quiz-choices__legend">{chooseText(question.type)}</p>
                  <ReviewOptions question={question} />
                </div>
                <CorrectAnswer question={question} />
              </div>
            </section>
          )
        })}
        <div className="blask-quiz-review-end">{close}</div>
      </article>
      <QuizNav states={states} active={active} onJump={jump} footer={close} />
    </div>
  )
}
