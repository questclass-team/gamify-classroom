import type { SubmissionStatus } from './assignments'
import { apiRequest } from './client'

// PROPOSED contract for SCRUM-51 (Core, no backend yet, served by MSW): adapt here when it lands.
// Per-user data of Kokpit and Moje grupy, under /api/core/me/…, for teachers and students:
//   GET    /api/core/me/agenda?from&to          the dated course items of all the caller's groups
//   GET    /api/core/me/notes                   the caller's notes
//   POST   /api/core/me/notes                   201 Note
//   PATCH  /api/core/me/notes/{noteId}          200 Note
//   DELETE /api/core/me/notes/{noteId}          204
//   GET    /api/core/me/folders                 the caller's group folders
//   POST   /api/core/me/folders                 201 Folder
//   PATCH  /api/core/me/folders/{folderId}      200 Folder
//   DELETE /api/core/me/folders/{folderId}      204 (its groups go back outside every folder)
//   PUT    /api/core/me/folders/{folderId}/groups/{groupId}   204 (moves it out of another folder)
//   DELETE /api/core/me/folders/{folderId}/groups/{groupId}   204
// "The caller's groups" are the groups a teacher owns and the groups a student belongs to; the
// agenda reads the courses of those groups (SCRUM-42), so a student never sees hidden activities.
// Errors are problem details with PascalCase validation keys (`errors.Text`, `errors.Name`);
// 401 without a token, 403 for an admin, 404 for a note or folder of someone else (or missing) and
// for a group the caller neither owns nor belongs to, 409 past NOTES_MAX / FOLDERS_MAX.

// ---- limits (the server's validation rules; the forms and the mocks use the same numbers) ----

export const NOTE_TEXT_MAX_LENGTH = 90
export const NOTES_MAX = 100
export const FOLDER_NAME_MAX_LENGTH = 40
export const FOLDERS_MAX = 20
/** The longest span GET /me/agenda answers, in days. */
export const AGENDA_RANGE_MAX_DAYS = 100

export const NOTE_COLORS = ['peri', 'lavender', 'mist', 'rose', 'azure'] as const
export type NoteColor = (typeof NOTE_COLORS)[number]

export const FOLDER_COLORS = ['cobalt', 'iris', 'azure', 'lavender', 'rose', 'graphite'] as const
export type FolderColor = (typeof FOLDER_COLORS)[number]

// ---- agenda ----

/**
 * The kinds of agenda items: a meeting (its start and end), an assignment's deadline (`dueAt`)
 * and a quiz's closing time (`dueAt`). Deadlines are points in time: `at` is the due instant and
 * `endsAt` is null. Activities without a date (no `startsAt` / `dueAt`) are not on the agenda.
 */
export const AGENDA_KINDS = ['meeting', 'assignment', 'quiz'] as const
export type AgendaKind = (typeof AGENDA_KINDS)[number]

/**
 * One dated item of a course activity. Instants are ISO 8601 UTC. GET /me/agenda returns the
 * items that touch [from, to) (`at < to` and `endsAt ?? at >= from`), soonest first.
 */
export interface AgendaItem {
  /** Unique in the agenda: `<kind>:<activityId>`. */
  id: string
  kind: AgendaKind
  groupId: string
  /** The group's (the course's) name. */
  groupName: string
  activityId: string
  title: string
  /** meeting: the start; assignment, quiz: the due instant (the deadline, the closing time). */
  at: string
  /** meeting: the end (null when open-ended); assignment, quiz: always null. */
  endsAt: string | null
  /** meeting: the room; null for the other kinds. */
  place: string | null
  /** meeting: the online room; null for the other kinds. */
  url: string | null
  /** True only for the owner, on an activity the students do not see. */
  hidden: boolean
  /**
   * assignment, quiz, a student only: the caller's own `myResult.status` of the activity
   * (assignment: none | submitted | late | graded; quiz: none | graded = solved). Null for
   * meetings and for the owner.
   */
  myStatus: SubmissionStatus | null
}

/** GET /api/core/me/agenda?from=<instant>&to=<instant>: 400 (`errors.From`, `errors.To`) when
 * either is missing or invalid, `to <= from` or the span exceeds AGENDA_RANGE_MAX_DAYS. */
