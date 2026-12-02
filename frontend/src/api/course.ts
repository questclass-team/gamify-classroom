import { apiBlob, apiRequest } from './client'
import type { SubmissionStatus } from './assignments'
import type { QuizInfo } from './quizzes'
import type { Banner } from './types'

// PROPOSED contract for SCRUM-42 (Core, no backend yet, served by MSW): adapt here when it lands.
// Plan: questclass-lab/docs/next-sprint-courses.md, "Phase 1 contract". A group is the course:
// the owner is the group's teacher, a member is a student in the group. Errors are problem
// details with PascalCase validation keys (`errors.Title`, `errors.File`); 401 without a token,
// 403 for an admin (and a student calling an owner endpoint), 404 for a group the caller neither
// owns nor belongs to and for foreign or missing ids.

// ---- limits (the server's validation rules; the forms and the mocks use the same numbers) ----

export const COURSE_ABOUT_MAX_LENGTH = 4000
export const COURSE_CODE_MAX_LENGTH = 40
export const COURSE_BREAKS_MAX = 10
export const COURSE_BREAK_LABEL_MAX_LENGTH = 60
export const SECTION_TITLE_MAX_LENGTH = 120
export const SECTION_SUMMARY_MAX_LENGTH = 1000
export const ACTIVITY_TITLE_MAX_LENGTH = 160
export const ACTIVITY_SUMMARY_MAX_LENGTH = 1000
export const PAGE_BODY_MAX_LENGTH = 20_000
export const URL_MAX_LENGTH = 2000
export const MEETING_PLACE_MAX_LENGTH = 200
export const ACTIVITY_FILE_NAME_MAX_LENGTH = 255
export const ACTIVITY_FILE_MAX_BYTES = 20 * 1024 * 1024
/** File activities: documents, sheets, slides, text, archives and images. */
export const ACTIVITY_FILE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'odt',
  'ods',
  'odp',
  'txt',
  'csv',
  'zip',
  'png',
  'jpg',
  'jpeg',
  'webp',
] as const
export const ANNOUNCEMENT_TITLE_MAX_LENGTH = 160
export const ANNOUNCEMENT_BODY_MAX_LENGTH = 5000
export const BANNER_MAX_BYTES = 2 * 1024 * 1024
export const BANNER_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

// ---- shapes (camelCase JSON) ----

/** 'YYYY-MM-DD'; a break lies inside the term and may span a few days or weeks. */
export interface CourseBreak {
  startsOn: string
  endsOn: string
  label: string
}

export interface CourseFile {
  name: string
  /** Bytes. */
  size: number
  contentType: string
}

/**
 * The kinds of course activities. Phase 1: page (plain text), link, file, meeting; SCRUM-45 adds
 * assignment (api/assignments.ts), SCRUM-47 adds quiz (api/quizzes.ts).
 */
export const ACTIVITY_KINDS = ['page', 'link', 'file', 'meeting', 'assignment', 'quiz'] as const
export type ActivityKind = (typeof ACTIVITY_KINDS)[number]

/** A gradable activity's result for the member asking (their own work only). */
export interface ActivityResult {
  status: SubmissionStatus
  points: number | null
  gradedAt: string | null
}

/** A gradable activity's work across the group, for the owner. */
export interface SubmissionCounts {
  students: number
  /** Students who handed something in (graded or not). */
  submitted: number
  graded: number
}

/** Kind-specific fields are null for the other kinds. Dates are ISO 8601 UTC. */
export interface CourseActivity {
  id: string
  sectionId: string
  kind: ActivityKind
  title: string
  summary: string
  /** Hidden activities are never sent to members; the owner sees them dimmed. */
  hidden: boolean
  /** page: plain text, paragraphs separated by blank lines; assignment: the instructions, same. */
  body: string | null
  /** link: the target; meeting: an optional online room. */
  url: string | null
  /** meeting */
  startsAt: string | null
  endsAt: string | null
  place: string | null
  /** file: streamed by GET …/activities/{id}/file. */
  file: CourseFile | null
  /** assignment: the deadline; quiz: the closing time (ISO 8601 UTC, null = no end). */
  dueAt: string | null
  /**
   * Gradable kinds: assignment whole points, 1…ASSIGNMENT_MAX_POINTS; quiz the sum of its
   * question points.
   */
  maxPoints: number | null
  /** assignment: work is still taken after `dueAt`, marked late. */
  lateAllowed: boolean | null
  /** quiz: the window start, limits and rules (api/quizzes.ts). */
  quiz: QuizInfo | null
  /** Gradable kinds, member only: the caller's own result (quiz: 'none' or 'graded'). */
  myResult: ActivityResult | null
  /** Gradable kinds, owner only: how many handed in and how many are graded (quiz: equal). */
  submissionCounts: SubmissionCounts | null
  createdAt: string
  updatedAt: string
}

