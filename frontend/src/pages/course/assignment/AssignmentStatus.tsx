import type { CourseActivity } from '../../../api/course'
import { STATUS_LABEL, rowDate } from './assignmentRules'

/**
 * The assignment's small graphite lines under its title on the Kurs page, as in Moodle: the
 * deadline, then the student's own status ("Ocenione: 8/10") or the teacher's count of hand-ins.
 */
export function AssignmentRowStatus({ activity }: { activity: CourseActivity }) {
  const { myResult, submissionCounts, dueAt, maxPoints } = activity
  let status: string | null = null
  if (myResult !== null)
    status =
      myResult.status === 'graded' && myResult.points !== null && maxPoints !== null
        ? `Ocenione: ${myResult.points}/${maxPoints}`
        : STATUS_LABEL[myResult.status]
  else if (submissionCounts !== null)
    // Grades given without a hand-in count as graded too, so the difference never goes below 0.
    status = `Przesłane: ${submissionCounts.submitted} z ${submissionCounts.students} · do oceny: ${Math.max(0, submissionCounts.submitted - submissionCounts.graded)}`
  if (dueAt === null && status === null) return null
  return (
    <span className="blask-asg-row">
      {dueAt !== null && <span>Termin oddania: {rowDate(dueAt)}</span>}
      {status !== null && <span>{status}</span>}
    </span>
  )
}
