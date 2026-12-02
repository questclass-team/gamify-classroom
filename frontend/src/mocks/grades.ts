import { delay, http, HttpResponse } from 'msw'
import type { CourseActivity } from '../api/course'
import type { GradeEntry, GradeSection, Gradebook, MyGrades } from '../api/grades'
import { isoDay } from '../pages/course/courseDates'
import { buildGradesCsv, gradesFileName } from '../pages/course/grades/gradesRules'
import { studentsOf, toSubmission } from './assignments'
import { access, problem, type Access } from './course'
import type { MockGroup } from './data'
import { quizStanding } from './quizzes'

// The gradebook (SCRUM-48, proposed; SCRUM-49 frontend), computed on every read from the
// assignment work (mocks/assignments.ts) and the quiz attempts (mocks/quizzes.ts) like Core will:
// nothing is stored here, so a grade saved in the app or a quiz just submitted shows at once.
// Rules of api/grades.ts: the owner reads everyone's grades and the CSV, a member only their own.

/** The graded activities the caller may see, by section in course order. */
function gradedActivities(
  caller: Access,
): { section: GradeSection; activities: CourseActivity[] }[] {
  return caller.course.sections.flatMap((section) => {
    const activities = section.activities.filter(
      (activity) =>
        (activity.kind === 'assignment' || activity.kind === 'quiz') &&
        (activity.maxPoints ?? 0) > 0 &&
        (caller.owner || !activity.hidden),
    )
    if (activities.length === 0) return []
    return [
      {
        section: {
          sectionId: section.id,
          title: section.title,
          items: activities.map((activity) => ({
            activityId: activity.id,
            kind: activity.kind as 'assignment' | 'quiz',
            title: activity.title,
            maxPoints: activity.maxPoints ?? 0,
            dueAt: activity.dueAt,
            hidden: activity.hidden,
          })),
        },
        activities,
      },
    ]
  })
}

function entryOf(
  activity: CourseActivity,
  group: MockGroup,
  studentId: string,
  now: number,
): GradeEntry {
  const overdue = !activity.hidden && activity.dueAt !== null && Date.parse(activity.dueAt) < now
  if (activity.kind === 'quiz') {
    const standing = quizStanding(activity, group, studentId)
    return {
      activityId: activity.id,
      status: standing.points === null ? 'none' : 'graded',
      points: standing.points,
      missing: standing.points === null && overdue,
      late: false,
      submittedAt: standing.submittedAt,
      gradedAt: standing.submittedAt,
      gradedBy: null,
      feedback: '',
      attemptId: standing.attemptId,
    }
  }
  const work = toSubmission(activity, studentId)
  return {
    activityId: activity.id,
    status: work.status,
    points: work.grade?.points ?? null,
    missing: work.status === 'none' && overdue,
    late: work.late,
    submittedAt: work.submittedAt,
    gradedAt: work.grade?.gradedAt ?? null,
    gradedBy: work.grade?.gradedBy ?? null,
    feedback: work.grade?.feedback ?? '',
    attemptId: null,
  }
}

function gradebookOf(caller: Access): Gradebook {
  const graded = gradedActivities(caller)
  const now = Date.now()
  return {
    groupId: caller.group.id,
    groupName: caller.group.name,
    sections: graded.map((item) => item.section),
    students: studentsOf(caller.group.id).map((student) => ({
      studentId: student.id,
      displayName: student.name,
      login: student.login,
      entries: graded.flatMap(({ activities }) =>
        activities.map((activity) => entryOf(activity, caller.group, student.id, now)),
      ),
    })),
  }
}

const BASE = '/api/core/groups/:groupId/course/grades'

export const gradeHandlers = [
  http.get(BASE, async ({ request, params }) => {
    await delay(350)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    return HttpResponse.json(gradebookOf(caller))
  }),

  http.get(`${BASE}/me`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, false)
    if (caller instanceof Response) return caller
    if (caller.owner) return problem(403, 'Forbidden', 'Only a student of the group has grades.')
    const graded = gradedActivities(caller)
    const now = Date.now()
    return HttpResponse.json<MyGrades>({
      groupId: caller.group.id,
      sections: graded.map((item) => item.section),
      entries: graded.flatMap(({ activities }) =>
        activities.map((activity) => entryOf(activity, caller.group, caller.user.id, now)),
      ),
    })
  }),

  http.get(`${BASE}/export.csv`, async ({ request, params }) => {
    await delay(450)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const name = gradesFileName(caller.group.name, isoDay(new Date()))
    return new HttpResponse(buildGradesCsv(gradebookOf(caller)), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}"`,
      },
    })
  }),
]