export interface CourseSection {
  id: string
  title: string
  summary: string
  activities: CourseActivity[]
}

export interface CourseAnnouncement {
  id: string
  title: string
  body: string
  authorName: string
  createdAt: string
  updatedAt: string
}

/** GET /api/core/groups/{groupId}/course: created lazily, 1:1 with the group. */
export interface Course {
  groupId: string
  /** The group's name. */
  name: string
  teacherName: string
  about: string
  code: string
  /** The term, 'YYYY-MM-DD'; both set or both null. */
  startsOn: string | null
  endsOn: string | null
  breaks: CourseBreak[]
  banner: Banner | null
  /** In the owner's order. */
  sections: CourseSection[]
  /** Newest first. */
  announcements: CourseAnnouncement[]
  /** True only for the owner. */
  canEdit: boolean
}

/** PUT …/course */
export interface CourseDetailsRequest {
  about: string
  code: string
  startsOn: string | null
  endsOn: string | null
  breaks: CourseBreak[]
}

/** POST …/sections; PATCH …/sections/{id} takes any of the fields. */
export interface SectionRequest {
  title: string
  summary: string
}

/** POST …/sections/{sectionId}/activities as JSON (every kind but file). */
export interface ActivityRequest {
  kind: Exclude<ActivityKind, 'file'>
  title: string
  summary?: string
  hidden?: boolean
  body?: string
  url?: string | null
  startsAt?: string
  endsAt?: string | null
  place?: string
  dueAt?: string
  maxPoints?: number
  lateAllowed?: boolean
}

/** PATCH …/activities/{id}: any of these; `sectionId` moves it to the end of that section. */
export interface ActivityPatch {
  title?: string
  summary?: string
  hidden?: boolean
  body?: string
  url?: string | null
  startsAt?: string
  endsAt?: string | null
  place?: string
  dueAt?: string
  maxPoints?: number
  lateAllowed?: boolean
  sectionId?: string
}

/** POST …/announcements; PATCH …/announcements/{id} takes any of the fields. */
export interface AnnouncementRequest {
  title: string
  body: string
}

// ---- endpoints ----

function courseUrl(groupId: string): string {
  return `/api/core/groups/${encodeURIComponent(groupId)}/course`
}

export function fetchCourse(groupId: string, signal?: AbortSignal): Promise<Course> {
  return apiRequest<Course>(courseUrl(groupId), { signal })
}

export function updateCourseDetails(
  groupId: string,
  request: CourseDetailsRequest,
): Promise<Course> {
  return apiRequest<Course>(courseUrl(groupId), { method: 'PUT', json: request })
}

/** Sends the image (png, jpeg or webp up to 2 MB) with its focal point. */
export function uploadBanner(
  groupId: string,
  file: Blob,
  focus: { focusX: number; focusY: number },
): Promise<Banner> {
  const form = new FormData()
  form.append('file', file)
  form.append('focusX', String(focus.focusX))
  form.append('focusY', String(focus.focusY))
  return apiRequest<Banner>(`${courseUrl(groupId)}/banner`, { method: 'PUT', formData: form })
}

export function updateBannerFocus(
  groupId: string,
  focus: { focusX: number; focusY: number },
): Promise<Banner> {
  return apiRequest<Banner>(`${courseUrl(groupId)}/banner`, { method: 'PATCH', json: focus })
}

export function deleteBanner(groupId: string): Promise<void> {
  return apiRequest<void>(`${courseUrl(groupId)}/banner`, { method: 'DELETE' })
}

/** Adds a section at the end. */
export function createSection(groupId: string, request: SectionRequest): Promise<CourseSection> {
  return apiRequest<CourseSection>(`${courseUrl(groupId)}/sections`, {
    method: 'POST',
    json: request,
  })
}

