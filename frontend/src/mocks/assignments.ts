import { delay, http, HttpResponse } from 'msw'
import type { AssignmentGrade, Submission, SubmissionFile, SubmissionRow } from '../api/assignments'
import type { CourseActivity } from '../api/course'
import { REWARD_REASON_MAX_LENGTH } from '../api/types'
import {
  checkGrade,
  checkSubmission,
  rewardDelta,
  submissionStatus,
  submitWindow,
  tally,
} from '../pages/course/assignment/assignmentRules'
import { hasErrors } from '../pages/course/courseForm'
import {
  access,
  activityHooks,
  courseOf,
  findActivity,
  invalid,
  notFound,
  problem,
  readJson,
  type Access,
} from './course'
import { mockGroups, mockRewards, mockUsers } from './data'

// Assignments (SCRUM-44, proposed; SCRUM-45 frontend): the work handed in and its grades, kept in
// memory for the tab's life. Same rules as the contract in api/assignments.ts: a member reaches
// only their own work (and never a hidden assignment), the owner sees everyone's and grades; a
// grade sends its points to Game as a reward (mockRewards), so Kronika and the balance show it.

interface StoredFile extends SubmissionFile {
  blob: Blob
}

interface StoredWork {
  submittedAt: string | null
  text: string
  files: StoredFile[]
  grade: AssignmentGrade | null
}

/** Work by assignment id, then by student id. */
const works = new Map<string, Map<string, StoredWork>>()

function workOf(activityId: string, studentId: string): StoredWork | undefined {
  return works.get(activityId)?.get(studentId)
}

function putWork(activityId: string, studentId: string, work: StoredWork) {
  let byStudent = works.get(activityId)
  if (byStudent === undefined) {
    byStudent = new Map()
    works.set(activityId, byStudent)
  }
  byStudent.set(studentId, work)
}

/** A student's work on an assignment as the contract shows it (also read by mocks/grades.ts). */
export function toSubmission(activity: CourseActivity, studentId: string): Submission {
  const work = workOf(activity.id, studentId)
  const submittedAt = work?.submittedAt ?? null
  const grade = work?.grade ?? null
  const dueAt = activity.dueAt ?? ''
  return {
    studentId,
    status: submissionStatus(submittedAt, grade, dueAt),
    submittedAt,
    late: submittedAt !== null && submissionStatus(submittedAt, null, dueAt) === 'late',
    text: work?.text ?? '',
    files: (work?.files ?? []).map(({ id, name, size, contentType }) => ({
      id,
      name,
      size,
      contentType,
    })),
    grade,
  }
}

/** The group's students, sorted by name (also read by mocks/grades.ts). */
export function studentsOf(groupId: string): { id: string; name: string; login: string }[] {
  const group = mockGroups.find((item) => item.id === groupId)
  return (group?.members ?? [])
    .flatMap(({ studentId }) => {
      const user = mockUsers.find((candidate) => candidate.id === studentId)
      return user === undefined ? [] : [{ id: user.id, name: user.displayName, login: user.login }]
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'))
}

function toRow(activity: CourseActivity, student: { id: string; name: string; login: string }) {
  return {
    ...toSubmission(activity, student.id),
    studentName: student.name,
    studentLogin: student.login,
  } satisfies SubmissionRow
}

// ---- the course's per-caller fields and rules ----

activityHooks.view.push((activity, viewer) => {
  if (activity.kind !== 'assignment') return activity
  if (viewer.owner) {
    const rows = studentsOf(viewer.groupId).map((student) => toSubmission(activity, student.id))
    const counts = tally(rows)
    return {
      ...activity,
      submissionCounts: {
        students: counts.students,
        submitted: counts.submitted,
        graded: counts.graded,
      },
    }
  }
  const own = toSubmission(activity, viewer.userId)
  return {
    ...activity,
    myResult: {
      status: own.status,
      points: own.grade?.points ?? null,
      gradedAt: own.grade?.gradedAt ?? null,
    },
  }
})

activityHooks.checkPatch.push((activity, values) => {
  if (activity.kind !== 'assignment' || values.maxPoints === undefined) return {}
  const highest = Math.max(
    0,
    ...[...(works.get(activity.id)?.values() ?? [])].map((work) => work.grade?.points ?? 0),
  )
  return values.maxPoints < highest
    ? {
        maxPoints: `Wystawiono już ${highest} pkt; maksimum nie może być niższe.`,
      }
    : {}
})

// ---- access ----

/** The assignment for the caller, or the error: 404 for other kinds and, for members, hidden. */
function assignmentFor(caller: Access, activityId: unknown): CourseActivity | Response {
  const found = findActivity(caller.course, activityId)
  if (
    found === null ||
    found.activity.kind !== 'assignment' ||
    (found.activity.hidden && !caller.owner)
  )
    return notFound()
  return found.activity
}

/** A member endpoint: the group's student with the assignment. */
function asMember(request: Request, groupId: unknown, activityId: unknown) {
  const caller = access(request, groupId, false)
  if (caller instanceof Response) return caller
  if (caller.owner) return problem(403, 'Forbidden', 'Only a student of the group hands in work.')
  const activity = assignmentFor(caller, activityId)
  return activity instanceof Response ? activity : { caller, activity }
}

function asOwner(request: Request, groupId: unknown, activityId: unknown) {
  const caller = access(request, groupId, true)
  if (caller instanceof Response) return caller
  const activity = assignmentFor(caller, activityId)
  return activity instanceof Response ? activity : { caller, activity }
}

function fileResponse(file: StoredFile | undefined) {
  if (file === undefined) return notFound()
  return new HttpResponse(file.blob, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    },
  })
}

