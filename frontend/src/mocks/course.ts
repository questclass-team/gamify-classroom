import { delay, http, HttpResponse } from 'msw'
import {
  ACTIVITY_KINDS,
  BANNER_MAX_BYTES,
  BANNER_TYPES,
  type ActivityKind,
  type Course,
  type CourseActivity,
  type CourseAnnouncement,
  type CourseBreak,
  type CourseDetailsRequest,
  type CourseSection,
} from '../api/course'
import { NEW_QUIZ_INFO } from '../api/quizzes'
import type { Banner, CurrentUser, ProblemDetails } from '../api/types'
import {
  checkActivity,
  checkActivityFile,
  checkAnnouncement,
  checkCourseDetails,
  checkSection,
  hasErrors,
  type ActivityValues,
  type Errors,
} from '../pages/course/courseForm'
import { mockGroups, mockUsers, type MockGroup } from './data'
import { readMockBearer } from './jwt'

// The course of a group (SCRUM-42, proposed; SCRUM-43 frontend): created lazily, kept in memory
// for the tab's life. Rules as in the contract: the owner (the group's teacher) reads everything
// and edits; a member (a student in the group) reads without hidden activities; an admin gets
// 403, a student calling an owner endpoint 403, anyone else 404. Banners are served from blob:
// URLs here (the real service stores them under /api/core/media/banners/…); activity files are
// streamed only through GET …/activities/{id}/file.

export interface MockCourse {
  about: string
  code: string
  startsOn: string | null
  endsOn: string | null
  breaks: CourseBreak[]
  banner: Banner | null
  sections: CourseSection[]
  announcements: CourseAnnouncement[]
}

const courses = new Map<string, MockCourse>()
/** Activity files by activity id. */
const files = new Map<string, Blob>()

function emptyCourse(): MockCourse {
  return {
    about: '',
    code: '',
    startsOn: null,
    endsOn: null,
    breaks: [],
    banner: null,
    sections: [],
    announcements: [],
  }
}

export function courseOf(groupId: string): MockCourse {
  let course = courses.get(groupId)
  if (course === undefined) {
    course = emptyCourse()
    courses.set(groupId, course)
  }
  return course
}

/** The banner items of GET /groups and /me/groups carry (null until the teacher sets one). */
export function mockCourseBanner(groupId: string): Banner | null {
  return courses.get(groupId)?.banner ?? null
}

/** Every activity of the group's course (hidden ones too), for the per-user agenda (SCRUM-51). */
export function mockCourseActivities(groupId: string): CourseActivity[] {
  return courses.get(groupId)?.sections.flatMap((section) => section.activities) ?? []
}

// ---- access ----