export function updateSection(
  groupId: string,
  sectionId: string,
  request: Partial<SectionRequest>,
): Promise<CourseSection> {
  return apiRequest<CourseSection>(
    `${courseUrl(groupId)}/sections/${encodeURIComponent(sectionId)}`,
    { method: 'PATCH', json: request },
  )
}

/** Deletes the section with its activities and their files. */
export function deleteSection(groupId: string, sectionId: string): Promise<void> {
  return apiRequest<void>(`${courseUrl(groupId)}/sections/${encodeURIComponent(sectionId)}`, {
    method: 'DELETE',
  })
}

/** Every section id once, in the new order. */
export function reorderSections(groupId: string, sectionIds: string[]): Promise<CourseSection[]> {
  return apiRequest<CourseSection[]>(`${courseUrl(groupId)}/sections/order`, {
    method: 'PUT',
    json: { sectionIds },
  })
}

/** Adds an activity at the end of the section. */
export function createActivity(
  groupId: string,
  sectionId: string,
  request: ActivityRequest,
): Promise<CourseActivity> {
  return apiRequest<CourseActivity>(
    `${courseUrl(groupId)}/sections/${encodeURIComponent(sectionId)}/activities`,
    { method: 'POST', json: request },
  )
}

/** Adds a file activity at the end of the section (multipart). */
export function createFileActivity(
  groupId: string,
  sectionId: string,
  request: { file: File; title: string; summary: string; hidden: boolean },
): Promise<CourseActivity> {
  const form = new FormData()
  form.append('kind', 'file')
  form.append('file', request.file)
  form.append('title', request.title)
  form.append('summary', request.summary)
  form.append('hidden', String(request.hidden))
  return apiRequest<CourseActivity>(
    `${courseUrl(groupId)}/sections/${encodeURIComponent(sectionId)}/activities`,
    { method: 'POST', formData: form },
  )
}

export function updateActivity(
  groupId: string,
  activityId: string,
  patch: ActivityPatch,
): Promise<CourseActivity> {
  return apiRequest<CourseActivity>(
    `${courseUrl(groupId)}/activities/${encodeURIComponent(activityId)}`,
    { method: 'PATCH', json: patch },
  )
}

export function replaceActivityFile(
  groupId: string,
  activityId: string,
  file: File,
): Promise<CourseActivity> {
  const form = new FormData()
  form.append('file', file)
  return apiRequest<CourseActivity>(
    `${courseUrl(groupId)}/activities/${encodeURIComponent(activityId)}/file`,
    { method: 'PUT', formData: form },
  )
}

export function deleteActivity(groupId: string, activityId: string): Promise<void> {
  return apiRequest<void>(`${courseUrl(groupId)}/activities/${encodeURIComponent(activityId)}`, {
    method: 'DELETE',
  })
}

/** Every activity id of the section once, in the new order. */
export function reorderActivities(
  groupId: string,
  sectionId: string,
  activityIds: string[],
): Promise<CourseActivity[]> {
  return apiRequest<CourseActivity[]>(
    `${courseUrl(groupId)}/sections/${encodeURIComponent(sectionId)}/activities/order`,
    { method: 'PUT', json: { activityIds } },
  )
}

/** The file of a file activity, through the API with the Bearer token (activity files are private). */
export function downloadActivityFile(groupId: string, activityId: string): Promise<Blob> {
  return apiBlob(`${courseUrl(groupId)}/activities/${encodeURIComponent(activityId)}/file`)
}

export function createAnnouncement(
  groupId: string,
  request: AnnouncementRequest,
): Promise<CourseAnnouncement> {
  return apiRequest<CourseAnnouncement>(`${courseUrl(groupId)}/announcements`, {
    method: 'POST',
    json: request,
  })
}

export function updateAnnouncement(
  groupId: string,
  announcementId: string,
  request: Partial<AnnouncementRequest>,
): Promise<CourseAnnouncement> {
  return apiRequest<CourseAnnouncement>(
    `${courseUrl(groupId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'PATCH', json: request },
  )
}

export function deleteAnnouncement(groupId: string, announcementId: string): Promise<void> {
  return apiRequest<void>(
    `${courseUrl(groupId)}/announcements/${encodeURIComponent(announcementId)}`,
    { method: 'DELETE' },
  )
}
