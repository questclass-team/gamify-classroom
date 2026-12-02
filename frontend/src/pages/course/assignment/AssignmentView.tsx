import type { Course, CourseActivity } from '../../../api/course'
import { longDateTime } from '../courseDates'
import { ActPanel } from '../CourseParts'
import { StudentWork } from './StudentWork'
import { TeacherSubmissions } from './TeacherSubmissions'

/**
 * An assignment on the activity page (SCRUM-45, from the lab's AktywnoscSubmit and
 * TeacherSubmissions): the instructions, then the student's own work or the teacher's list of
 * everyone's work with grading.
 */
export function AssignmentView({ course, activity }: { course: Course; activity: CourseActivity }) {
  const paragraphs = (activity.body ?? '').split(/\n\s*\n/).filter((part) => part.trim() !== '')
  return (
    <div className="grid gap-5">
      <ActPanel id="blask-assign-brief" title="Polecenie">
        {paragraphs.length === 0 ? (
          <p className="text-blask-graphite">Prowadzący nie dodał jeszcze polecenia.</p>
        ) : (
          <div className="blask-doc">
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line">
                {paragraph.trim()}
              </p>
            ))}
          </div>
        )}
      </ActPanel>
      {course.canEdit ? (
        <TeacherSubmissions course={course} activity={activity} />
      ) : (
        <StudentWork course={course} activity={activity} />
      )}
    </div>
  )
}

/** The assignment's lines in the activity page's "Szczegóły". */
export function AssignmentFacts({ activity }: { activity: CourseActivity }) {
  return (
    <>
      {activity.dueAt !== null && (
        <div>
          <dt>Termin oddania</dt>
          <dd>{longDateTime(activity.dueAt)}</dd>
        </div>
      )}
      <div>
        <dt>Punkty</dt>
        <dd className="blask-num">{activity.maxPoints ?? 0} pkt</dd>
      </div>
      <div>
        <dt>Po terminie</dt>
        <dd>{activity.lateAllowed ? 'Przyjmowane, oznaczone jako spóźnione' : 'Nieprzyjmowane'}</dd>
      </div>
      {activity.submissionCounts !== null && (
        <div>
          <dt>Oddane prace</dt>
          <dd>
            <span className="blask-num">{activity.submissionCounts.submitted}</span> z{' '}
            <span className="blask-num">{activity.submissionCounts.students}</span>, ocenione:{' '}
            <span className="blask-num">{activity.submissionCounts.graded}</span>
          </dd>
        </div>
      )}
    </>
  )
}