export function fetchAgenda(from: Date, to: Date, signal?: AbortSignal): Promise<AgendaItem[]> {
  const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })
  return apiRequest<AgendaItem[]>(`/api/core/me/agenda?${query}`, { signal })
}

// ---- notes ----

/** A personal note; with `groupId` it belongs to that course, with `activityId` to an activity. */
export interface Note {
  id: string
  /** 1..NOTE_TEXT_MAX_LENGTH characters, trimmed. */
  text: string
  groupId: string | null
  /** The group's name, null with the group (or when the caller lost access to it). */
  groupName: string | null
  /** Only with `groupId`: an activity of that course the caller can see. */
  activityId: string | null
  /** 'YYYY-MM-DD' and 'HH:MM' in the user's own calendar; a time needs a day. */
  date: string | null
  time: string | null
  color: NoteColor
  done: boolean
  createdAt: string
  updatedAt: string
}

/** POST /api/core/me/notes body; 400 with `errors.Text`, `errors.GroupId`, `errors.ActivityId`,
 * `errors.Date`, `errors.Time`, `errors.Color`. */
export interface NoteRequest {
  text: string
  groupId: string | null
  activityId: string | null
  date: string | null
  time: string | null
  color: NoteColor
}

/** PATCH /api/core/me/notes/{noteId}: any subset; the result is checked as a whole. */
export type NotePatch = Partial<NoteRequest & { done: boolean }>

export function fetchNotes(signal?: AbortSignal): Promise<Note[]> {
  return apiRequest<Note[]>('/api/core/me/notes', { signal })
}

export function createNote(request: NoteRequest): Promise<Note> {
  return apiRequest<Note>('/api/core/me/notes', { method: 'POST', json: request })
}

export function updateNote(noteId: string, patch: NotePatch): Promise<Note> {
  return apiRequest<Note>(`/api/core/me/notes/${encodeURIComponent(noteId)}`, {
    method: 'PATCH',
    json: patch,
  })
}

export function deleteNote(noteId: string): Promise<void> {
  return apiRequest<void>(`/api/core/me/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
  })
}

// ---- folders ----

/** A folder of groups on Moje grupy; a group sits in at most one folder. In creation order. */
export interface Folder {
  id: string
  /** 1..FOLDER_NAME_MAX_LENGTH characters, trimmed, unique per user ignoring letter case. */
  name: string
  color: FolderColor
  /** The caller's groups inside, in the order they were put in. */
  groupIds: string[]
  createdAt: string
}

/** POST /api/core/me/folders body; `groupIds` (optional) are moved in at once. 400 with
 * `errors.Name`, `errors.Color`; 404 for a group that is not the caller's. */
export interface FolderRequest {
  name: string
  color: FolderColor
  groupIds?: string[]
}

/** PATCH /api/core/me/folders/{folderId}: name and/or colour. */
export type FolderPatch = Partial<Pick<FolderRequest, 'name' | 'color'>>

export function fetchFolders(signal?: AbortSignal): Promise<Folder[]> {
  return apiRequest<Folder[]>('/api/core/me/folders', { signal })
}

export function createFolder(request: FolderRequest): Promise<Folder> {
  return apiRequest<Folder>('/api/core/me/folders', { method: 'POST', json: request })
}

export function updateFolder(folderId: string, patch: FolderPatch): Promise<Folder> {
  return apiRequest<Folder>(`/api/core/me/folders/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    json: patch,
  })
}

export function deleteFolder(folderId: string): Promise<void> {
  return apiRequest<void>(`/api/core/me/folders/${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
  })
}

function folderGroupUrl(folderId: string, groupId: string): string {
  return `/api/core/me/folders/${encodeURIComponent(folderId)}/groups/${encodeURIComponent(groupId)}`
}

/** Puts the group into the folder, taking it out of the folder it was in. */
export function putGroupInFolder(folderId: string, groupId: string): Promise<void> {
  return apiRequest<void>(folderGroupUrl(folderId, groupId), { method: 'PUT' })
}

export function removeGroupFromFolder(folderId: string, groupId: string): Promise<void> {
  return apiRequest<void>(folderGroupUrl(folderId, groupId), { method: 'DELETE' })
}
