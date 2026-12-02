import { apiBlob, apiRequest } from './client'

// PROPOSED contract for SCRUM-44 (Core, no backend yet, served by MSW): adapt here when it lands.
// Assignments are course activities of kind `assignment` (SCRUM-45 frontend). The activity itself
// is created and edited through the course endpoints of api/course.ts (`kind: 'assignment'` with
// `body` = the instructions, `dueAt`, `maxPoints`, `lateAllowed`); this module holds the work
// handed in and its grades. Same access rules as the course: the owner is the group's teacher, a
// member is a student in the group; problem details with PascalCase validation keys
// (`errors.Text`, `errors.Files`, `errors.Points`); 401 without a token, 403 for an admin and
// for the other role's endpoints, 404 for a group the caller neither owns nor belongs to, for an
// activity that is not an assignment (or is hidden from a member) and for foreign ids. A student
// only ever reaches their own submission: the member endpoints take no student id.
//
// Grades and QuestClass: when the owner saves a grade, Core sends the points to Game as a reward
// for the student with the reason `Zadanie: <title>` (cut to Game's 200 characters), so they show
// in Kronika and in the balance. The first save sends all the points (nothing for 0); a later
// raise sends the difference; lowering a grade takes nothing back (Game has no deductions).
// `rewardedPoints` on the grade says how much has gone to Game so far.

// ---- limits (the server's rules; the forms and the mocks use the same numbers) ----

/** maxPoints is a whole number from 1 to this; points a whole number from 0 to maxPoints. */
export const ASSIGNMENT_MAX_POINTS = 1000
export const SUBMISSION_TEXT_MAX_LENGTH = 20_000
/** Files of one submission; each follows the course file rules (types, 20 MB, name length). */
export const SUBMISSION_FILES_MAX = 5
export const FEEDBACK_MAX_LENGTH = 2000

// ---- shapes (camelCase JSON) ----

/**
 * Where a student's work stands: nothing handed in, handed in on time, handed in after `dueAt`,
 * graded (a grade wins, also without a hand-in: the teacher may grade missing work with 0).
 */
export type SubmissionStatus = 'none' | 'submitted' | 'late' | 'graded'

export interface SubmissionFile {
  id: string
  name: string
  /** Bytes. */
  size: number
  contentType: string
}

export interface AssignmentGrade {
  /** Whole points, 0…maxPoints. */
  points: number
  feedback: string
  gradedAt: string
  /** The teacher's display name. */
  gradedBy: string
  /** Points sent to Game for this assignment so far. */
  rewardedPoints: number
}

/** One student's work on an assignment. */
export interface Submission {
  studentId: string
  status: SubmissionStatus
  /** The last hand-in (a replacement moves it); null when nothing is handed in. */
  submittedAt: string | null
  /** `submittedAt` is after the activity's `dueAt`; follows a moved deadline. */
  late: boolean
  text: string
  files: SubmissionFile[]
  grade: AssignmentGrade | null
}

/** The owner's list: every student of the group, sorted by name, with or without work. */
export interface SubmissionRow extends Submission {
  studentName: string
  studentLogin: string
}

/** PUT …/grade */
export interface GradeRequest {
  points: number
  feedback: string
}

// ---- endpoints ----

function activityUrl(groupId: string, activityId: string): string {
  return `/api/core/groups/${encodeURIComponent(groupId)}/course/activities/${encodeURIComponent(activityId)}`
}

/** Member: the caller's own work (status `none` and empty fields before the first hand-in). */
export function fetchMySubmission(
  groupId: string,
  activityId: string,
  signal?: AbortSignal,
): Promise<Submission> {
  return apiRequest<Submission>(`${activityUrl(groupId, activityId)}/submission`, { signal })
}

/**
 * Member: hands the work in or replaces it (multipart). `text` and the new `files` join the
 * files of the current hand-in listed in `keepFileIds`; the rest of them are dropped. At least
 * some text or one file. Before `dueAt` it counts as on time; after it only when the assignment
 * takes late work (409 otherwise), and it is marked late. A graded hand-in cannot change (409).
 */
export function submitWork(
  groupId: string,
  activityId: string,
  work: { text: string; files: File[]; keepFileIds: string[] },
): Promise<Submission> {
  const form = new FormData()
  form.append('text', work.text)
  for (const file of work.files) form.append('files', file)
  for (const id of work.keepFileIds) form.append('keepFileIds', id)
  return apiRequest<Submission>(`${activityUrl(groupId, activityId)}/submission`, {
    method: 'PUT',
    formData: form,
  })
}

/** Member: withdraws the hand-in while it could still be changed (409 once graded or closed). */
export function withdrawWork(groupId: string, activityId: string): Promise<void> {
  return apiRequest<void>(`${activityUrl(groupId, activityId)}/submission`, { method: 'DELETE' })
}

/** Member: a file of the caller's own hand-in. */
export function downloadMyFile(groupId: string, activityId: string, fileId: string): Promise<Blob> {
  return apiBlob(
    `${activityUrl(groupId, activityId)}/submission/files/${encodeURIComponent(fileId)}`,
  )
}

/** Owner: every student's work on the assignment. */
export function fetchSubmissions(
  groupId: string,
  activityId: string,
  signal?: AbortSignal,
): Promise<SubmissionRow[]> {
  return apiRequest<SubmissionRow[]>(`${activityUrl(groupId, activityId)}/submissions`, {
    signal,
  })
}

/** Owner: a file of a student's hand-in. */
export function downloadSubmissionFile(
  groupId: string,
  activityId: string,
  studentId: string,
  fileId: string,
): Promise<Blob> {
  return apiBlob(
    `${activityUrl(groupId, activityId)}/submissions/${encodeURIComponent(studentId)}/files/${encodeURIComponent(fileId)}`,
  )
}

/** Owner: grades (or regrades) a student's work, also when nothing was handed in. */
export function gradeSubmission(
  groupId: string,
  activityId: string,
  studentId: string,
  request: GradeRequest,
): Promise<SubmissionRow> {
  return apiRequest<SubmissionRow>(
    `${activityUrl(groupId, activityId)}/submissions/${encodeURIComponent(studentId)}/grade`,
    { method: 'PUT', json: request },
  )
}
