import { delay, http, HttpResponse } from 'msw'
import {
  AGENDA_RANGE_MAX_DAYS,
  FOLDER_COLORS,
  FOLDERS_MAX,
  NOTES_MAX,
  type AgendaItem,
  type Folder,
  type FolderColor,
  type Note,
  type NoteColor,
  type NoteRequest,
} from '../api/kokpit'
import type { CurrentUser, ProblemDetails } from '../api/types'
import { isoDay } from '../pages/course/courseDates'
import type { Errors } from '../pages/course/courseForm'
import { folderNameError, withGroupIn } from '../pages/folders/folders'
import { toAgendaItem, touches } from '../pages/kokpit/agenda'
import { checkNote } from '../pages/kokpit/noteRules'
import { activityHooks, mockCourseActivities } from './course'
import { mockGroups, mockUsers, type MockGroup } from './data'
import { readMockBearer } from './jwt'

// Kokpit and the group folders (SCRUM-51, proposed): per-user notes and folders kept in memory
// for the tab's life, and the agenda read from the same course data as SCRUM-43 (mocks/course.ts).
// The caller's groups: owned by a teacher, joined by a student; an admin gets 403. Someone else's
// note or folder, and a group outside the caller's, is 404, as in the contract (api/kokpit.ts).

interface MockNote extends Omit<Note, 'groupName'> {
  ownerId: string
}

interface MockFolder extends Folder {
  ownerId: string
}

const notes: MockNote[] = []
const folders: MockFolder[] = []

