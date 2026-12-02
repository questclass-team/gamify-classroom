import type { SubmissionStatus } from '../../../api/assignments'
import type { CourseActivity } from '../../../api/course'
import { STATUS_LABEL } from './assignmentRules'

/** The kit's status chips: to do outlined, handed in cobalt, late raspberry, graded lit. */
const CHIP: Record<SubmissionStatus, string> = {
  none: 'blask-chip-todo',
  submitted: 'blask-chip-cobalt',
  late: 'blask-chip-overdue',
  graded: 'blask-chip-done',
}

/** A submission's status as a chip; with a grade "Ocenione 9/10". */
export function StatusChip({
  status,
  points,
  maxPoints,
}: {
  status: SubmissionStatus
  points?: number | null
  maxPoints?: number | null
}) {
  return (
    <span className={`blask-chip ${CHIP[status]}`}>
      {STATUS_LABEL[status]}
      {status === 'graded' && points != null && maxPoints != null && (
        <span className="blask-num">
          {points}/{maxPoints}
          <span className="sr-only"> pkt</span>
        </span>
      )}
    </span>
  )
}

/**
 * The assignment's state in its Przegląd row: a student's own status (with the points once
 * graded), the teacher's count of hand-ins.
 */
export function AssignmentRowStatus({ activity }: { activity: CourseActivity }) {
  const { myResult, submissionCounts } = activity
  if (myResult !== null)
    return (
      <StatusChip
        status={myResult.status}
        points={myResult.points}
        maxPoints={activity.maxPoints}
      />
    )
  if (submissionCounts === null) return null
  return (
    <span className="blask-chip blask-chip-line">
      <span className="sr-only">Oddane prace: </span>
      <span className="blask-num">
        {submissionCounts.submitted}/{submissionCounts.students}
      </span>
      <span aria-hidden="true">oddało</span>
    </span>
  )
}
