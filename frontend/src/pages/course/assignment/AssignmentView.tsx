import type { Course, CourseActivity } from '../../../api/course'
import { longDateTime } from '../courseDates'
import { MoodleBox, MoodleDates, type MoodleDate } from '../moodle/MoodleParts'
import { StudentWork } from './StudentWork'
import { TeacherSubmissions } from './TeacherSubmissions'

/**
 * An assignment on the activity page in the Moodle 4 look (SCRUM-41, from SCRUM-45): the dates
 * and the instructions in one box, then the student's submission status and feedback, or the
 * teacher's grading summary and table.
 */
export function AssignmentView({ course, activity }: { course: Course; activity: CourseActivity }) {
  const paragraphs = (activity.body ?? '').split(/\n\s*\n/).filter((part) => part.trim() !== '')
  const dates: MoodleDate[] = [
    ...(activity.dueAt !== null
      ? [{ label: 'Termin oddania', value: longDateTime(activity.dueAt) }]
      : []),
    {
      label: 'Oddanie po terminie',
      value: activity.lateAllowed ? 'dozwolone (oznaczane jako spóźnione)' : 'niedozwolone',
    },
  ]
  return (
    <div className="blask-asg">
      <MoodleBox className="blask-asg-intro">
        <MoodleDates items={dates} />
        <hr className="blask-asg-rule" />
        {activity.summary.trim() !== '' && (
          <p className="blask-asg-summary">{activity.summary.trim()}</p>
        )}
        {paragraphs.length === 0 ? (
          <p className="text-blask-graphite">Prowadzący nie dodał jeszcze polecenia.</p>
        ) : (
          <div className="blask-asg-brief">
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph.trim()}</p>
            ))}
          </div>
        )}
      </MoodleBox>
      {course.canEdit ? (
        <TeacherSubmissions course={course} activity={activity} />
      ) : (
        <StudentWork course={course} activity={activity} />
      )}
    </div>
  )
}