export function problem(status: number, title: string, detail: string) {
  return HttpResponse.json<ProblemDetails>(
    { title, status, detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/** 400 with the field messages under PascalCase keys, like Core's validation problems. */
export function invalid(errors: Errors<string>) {
  const entries = Object.entries(errors).flatMap(([key, message]) =>
    message === undefined ? [] : [[key.charAt(0).toUpperCase() + key.slice(1), [message]]],
  )
  return HttpResponse.json<ProblemDetails>(
    { title: 'Validation Failed', status: 400, errors: Object.fromEntries(entries) },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

export interface Access {
  user: CurrentUser
  group: MockGroup
  course: MockCourse
  owner: boolean
}

/** The caller and the course, or the error response; `ownerOnly` for the endpoints that edit. */
export function access(request: Request, groupId: unknown, ownerOnly: boolean): Access | Response {
  const userId = readMockBearer(request.headers.get('Authorization'))
  const user = mockUsers.find((candidate) => candidate.id === userId)
  if (user === undefined) return problem(401, 'Unauthorized', 'Missing or expired token.')
  if (user.role === 'admin' || (ownerOnly && user.role !== 'teacher'))
    return problem(403, 'Forbidden', 'Requires the teacher of the group.')
  const group = mockGroups.find((candidate) => candidate.id === groupId)
  const owner = group?.teacherId === user.id
  const member = group?.members.some((item) => item.studentId === user.id) === true
  if (group === undefined || !(owner || (user.role === 'student' && member)))
    return problem(404, 'Not Found', 'Group not found.')
  return { user, group, course: courseOf(group.id), owner }
}

export const notFound = () => problem(404, 'Not Found', 'Not found.')

/** Who looks at an activity, for the per-caller fields. */
export interface ActivityViewer {
  userId: string
  groupId: string
  owner: boolean
}

/**
 * Hooks of the later parts (SCRUM-45 assignments, SCRUM-47 quizzes) into these handlers, filled
 * from their own mocks: `view` adds the per-caller fields (myResult, submissionCounts) to every
 * activity sent; `checkPatch` adds rules to PATCH …/activities/{id} (errors → 400).
 */
export const activityHooks = {
  view: [] as ((activity: CourseActivity, viewer: ActivityViewer) => CourseActivity)[],
  checkPatch: [] as ((activity: CourseActivity, values: ActivityValues) => Errors<string>)[],
}

function shown({ user, group, owner }: Access, activity: CourseActivity): CourseActivity {
  const viewer = { userId: user.id, groupId: group.id, owner }
  return activityHooks.view.reduce((current, view) => view(current, viewer), activity)
}

function toCourse(caller: Access): Course {
  const { group, course, owner } = caller
  const teacher = mockUsers.find((user) => user.id === group.teacherId)
  return {
    groupId: group.id,
    name: group.name,
    teacherName: teacher?.displayName ?? '',
    about: course.about,
    code: course.code,
    startsOn: course.startsOn,
    endsOn: course.endsOn,
    breaks: course.breaks,
    banner: course.banner,
    sections: course.sections.map((section) => ({
      ...section,
      activities: (owner
        ? section.activities
        : section.activities.filter((activity) => !activity.hidden)
      ).map((activity) => shown(caller, activity)),
    })),
    announcements: course.announcements.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
    // Core's rule: an archived group is read-only, so even its teacher gets no editing.
    canEdit: owner && group.archivedAt === null,
  }
}

export function findActivity(course: MockCourse, activityId: unknown) {
  for (const section of course.sections) {
    const index = section.activities.findIndex((activity) => activity.id === activityId)
    if (index >= 0) return { section, index, activity: section.activities[index]! }
  }
  return null
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null)
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null
}

/**
 * A string field: trimmed, undefined when absent, '' for JSON null (clears an optional field such
 * as a meeting's end or room), null when it is not a string.
 */
function text(body: Record<string, unknown>, key: string): string | undefined | null {
  const value = body[key]
  if (value === undefined) return undefined
  if (value === null) return ''
  return typeof value === 'string' ? value.trim() : null
}

function now(): string {
  return new Date().toISOString()
}

// ---- activities ----

/** The kind-specific values sent in a JSON body or a form (strings only; null = wrong type). */
function activityValues(
  read: (key: string) => string | undefined | null,
  kind: ActivityKind,
  body: Record<string, unknown> = {},
) {
  const values: ActivityValues = {}
  const wrong: string[] = []
  const take = (key: keyof ActivityValues) => {
    const value = read(key)
    if (value === null) wrong.push(key)
    else if (value !== undefined) (values as Record<string, string>)[key] = value
  }
  take('title')
  take('summary')
  if (kind === 'page' || kind === 'assignment') take('body')
  if (kind === 'link' || kind === 'meeting') take('url')
  if (kind === 'meeting') {
    take('startsAt')
    take('endsAt')
    take('place')
    if (values.endsAt === '') values.endsAt = null
    if (values.url === '') values.url = null
  }
  if (kind === 'assignment') {
    take('dueAt')
    // Not strings: the JSON number and boolean as they are, anything else is the wrong type.
    if (body.maxPoints !== undefined) {
      if (typeof body.maxPoints === 'number') values.maxPoints = body.maxPoints
      else wrong.push('maxPoints')
    }
    if (body.lateAllowed !== undefined) {
      if (typeof body.lateAllowed === 'boolean') values.lateAllowed = body.lateAllowed
      else wrong.push('lateAllowed')
    }
  }
  return { values, wrong }
}

function newActivity(
  sectionId: string,
  kind: ActivityKind,
  values: ActivityValues,
  hidden: boolean,
): CourseActivity {
  const at = now()
  return {
    id: crypto.randomUUID(),
    sectionId,
    kind,
    title: values.title ?? '',
    summary: values.summary ?? '',
    hidden,
    body: kind === 'page' || kind === 'assignment' ? (values.body ?? '') : null,
    url: kind === 'link' || kind === 'meeting' ? (values.url ?? null) : null,
    startsAt: kind === 'meeting' ? (values.startsAt ?? null) : null,
    endsAt: kind === 'meeting' ? (values.endsAt ?? null) : null,
    place: kind === 'meeting' ? (values.place ?? '') : null,
    file: null,
    dueAt: kind === 'assignment' ? (values.dueAt ?? null) : null,
    maxPoints: kind === 'assignment' ? (values.maxPoints ?? null) : kind === 'quiz' ? 0 : null,
    lateAllowed: kind === 'assignment' ? (values.lateAllowed ?? false) : null,
    quiz: kind === 'quiz' ? NEW_QUIZ_INFO : null,
    myResult: null,
    submissionCounts: null,
    createdAt: at,
    updatedAt: at,
  }
}

function storeFile(activity: CourseActivity, file: File): CourseActivity {
  files.set(activity.id, file)
  return {
    ...activity,
    file: {
      name: file.name,
      size: file.size,
      contentType: file.type || 'application/octet-stream',
    },
    updatedAt: now(),
  }
}

function readHidden(value: unknown): boolean | null {
  if (value === undefined || value === null) return false
  if (typeof value === 'boolean') return value
  if (value === 'true' || value === 'false') return value === 'true'
  return null
}

function readFocus(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number(value)
  return typeof value !== 'object' && Number.isFinite(number) && number >= 0 && number <= 1
    ? number
    : null
}

const BASE = '/api/core/groups/:groupId/course'

export const courseHandlers = [
  http.get(BASE, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, false)
    return caller instanceof Response ? caller : HttpResponse.json(toCourse(caller))
  }),

  http.put(BASE, async ({ request, params }) => {
    await delay(350)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const body = await readJson(request)
    const breaks = body?.breaks
    const details: CourseDetailsRequest | null =
      body !== null &&
      typeof body.about === 'string' &&
      typeof body.code === 'string' &&
      (body.startsOn === null || typeof body.startsOn === 'string') &&
      (body.endsOn === null || typeof body.endsOn === 'string') &&
      Array.isArray(breaks) &&
      breaks.every(
        (item: Record<string, unknown>) =>
          typeof item?.startsOn === 'string' &&
          typeof item.endsOn === 'string' &&
          typeof item.label === 'string',
      )
        ? {
            about: body.about.trim(),
            code: body.code.trim(),
            startsOn: body.startsOn as string | null,
            endsOn: body.endsOn as string | null,
            breaks: (breaks as CourseBreak[]).map(({ startsOn, endsOn, label }) => ({
              startsOn,
              endsOn,
              label: label.trim(),
            })),
          }
        : null
    if (details === null) return invalid({ about: 'Invalid course details.' })
    const errors = checkCourseDetails(details)
    if (hasErrors(errors)) return invalid(errors)
    Object.assign(caller.course, details, {
      breaks: details.breaks.toSorted((a, b) => a.startsOn.localeCompare(b.startsOn)),
    })
    return HttpResponse.json(toCourse(caller))
  }),

  // ---- banner ----

  http.put(`${BASE}/banner`, async ({ request, params }) => {
    await delay(500)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const form = await request.formData()
    const file = form.get('file')
    if (
      !(file instanceof File) ||
      !(BANNER_TYPES as readonly string[]).includes(file.type) ||
      file.size > BANNER_MAX_BYTES
    )
      return invalid({ file: 'Banner must be a PNG, JPEG or WebP image up to 2 MB.' })
    const focusX = form.has('focusX') ? readFocus(form.get('focusX')) : 0.5
    const focusY = form.has('focusY') ? readFocus(form.get('focusY')) : 0.5
    if (focusX === null || focusY === null)
      return invalid({ focusX: 'Focus must be between 0 and 1.' })
    const previous = caller.course.banner?.url
    if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous)
    caller.course.banner = { url: URL.createObjectURL(file), focusX, focusY }
    return HttpResponse.json(caller.course.banner)
  }),

  http.patch(`${BASE}/banner`, async ({ request, params }) => {
    await delay(250)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    if (caller.course.banner === null) return notFound()
    const body = await readJson(request)
    const focusX = readFocus(body?.focusX)
    const focusY = readFocus(body?.focusY)
    if (focusX === null || focusY === null)
      return invalid({ focusX: 'Focus must be between 0 and 1.' })
    caller.course.banner = { ...caller.course.banner, focusX, focusY }
    return HttpResponse.json(caller.course.banner)
  }),

  http.delete(`${BASE}/banner`, async ({ request, params }) => {
    await delay(250)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const previous = caller.course.banner?.url
    if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous)
    caller.course.banner = null
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- sections ----

  http.post(`${BASE}/sections`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const body = (await readJson(request)) ?? {}
    const title = text(body, 'title')
    const summary = text(body, 'summary')
    if (title === null || summary === null) return invalid({ title: 'Invalid section.' })
    const errors = checkSection({ title, summary }, false)
    if (hasErrors(errors)) return invalid(errors)
    const section: CourseSection = {
      id: crypto.randomUUID(),
      title: title ?? '',
      summary: summary ?? '',
      activities: [],
    }
    caller.course.sections.push(section)
    return HttpResponse.json(section, { status: 201 })
  }),

  http.put(`${BASE}/sections/order`, async ({ request, params }) => {
    await delay(250)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const ids = (await readJson(request))?.sectionIds
    const { sections } = caller.course
    if (
      !Array.isArray(ids) ||
      ids.length !== sections.length ||
      new Set(ids).size !== ids.length ||
      !sections.every((section) => ids.includes(section.id))
    )
      return invalid({ sectionIds: 'Send every section id once.' })
    caller.course.sections = ids.map((id) => sections.find((section) => section.id === id)!)
    return HttpResponse.json(caller.course.sections)
  }),

  http.patch(`${BASE}/sections/:sectionId`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const section = caller.course.sections.find((item) => item.id === params.sectionId)
    if (section === undefined) return notFound()
    const body = (await readJson(request)) ?? {}
    const title = text(body, 'title')
    const summary = text(body, 'summary')
    if (title === null || summary === null) return invalid({ title: 'Invalid section.' })
    const errors = checkSection({ title, summary }, true)
    if (hasErrors(errors)) return invalid(errors)
    if (title !== undefined) section.title = title
    if (summary !== undefined) section.summary = summary
    return HttpResponse.json(section)
  }),

  http.delete(`${BASE}/sections/:sectionId`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const section = caller.course.sections.find((item) => item.id === params.sectionId)
    if (section === undefined) return notFound()
    for (const activity of section.activities) files.delete(activity.id)
    caller.course.sections = caller.course.sections.filter((item) => item !== section)
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- activities ----

  http.post(`${BASE}/sections/:sectionId/activities`, async ({ request, params }) => {
    await delay(400)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const section = caller.course.sections.find((item) => item.id === params.sectionId)
    if (section === undefined) return notFound()

    if (request.headers.get('Content-Type')?.startsWith('multipart/form-data')) {
      const form = await request.formData()
      if (form.get('kind') !== 'file') return invalid({ kind: 'Multipart is for file activities.' })
      const read = (key: string) => {
        const value = form.get(key)
        return value === null ? undefined : typeof value === 'string' ? value.trim() : null
      }
      const { values, wrong } = activityValues(read, 'file')
      const hidden = readHidden(form.get('hidden') ?? undefined)
      const file = form.get('file')
      const errors = checkActivity('file', values, false)
      errors.file = file instanceof File ? checkActivityFile(file) : 'Send a file.'
      if (wrong.length > 0 || hidden === null) return invalid({ title: 'Invalid activity.' })
      if (hasErrors(errors)) return invalid(errors)
      const activity = storeFile(newActivity(section.id, 'file', values, hidden), file as File)
      section.activities.push(activity)
      return HttpResponse.json(shown(caller, activity), { status: 201 })
    }

    const body = (await readJson(request)) ?? {}
    const kind = body.kind as ActivityKind
    if (kind === 'file' || !ACTIVITY_KINDS.includes(kind))
      return invalid({ kind: 'Kind must be page, link, meeting or assignment (file: multipart).' })
    const { values, wrong } = activityValues((key) => text(body, key), kind, body)
    const hidden = readHidden(body.hidden)
    if (wrong.length > 0 || hidden === null) return invalid({ title: 'Invalid activity.' })
    const errors = checkActivity(kind, values, false)
    if (hasErrors(errors)) return invalid(errors)
    const activity = newActivity(section.id, kind, values, hidden)
    section.activities.push(activity)
    return HttpResponse.json(shown(caller, activity), { status: 201 })
  }),

  http.put(`${BASE}/sections/:sectionId/activities/order`, async ({ request, params }) => {
    await delay(250)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const section = caller.course.sections.find((item) => item.id === params.sectionId)
    if (section === undefined) return notFound()
    const ids = (await readJson(request))?.activityIds
    const { activities } = section
    if (
      !Array.isArray(ids) ||
      ids.length !== activities.length ||
      new Set(ids).size !== ids.length ||
      !activities.every((activity) => ids.includes(activity.id))
    )
      return invalid({ activityIds: 'Send every activity id of the section once.' })
    section.activities = ids.map((id) => activities.find((activity) => activity.id === id)!)
    return HttpResponse.json(section.activities.map((activity) => shown(caller, activity)))
  }),

  http.patch(`${BASE}/activities/:activityId`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const found = findActivity(caller.course, params.activityId)
    if (found === null) return notFound()
    const { activity } = found
    const body = (await readJson(request)) ?? {}
    const { values, wrong } = activityValues((key) => text(body, key), activity.kind, body)
    const hidden = body.hidden === undefined ? undefined : readHidden(body.hidden)
    const target =
      body.sectionId === undefined
        ? undefined
        : caller.course.sections.find((section) => section.id === body.sectionId)
    if (body.sectionId !== undefined && target === undefined) return notFound()
    if (wrong.length > 0 || hidden === null) return invalid({ title: 'Invalid activity.' })
    const errors = checkActivity(activity.kind, values, true, activity)
    for (const check of activityHooks.checkPatch) Object.assign(errors, check(activity, values))
    if (hasErrors(errors)) return invalid(errors)

    const updated: CourseActivity = {
      ...activity,
      ...values,
      ...(hidden !== undefined && { hidden }),
      updatedAt: now(),
    }
    if (target !== undefined && target !== found.section) {
      found.section.activities.splice(found.index, 1)
      target.activities.push({ ...updated, sectionId: target.id })
      return HttpResponse.json(shown(caller, { ...updated, sectionId: target.id }))
    }
    found.section.activities[found.index] = updated
    return HttpResponse.json(shown(caller, updated))
  }),

  http.put(`${BASE}/activities/:activityId/file`, async ({ request, params }) => {
    await delay(500)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const found = findActivity(caller.course, params.activityId)
    if (found === null) return notFound()
    if (found.activity.kind !== 'file') return invalid({ file: 'Not a file activity.' })
    const file = (await request.formData()).get('file')
    const error = file instanceof File ? checkActivityFile(file) : 'Send a file.'
    if (error !== undefined) return invalid({ file: error })
    const updated = storeFile(found.activity, file as File)
    found.section.activities[found.index] = updated
    return HttpResponse.json(shown(caller, updated))
  }),

  http.get(`${BASE}/activities/:activityId/file`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, false)
    if (caller instanceof Response) return caller
    const found = findActivity(caller.course, params.activityId)
    const blob = found === null ? undefined : files.get(found.activity.id)
    const meta = found?.activity.file
    if (found === null || blob === undefined || !meta || (found.activity.hidden && !caller.owner))
      return notFound()
    return new HttpResponse(blob, {
      headers: {
        'Content-Type': meta.contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
      },
    })
  }),

  http.delete(`${BASE}/activities/:activityId`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const found = findActivity(caller.course, params.activityId)
    if (found === null) return notFound()
    found.section.activities.splice(found.index, 1)
    files.delete(found.activity.id)
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- announcements ----

  http.post(`${BASE}/announcements`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const body = (await readJson(request)) ?? {}
    const title = text(body, 'title')
    const content = text(body, 'body')
    if (title === null || content === null) return invalid({ title: 'Invalid announcement.' })
    const errors = checkAnnouncement({ title, body: content }, false)
    if (hasErrors(errors)) return invalid(errors)
    const at = now()
    const announcement: CourseAnnouncement = {
      id: crypto.randomUUID(),
      title: title ?? '',
      body: content ?? '',
      authorName: caller.user.displayName,
      createdAt: at,
      updatedAt: at,
    }
    caller.course.announcements.push(announcement)
    return HttpResponse.json(announcement, { status: 201 })
  }),

  http.patch(`${BASE}/announcements/:announcementId`, async ({ request, params }) => {
    await delay(300)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const { announcements } = caller.course
    const index = announcements.findIndex((item) => item.id === params.announcementId)
    if (index < 0) return notFound()
    const body = (await readJson(request)) ?? {}
    const title = text(body, 'title')
    const content = text(body, 'body')
    if (title === null || content === null) return invalid({ title: 'Invalid announcement.' })
    const errors = checkAnnouncement({ title, body: content }, true)
    if (hasErrors(errors)) return invalid(errors)
    const updated = {
      ...announcements[index]!,
      ...(title !== undefined && { title }),
      ...(content !== undefined && { body: content }),
      updatedAt: now(),
    }
    announcements[index] = updated
    return HttpResponse.json(updated)
  }),

  http.delete(`${BASE}/announcements/:announcementId`, async ({ request, params }) => {
    await delay(250)
    const caller = access(request, params.groupId, true)
    if (caller instanceof Response) return caller
    const { course } = caller
    const before = course.announcements.length
    course.announcements = course.announcements.filter((item) => item.id !== params.announcementId)
    return course.announcements.length === before
      ? notFound()
      : new HttpResponse(null, { status: 204 })
  }),
]