function storedFile(file: File): StoredFile {
  return {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    contentType: file.type || 'application/octet-stream',
    blob: file,
  }
}

function nextRewardId(): number {
  return Math.max(0, ...mockRewards.map((item) => item.id)) + 1
}

const BASE = '/api/core/groups/:groupId/course/activities/:activityId'

export const assignmentHandlers = [
  // ---- the student's own work ----

  http.get(`${BASE}/submission`, async ({ request, params }) => {
    await delay(250)
    const found = asMember(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    return HttpResponse.json(toSubmission(found.activity, found.caller.user.id))
  }),

  http.put(`${BASE}/submission`, async ({ request, params }) => {
    await delay(500)
    const found = asMember(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    const { caller, activity } = found
    const studentId = caller.user.id
    const window = submitWindow(activity, toSubmission(activity, studentId).status, Date.now())
    if (!window.open)
      return problem(
        409,
        'Conflict',
        window.reason === 'graded'
          ? 'Graded work cannot change.'
          : 'The deadline has passed and late work is not accepted.',
      )

    const form = await request.formData().catch(() => null)
    const text = form?.get('text') ?? ''
    const files = form?.getAll('files') ?? []
    const keep = form?.getAll('keepFileIds') ?? []
    if (
      typeof text !== 'string' ||
      !files.every((file) => file instanceof File) ||
      !keep.every((id) => typeof id === 'string')
    )
      return invalid({ submission: 'Send text, files and keepFileIds as multipart fields.' })
    const current = workOf(activity.id, studentId)
    const kept = (current?.files ?? []).filter((file) => keep.includes(file.id))
    if (kept.length !== new Set(keep).size) return invalid({ files: 'Unknown file to keep.' })
    const errors = checkSubmission({ text, files: files as File[], kept: kept.length })
    if (hasErrors(errors)) return invalid(errors)

    putWork(activity.id, studentId, {
      submittedAt: new Date().toISOString(),
      text: text.trim(),
      files: [...kept, ...(files as File[]).map(storedFile)],
      grade: null,
    })
    return HttpResponse.json(toSubmission(activity, studentId))
  }),

  http.delete(`${BASE}/submission`, async ({ request, params }) => {
    await delay(300)
    const found = asMember(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    const { caller, activity } = found
    const own = toSubmission(activity, caller.user.id)
    if (own.submittedAt === null) return notFound()
    const window = submitWindow(activity, own.status, Date.now())
    if (!window.open) return problem(409, 'Conflict', 'This work can no longer change.')
    works.get(activity.id)?.delete(caller.user.id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${BASE}/submission/files/:fileId`, async ({ request, params }) => {
    await delay(300)
    const found = asMember(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    const work = workOf(found.activity.id, found.caller.user.id)
    return fileResponse(work?.files.find((file) => file.id === params.fileId))
  }),

  // ---- the teacher's view ----

  http.get(`${BASE}/submissions`, async ({ request, params }) => {
    await delay(350)
    const found = asOwner(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    return HttpResponse.json(
      studentsOf(found.caller.group.id).map((student) => toRow(found.activity, student)),
    )
  }),

  http.get(`${BASE}/submissions/:studentId/files/:fileId`, async ({ request, params }) => {
    await delay(300)
    const found = asOwner(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    const member = studentsOf(found.caller.group.id).some((item) => item.id === params.studentId)
    const work = member ? workOf(found.activity.id, params.studentId as string) : undefined
    return fileResponse(work?.files.find((file) => file.id === params.fileId))
  }),

  http.put(`${BASE}/submissions/:studentId/grade`, async ({ request, params }) => {
    await delay(350)
    const found = asOwner(request, params.groupId, params.activityId)
    if (found instanceof Response) return found
    const { caller, activity } = found
    const student = studentsOf(caller.group.id).find((item) => item.id === params.studentId)
    if (student === undefined) return notFound()
    const body = (await readJson(request)) ?? {}
    const feedback = body.feedback ?? ''
    if (typeof body.points !== 'number' || typeof feedback !== 'string')
      return invalid({ points: 'Send points as a number and feedback as text.' })
    const errors = checkGrade({ points: body.points, feedback }, activity.maxPoints ?? 0)
    if (hasErrors(errors)) return invalid(errors)

    const work = workOf(activity.id, student.id) ?? {
      submittedAt: null,
      text: '',
      files: [],
      grade: null,
    }
    const before = work.grade?.rewardedPoints ?? 0
    const delta = rewardDelta(before, body.points)
    const at = new Date().toISOString()
    if (delta > 0) {
      const reason = `Zadanie: ${activity.title}`
      mockRewards.push({
        id: nextRewardId(),
        groupId: caller.group.id,
        studentId: student.id,
        points: delta,
        reason:
          reason.length > REWARD_REASON_MAX_LENGTH
            ? `${reason.slice(0, REWARD_REASON_MAX_LENGTH - 1)}…`
            : reason,
        awardedBy: caller.user.id,
        createdAt: at,
        revokedAt: null,
        revokeReason: null,
      })
    }
    putWork(activity.id, student.id, {
      ...work,
      grade: {
        points: body.points,
        feedback: feedback.trim(),
        gradedAt: at,
        gradedBy: caller.user.displayName,
        rewardedPoints: before + delta,
      },
    })
    return HttpResponse.json(toRow(activity, student))
  }),
]

// ---- seed: two assignments in g-1 with a few hand-ins ----

function seed() {
  const course = courseOf('g-1')
  const requirements = course.sections.find((item) => item.title === 'Wymagania i modelowanie')
  const scrum = course.sections.find((item) => item.title === 'Scrum w praktyce')
  if (requirements === undefined || scrum === undefined) return

  const created = '2026-11-06T08:00:00Z'
  const assignment = (
    sectionId: string,
    fields: Pick<CourseActivity, 'title' | 'summary' | 'body' | 'dueAt' | 'maxPoints'> & {
      lateAllowed: boolean
    },
  ): CourseActivity => ({
    id: crypto.randomUUID(),
    sectionId,
    kind: 'assignment',
    hidden: false,
    url: null,
    startsAt: null,
    endsAt: null,
    place: null,
    file: null,
    quiz: null,
    myResult: null,
    submissionCounts: null,
    createdAt: created,
    updatedAt: created,
    ...fields,
  })

  const stories = assignment(requirements.id, {
    title: 'Historyjki użytkownika dla produktu zespołu',
    summary: 'Pięć historyjek z kryteriami akceptacji, oddaje każdy osobno.',
    body: 'Napisz pięć historyjek użytkownika dla produktu Twojego zespołu w formacie: Jako <rola> chcę <cel>, aby <korzyść>.\n\nDo każdej dopisz co najmniej dwa kryteria akceptacji Given / When / Then. Oddaj plik PDF albo tekst wpisany tutaj.\n\nOceniam: czy historyjki są niezależne i małe (INVEST), czy kryteria da się sprawdzić i czy widać wartość dla użytkownika.',
    dueAt: '2026-11-27T22:59:00Z',
    maxPoints: 10,
    lateAllowed: true,
  })
  const report = assignment(scrum.id, {
    title: 'Raport po sprint review 1',
    summary: 'Krótki raport zespołu: co pokazaliście, co poszło nie tak, co zmieniacie.',
    body: 'Po sprint review 1 napisz krótki raport (najwyżej dwie strony): co zespół pokazał, jakie uwagi padły, co trafia do backlogu i co zmieniacie w kolejnym sprincie.\n\nDołącz zrzut tablicy zespołu albo wyeksportowany backlog (CSV). Po terminie raportów nie przyjmuję.',
    dueAt: '2026-12-11T22:59:00Z',
    maxPoints: 20,
    lateAllowed: false,
  })
  requirements.activities.splice(2, 0, stories)
  scrum.activities.splice(1, 0, report)

  const textFile = (name: string, content: string, contentType = 'text/plain'): StoredFile => {
    const blob = new Blob([content], { type: contentType })
    return { id: crypto.randomUUID(), name, size: blob.size, contentType, blob }
  }
  const handIn = (
    activity: CourseActivity,
    studentId: string,
    submittedAt: string,
    work: { text?: string; files?: StoredFile[] },
    grade?: { points: number; feedback: string; gradedAt: string },
  ) => {
    putWork(activity.id, studentId, {
      submittedAt,
      text: work.text ?? '',
      files: work.files ?? [],
      grade:
        grade === undefined
          ? null
          : { ...grade, gradedBy: 'Jan Kowalski', rewardedPoints: grade.points },
    })
    if (grade !== undefined)
      mockRewards.push({
        id: nextRewardId(),
        groupId: 'g-1',
        studentId,
        points: grade.points,
        reason: `Zadanie: ${activity.title}`,
        awardedBy: 'u-teacher',
        createdAt: grade.gradedAt,
        revokedAt: null,
        revokeReason: null,
      })
  }

  handIn(
    stories,
    'u-student2',
    '2026-11-25T18:40:00Z',
    {
      files: [
        textFile(
          'historyjki-pzielinski.txt',
          'Jako student chce widziec najblizsze spotkanie, aby nie przegapic zajec.\nGiven jestem zalogowany, When otwieram kurs, Then widze najblizsze spotkanie.\n',
        ),
      ],
    },
    {
      points: 9,
      feedback: 'Bardzo dobre kryteria akceptacji. Historyjka 4 jest za duża: podziel ją na dwie.',
      gradedAt: '2026-11-29T10:15:00Z',
    },
  )
  handIn(stories, 'u-student', '2026-11-27T20:05:00Z', {
    text: 'Jako prowadzący chcę dodać zadanie z terminem, aby studenci wiedzieli, do kiedy oddać pracę.\nGiven jestem w trybie edycji, When dodaję zadanie, Then widzę je w harmonogramie.\n\nJako student chcę oddać plik, aby prowadzący mógł go ocenić.',
    files: [
      textFile(
        'backlog-zespol-3.csv',
        'id;historyjka;priorytet\n1;Dodanie zadania;wysoki\n2;Oddanie pracy;wysoki\n',
        'text/csv',
      ),
    ],
  })
  handIn(stories, 'u-student3', '2026-11-26T21:30:00Z', {
    text: 'Historyjki w załączniku.',
    files: [textFile('historyjki-kwojcik.txt', 'Piec historyjek z kryteriami akceptacji.\n')],
  })
  handIn(stories, 'u-student4', '2026-11-29T09:10:00Z', {
    files: [textFile('historyjki-spoznione.txt', 'Historyjki oddane po terminie.\n')],
  })
  handIn(report, 'u-student6', '2026-12-01T19:00:00Z', {
    text: 'Pokazaliśmy logowanie i listę kursów. Uwaga: brak walidacji formularza. Do backlogu trafiają walidacja i testy.',
  })
}

seed()