function problem(status: number, title: string, detail: string) {
  return HttpResponse.json<ProblemDetails>(
    { title, status, detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/** 400 with the field messages under PascalCase keys, like Core's validation problems. */
function invalid(errors: Errors<string>) {
  const entries = Object.entries(errors).flatMap(([key, message]) =>
    message === undefined ? [] : [[key.charAt(0).toUpperCase() + key.slice(1), [message]]],
  )
  return HttpResponse.json<ProblemDetails>(
    { title: 'Validation Failed', status: 400, errors: Object.fromEntries(entries) },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const notFound = (what: string) => problem(404, 'Not Found', `${what} not found.`)

/** The caller (a teacher or a student) or the error response. */
function caller(request: Request): CurrentUser | Response {
  const userId = readMockBearer(request.headers.get('Authorization'))
  const user = mockUsers.find((candidate) => candidate.id === userId)
  if (user === undefined) return problem(401, 'Unauthorized', 'Missing or expired token.')
  if (user.role === 'admin') return problem(403, 'Forbidden', 'Teachers and students only.')
  return user
}

function groupsOf(user: CurrentUser): MockGroup[] {
  return mockGroups.filter((group) =>
    user.role === 'teacher'
      ? group.teacherId === user.id
      : group.members.some((member) => member.studentId === user.id),
  )
}

function groupOf(user: CurrentUser, groupId: unknown): MockGroup | undefined {
  return groupsOf(user).find((group) => group.id === groupId)
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null)
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null
}

/** A field that is a string or null; undefined when it is something else. */
function nullableText(value: unknown): string | null | undefined {
  if (value === null) return null
  return typeof value === 'string' ? value.trim() || null : undefined
}

// ---- agenda ----

/**
 * Meetings, assignment deadlines and quiz closing times of the caller's groups. Gradable
 * activities pass through the course's per-caller hooks first (mocks/assignments.ts,
 * mocks/quizzes.ts), so a student's item carries their own result status.
 */
function agendaOf(user: CurrentUser, from: number, to: number): AgendaItem[] {
  return groupsOf(user)
    .flatMap((group) => {
      const owner = group.teacherId === user.id
      const viewer = { userId: user.id, groupId: group.id, owner }
      return mockCourseActivities(group.id).flatMap((activity) => {
        const viewed =
          activity.kind === 'assignment' || activity.kind === 'quiz'
            ? activityHooks.view.reduce((current, view) => view(current, viewer), activity)
            : activity
        const item = toAgendaItem(viewed, group, owner)
        return item !== null && touches(item, from, to) ? [item] : []
      })
    })
    .sort((a, b) => a.at.localeCompare(b.at))
}

// ---- notes ----

/** The note as the API returns it: the stored fields and the group's name, without the owner. */
function toNote(user: CurrentUser, note: MockNote): Note {
  const { id, text, groupId, activityId, date, time, color, done, createdAt, updatedAt } = note
  const groupName = groupOf(user, groupId)?.name ?? null
  return { id, text, groupId, groupName, activityId, date, time, color, done, createdAt, updatedAt }
}

/** The request from a body, or null when a field has the wrong type. */
function readNote(body: Record<string, unknown>, base: NoteRequest): NoteRequest | null {
  const read = (key: keyof NoteRequest) => (key in body ? nullableText(body[key]) : base[key])
  const text = 'text' in body ? (typeof body.text === 'string' ? body.text : undefined) : base.text
  const values = {
    groupId: read('groupId'),
    activityId: read('activityId'),
    date: read('date'),
    time: read('time'),
    color: 'color' in body ? body.color : base.color,
  }
  if (text === undefined || Object.values(values).some((value) => value === undefined)) return null
  return { ...(values as Omit<NoteRequest, 'text'>), text: text.trim() }
}

/** The rules plus the caller's groups: the group must be theirs, the activity visible in it. */
function noteErrors(user: CurrentUser, note: NoteRequest): Errors<keyof NoteRequest> {
  const errors = checkNote(note)
  if (note.groupId !== null) {
    const group = groupOf(user, note.groupId)
    if (group === undefined) errors.groupId = 'Nie znaleziono kursu.'
    else if (
      note.activityId !== null &&
      !mockCourseActivities(group.id).some(
        (activity) =>
          activity.id === note.activityId && (user.role === 'teacher' || !activity.hidden),
      )
    )
      errors.activityId = 'Nie znaleziono aktywności w tym kursie.'
  }
  return errors
}

// ---- folders ----

/** The folder as the API returns it: only the groups the caller still has, without the owner. */
function toFolder(user: CurrentUser, folder: MockFolder): Folder {
  const own = new Set(groupsOf(user).map((group) => group.id))
  const { id, name, color, groupIds, createdAt } = folder
  return { id, name, color, groupIds: groupIds.filter((groupId) => own.has(groupId)), createdAt }
}

function foldersOf(user: CurrentUser): MockFolder[] {
  return folders.filter((folder) => folder.ownerId === user.id)
}

/** Applies a move to the caller's folders in the store. */
function moveGroup(user: CurrentUser, groupId: string, folderId: string | null) {
  const moved = withGroupIn(foldersOf(user), groupId, folderId)
  for (const folder of moved) folders[folders.findIndex((item) => item.id === folder.id)] = folder
}

const isColor = (value: unknown): value is FolderColor =>
  (FOLDER_COLORS as readonly unknown[]).includes(value)

export const kokpitHandlers = [
  http.get('/api/core/me/agenda', async ({ request }) => {
    await delay(300)
    const user = caller(request)
    if (user instanceof Response) return user
    const params = new URL(request.url).searchParams
    const from = Date.parse(params.get('from') ?? '')
    const to = Date.parse(params.get('to') ?? '')
    const errors: Errors<'from' | 'to'> = {}
    if (Number.isNaN(from)) errors.from = 'From must be an ISO 8601 instant.'
    if (Number.isNaN(to)) errors.to = 'To must be an ISO 8601 instant.'
    else if (!Number.isNaN(from) && to <= from) errors.to = 'To must be after From.'
    else if (to - from > AGENDA_RANGE_MAX_DAYS * 86_400_000)
      errors.to = `The range may span at most ${AGENDA_RANGE_MAX_DAYS} days.`
    if (Object.keys(errors).length > 0) return invalid(errors)
    return HttpResponse.json(agendaOf(user, from, to))
  }),

  http.get('/api/core/me/notes', async ({ request }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    return HttpResponse.json(
      notes.filter((note) => note.ownerId === user.id).map((note) => toNote(user, note)),
    )
  }),

  http.post('/api/core/me/notes', async ({ request }) => {
    await delay(300)
    const user = caller(request)
    if (user instanceof Response) return user
    const body = await readJson(request)
    const empty: NoteRequest = {
      text: '',
      groupId: null,
      activityId: null,
      date: null,
      time: null,
      color: 'lavender',
    }
    const values = body === null ? null : readNote(body, empty)
    if (values === null) return invalid({ text: 'Invalid note.' })
    const errors = noteErrors(user, values)
    if (Object.keys(errors).length > 0) return invalid(errors)
    if (notes.filter((note) => note.ownerId === user.id).length >= NOTES_MAX)
      return problem(409, 'Conflict', `At most ${NOTES_MAX} notes.`)
    const stamp = new Date().toISOString()
    const note: MockNote = {
      ...values,
      id: crypto.randomUUID(),
      ownerId: user.id,
      done: false,
      createdAt: stamp,
      updatedAt: stamp,
    }
    notes.push(note)
    return HttpResponse.json(toNote(user, note), { status: 201 })
  }),

  http.patch('/api/core/me/notes/:noteId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    const note = notes.find((item) => item.id === params.noteId && item.ownerId === user.id)
    if (note === undefined) return notFound('Note')
    const body = await readJson(request)
    const values = body === null ? null : readNote(body, note)
    if (values === null || (body!.done !== undefined && typeof body!.done !== 'boolean'))
      return invalid({ text: 'Invalid note.' })
    const errors = noteErrors(user, values)
    if (Object.keys(errors).length > 0) return invalid(errors)
    Object.assign(note, values, {
      done: (body!.done as boolean | undefined) ?? note.done,
      updatedAt: new Date().toISOString(),
    })
    return HttpResponse.json(toNote(user, note))
  }),

  http.delete('/api/core/me/notes/:noteId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    const index = notes.findIndex((item) => item.id === params.noteId && item.ownerId === user.id)
    if (index < 0) return notFound('Note')
    notes.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get('/api/core/me/folders', async ({ request }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    return HttpResponse.json(foldersOf(user).map((folder) => toFolder(user, folder)))
  }),

  http.post('/api/core/me/folders', async ({ request }) => {
    await delay(300)
    const user = caller(request)
    if (user instanceof Response) return user
    const body = await readJson(request)
    const groupIds = body?.groupIds ?? []
    if (
      body === null ||
      typeof body.name !== 'string' ||
      !Array.isArray(groupIds) ||
      !groupIds.every((id) => typeof id === 'string')
    )
      return invalid({ name: 'Invalid folder.' })
    const own = foldersOf(user)
    const errors: Errors<'name' | 'color'> = {}
    const nameError = folderNameError(body.name, own)
    if (nameError !== null) errors.name = nameError
    if (!isColor(body.color)) errors.color = 'Wybierz kolor.'
    if (Object.keys(errors).length > 0) return invalid(errors)
    if (groupIds.some((id) => groupOf(user, id) === undefined)) return notFound('Group')
    if (own.length >= FOLDERS_MAX)
      return problem(409, 'Conflict', `At most ${FOLDERS_MAX} folders.`)
    const folder: MockFolder = {
      id: crypto.randomUUID(),
      ownerId: user.id,
      name: body.name.trim(),
      color: body.color as FolderColor,
      groupIds: [],
      createdAt: new Date().toISOString(),
    }
    folders.push(folder)
    for (const id of new Set(groupIds as string[])) moveGroup(user, id, folder.id)
    return HttpResponse.json(
      toFolder(
        user,
        folders.find((item) => item.id === folder.id)!,
      ),
      {
        status: 201,
      },
    )
  }),

  http.patch('/api/core/me/folders/:folderId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    const folder = foldersOf(user).find((item) => item.id === params.folderId)
    if (folder === undefined) return notFound('Folder')
    const body = await readJson(request)
    if (body === null || (body.name !== undefined && typeof body.name !== 'string'))
      return invalid({ name: 'Invalid folder.' })
    const errors: Errors<'name' | 'color'> = {}
    if (body.name !== undefined) {
      const nameError = folderNameError(body.name as string, foldersOf(user), folder.id)
      if (nameError !== null) errors.name = nameError
    }
    if (body.color !== undefined && !isColor(body.color)) errors.color = 'Wybierz kolor.'
    if (Object.keys(errors).length > 0) return invalid(errors)
    if (body.name !== undefined) folder.name = (body.name as string).trim()
    if (body.color !== undefined) folder.color = body.color as FolderColor
    return HttpResponse.json(toFolder(user, folder))
  }),

  http.delete('/api/core/me/folders/:folderId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    const index = folders.findIndex(
      (item) => item.id === params.folderId && item.ownerId === user.id,
    )
    if (index < 0) return notFound('Folder')
    folders.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.put('/api/core/me/folders/:folderId/groups/:groupId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    if (!foldersOf(user).some((item) => item.id === params.folderId)) return notFound('Folder')
    if (groupOf(user, params.groupId) === undefined) return notFound('Group')
    moveGroup(user, params.groupId as string, params.folderId as string)
    return new HttpResponse(null, { status: 204 })
  }),

  http.delete('/api/core/me/folders/:folderId/groups/:groupId', async ({ request, params }) => {
    await delay(250)
    const user = caller(request)
    if (user instanceof Response) return user
    const folder = foldersOf(user).find((item) => item.id === params.folderId)
    if (folder === undefined) return notFound('Folder')
    if (!folder.groupIds.includes(params.groupId as string)) return notFound('Group')
    moveGroup(user, params.groupId as string, null)
    return new HttpResponse(null, { status: 204 })
  }),
]

// ---- seed: a few notes and one folder per mock account, dated around the day the app opens ----

function seed() {
  const today = new Date()
  const day = (offset: number) =>
    isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12))
  const stamp = '2026-11-20T09:00:00Z'
  const note = (
    ownerId: string,
    text: string,
    groupId: string | null,
    date: string | null,
    time: string | null,
    color: NoteColor,
    done = false,
  ): MockNote => ({
    id: crypto.randomUUID(),
    ownerId,
    text,
    groupId,
    activityId: null,
    date,
    time,
    color,
    done,
    createdAt: stamp,
    updatedAt: stamp,
  })
  notes.push(
    note('u-teacher', 'Wylosować kolejność zespołów na review', 'g-1', day(1), '08:30', 'azure'),
    note('u-teacher', 'Sprawdzić backlogi zespołów przed review', 'g-1', day(2), null, 'peri'),
    note('u-teacher', 'Zarezerwować aulę na prezentacje końcowe', null, null, null, 'rose'),
    note('u-teacher', 'Wysłać sylabus do dziekanatu', null, day(-3), '10:00', 'mist', true),
    note('u-student', 'Przygotować demo na sprint review', 'g-1', day(1), '20:00', 'lavender'),
    note('u-student', 'Dopytać o zakres kolokwium', 'g-1', day(6), '11:30', 'azure'),
    note('u-student', 'Oddać książki do biblioteki', null, day(3), '16:00', 'rose'),
    note('u-student', 'Przedłużyć legitymację', null, day(-5), '10:00', 'mist', true),
  )
  folders.push(
    {
      id: crypto.randomUUID(),
      ownerId: 'u-teacher',
      name: 'Semestr zimowy',
      color: 'cobalt',
      groupIds: ['g-1'],
      createdAt: stamp,
    },
    {
      id: crypto.randomUUID(),
      ownerId: 'u-student',
      name: 'Na ten tydzień',
      color: 'iris',
      groupIds: ['g-1'],
      createdAt: stamp,
    },
  )
}

seed()