// ---- seed: the course of g-1 (Inżynieria oprogramowania – grupa 1, teacher `nauczyciel`) ----

/** A one-page PDF with a few ASCII lines, so the seeded syllabus downloads as a real file. */
function tinyPdf(lines: string[]): Blob {
  const stream = [
    'BT /F1 14 Tf 72 760 Td 18 TL',
    ...lines.map((line) => `(${line.replace(/[()\\]/g, '\\$&')}) '`),
    'ET',
  ].join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new Blob([pdf], { type: 'application/pdf' })
}

/** The seeded banner: a dusk over hills in the Blask palette, as an SVG data URL. */
const SEED_BANNER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 640" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2373"/><stop offset="0.55" stop-color="#6c3bf4"/><stop offset="1" stop-color="#afc0ff"/></linearGradient>
<radialGradient id="g" cx="0.68" cy="0.62" r="0.3"><stop offset="0" stop-color="#fbfaff"/><stop offset="0.25" stop-color="#e8edff" stop-opacity="0.9"/><stop offset="1" stop-color="#afc0ff" stop-opacity="0"/></radialGradient></defs>
<rect width="1600" height="640" fill="url(#s)"/><rect width="1600" height="640" fill="url(#g)"/>
<circle cx="1088" cy="400" r="58" fill="#fbfaff"/>
<path d="M0 430 C220 360 420 380 640 420 S1080 340 1320 380 S1540 410 1600 400 V640 H0Z" fill="#8e9bff" opacity="0.85"/>
<path d="M0 500 C260 430 520 470 760 500 S1180 430 1420 470 S1560 500 1600 490 V640 H0Z" fill="#2b3bff"/>
<path d="M0 560 C300 520 560 560 820 580 S1260 520 1600 560 V640 H0Z" fill="#1d29d6"/>
<path d="M0 610 C340 580 700 620 1000 615 S1400 590 1600 605 V640 H0Z" fill="#060a2b"/></svg>`

function seed() {
  const created = '2026-10-01T08:00:00Z'
  const activity = (
    sectionId: string,
    kind: ActivityKind,
    fields: Partial<CourseActivity> & { title: string },
  ): CourseActivity => ({
    id: crypto.randomUUID(),
    sectionId,
    kind,
    summary: '',
    hidden: false,
    body: null,
    url: null,
    startsAt: null,
    endsAt: null,
    place: null,
    file: null,
    dueAt: null,
    maxPoints: null,
    lateAllowed: null,
    quiz: null,
    myResult: null,
    submissionCounts: null,
    createdAt: created,
    updatedAt: created,
    ...fields,
  })

  const organisation = crypto.randomUUID()
  const requirements = crypto.randomUUID()
  const scrum = crypto.randomUUID()
  const syllabus = activity(organisation, 'file', {
    title: 'Sylabus kursu',
    summary: 'Cele, tematy spotkań, literatura i zasady oceniania.',
    file: { name: 'sylabus-io-2026.pdf', size: 0, contentType: 'application/pdf' },
  })
  const checklist = activity(scrum, 'file', {
    title: 'Lista kontrolna przed sprint review',
    summary: 'Wersja robocza, opublikuję ją po pierwszym review.',
    hidden: true,
    file: { name: 'lista-kontrolna-review.csv', size: 0, contentType: 'text/csv' },
  })
  const syllabusFile = tinyPdf([
    'Inzynieria oprogramowania - sylabus (wersja przykladowa)',
    '',
    '1. Organizacja zajec i zespoly projektowe',
    '2. Wymagania: historyjki uzytkownika i kryteria akceptacji',
    '3. Scrum w praktyce: planowanie, review, retrospektywa',
    '4. Jakosc: testy, przeglad kodu, ciagla integracja',
    '',
    'Zaliczenie: projekt zespolowy (60%), kolokwium (40%).',
  ])
  const checklistFile = new Blob(
    ['punkt;opis\n1;Demo dziala na czystym srodowisku\n2;Backlog zaktualizowany\n'],
    { type: 'text/csv' },
  )
  files.set(syllabus.id, syllabusFile)
  files.set(checklist.id, checklistFile)
  syllabus.file!.size = syllabusFile.size
  checklist.file!.size = checklistFile.size

  courses.set('g-1', {
    about:
      'Projektujemy i budujemy oprogramowanie w zespołach: od wymagań i historyjek użytkownika, przez sprinty i przeglądy kodu, po prezentację działającego produktu. Wszystkie materiały, spotkania i ogłoszenia kursu są tutaj.',
    code: '06-IO-26Z',
    startsOn: '2026-10-01',
    endsOn: '2027-01-31',
    breaks: [{ startsOn: '2026-12-23', endsOn: '2027-01-01', label: 'Przerwa świąteczna' }],
    banner: {
      url: `data:image/svg+xml,${encodeURIComponent(SEED_BANNER_SVG)}`,
      focusX: 0.5,
      focusY: 0.6,
    },
    sections: [
      {
        id: organisation,
        title: 'Organizacja zajęć',
        summary: 'Zasady zaliczenia, sylabus i miejsce, w którym pracują zespoły.',
        activities: [
          activity(organisation, 'meeting', {
            title: 'Spotkanie organizacyjne',
            summary: 'Poznajemy się, dzielimy na zespoły i ustalamy terminy review.',
            startsAt: '2026-10-02T08:15:00Z',
            endsAt: '2026-10-02T09:45:00Z',
            place: 'Sala 2.41, Wydział Matematyki i Informatyki',
          }),
          activity(organisation, 'page', {
            title: 'Zasady zaliczenia',
            summary: 'Jak liczymy punkty za projekt i kolokwium.',
            body: 'Kurs zaliczasz projektem zespołowym i kolokwium.\n\nProjekt daje 60% oceny: liczy się działający produkt na każdym sprint review, porządek w backlogu i przeglądy kodu. Kolokwium w styczniu daje pozostałe 40%.\n\nNieobecność na sprint review odrabiasz krótką prezentacją na następnych zajęciach. Spóźnione oddania tracą 10% punktów za każdy rozpoczęty tydzień.',
          }),
          syllabus,
          activity(organisation, 'link', {
            title: 'Repozytorium zespołów',
            summary: 'Organizacja na GitHubie: tu zakładacie repozytoria projektów.',
            url: 'https://github.com/questclass-team',
          }),
        ],
      },
      {
        id: requirements,
        title: 'Wymagania i modelowanie',
        summary: 'Historyjki użytkownika, kryteria akceptacji i diagramy, które da się utrzymać.',
        activities: [
          activity(requirements, 'meeting', {
            title: 'Warsztat: historyjki użytkownika',
            summary: 'Przynieś pomysł na produkt zespołu; piszemy pierwsze historyjki.',
            startsAt: '2026-11-13T09:15:00Z',
            endsAt: '2026-11-13T10:45:00Z',
            place: 'Sala 2.41',
          }),
          activity(requirements, 'page', {
            title: 'Jak pisać kryteria akceptacji',
            summary: 'Krótki przewodnik z przykładami Given / When / Then.',
            body: 'Kryterium akceptacji mówi, kiedy historyjka jest skończona. Pisz je z perspektywy użytkownika i tak, żeby dało się je sprawdzić.\n\nGiven: stan na początku. When: co robi użytkownik. Then: co ma zobaczyć.\n\nPrzykład: Given jestem zalogowanym studentem, When otwieram kurs, Then widzę najbliższe spotkanie w nagłówku.',
          }),
          activity(requirements, 'link', {
            title: 'Mermaid: diagramy w Markdownie',
            url: 'https://mermaid.js.org/',
          }),
          activity(requirements, 'page', {
            title: 'Szkic pytań na kolokwium',
            summary: 'Widoczne tylko dla prowadzącego, dopóki nie skończę listy.',
            hidden: true,
            body: 'Pytania robocze: różnica między wymaganiem funkcjonalnym a niefunkcjonalnym; INVEST; rola Product Ownera.',
          }),
        ],
      },
      {
        id: scrum,
        title: 'Scrum w praktyce',
        summary: 'Sprinty, przeglądy i prezentacja końcowa.',
        activities: [
          activity(scrum, 'meeting', {
            title: 'Sprint review 1',
            summary: 'Każdy zespół pokazuje działający przyrost w 10 minut.',
            startsAt: '2026-12-04T09:15:00Z',
            endsAt: '2026-12-04T10:45:00Z',
            place: 'Sala 2.41, Wydział Matematyki i Informatyki',
          }),
          activity(scrum, 'meeting', {
            title: 'Sprint review 2',
            summary: 'Online: link do pokoju poniżej.',
            startsAt: '2027-01-15T09:15:00Z',
            endsAt: '2027-01-15T10:45:00Z',
            place: 'Online',
            url: 'https://meet.jit.si/questclass-io-review',
          }),
          activity(scrum, 'meeting', {
            title: 'Prezentacje końcowe',
            startsAt: '2027-01-29T09:15:00Z',
            endsAt: '2027-01-29T11:45:00Z',
            place: 'Aula A',
          }),
          checklist,
        ],
      },
    ],
    announcements: [
      {
        id: crypto.randomUUID(),
        title: 'Witajcie na kursie',
        body: 'Pierwsze spotkanie w piątek 2 października w sali 2.41. Do tego czasu przeczytajcie zasady zaliczenia.',
        authorName: 'Jan Kowalski',
        createdAt: '2026-10-01T08:30:00Z',
        updatedAt: '2026-10-01T08:30:00Z',
      },
      {
        id: crypto.randomUUID(),
        title: 'Sprint review 1 już w piątek',
        body: 'Przygotujcie działające demo i zaktualizowany backlog. Kolejność zespołów wylosujemy na początku zajęć.',
        authorName: 'Jan Kowalski',
        createdAt: '2026-11-28T15:00:00Z',
        updatedAt: '2026-11-28T15:00:00Z',
      },
    ],
  })
}

seed()
