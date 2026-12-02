import type { SubmissionStatus } from './assignments'
import { apiBlob, apiRequest } from './client'

// PROPOSED contract for SCRUM-48 (Core, no backend yet, served by MSW): adapt here when it lands.
// The gradebook of a course (SCRUM-49 frontend). Nothing is stored for it: Core computes it on
// each read from the assignment grades (SCRUM-44, api/assignments.ts) and the quizzes' counted
// scores (SCRUM-46, api/quizzes.ts), so a grade saved anywhere shows here at once. Same access
// rules as the course: the owner is the group's teacher, a member is a student in the group;
// 401 without a token, 403 for an admin and for the other role's endpoints, 404 for a group the
// caller neither owns nor belongs to. A member only ever gets their own grades: the member
// endpoint takes no student id and returns no one else's data.
//
// What is graded: activities of kind `assignment` and `quiz` with `maxPoints` > 0 (a quiz without
// questions has none), grouped by section, both in the course order. Members never get hidden
// activities; the owner gets them with `hidden: true`. Totals and percentages are left to the
// client (pages/course/grades/gradesRules.ts) and count only the activities members can see,
// so the teacher's totals match what each student sees.

// ---- shapes (camelCase JSON) ----

export type GradeItemKind = 'assignment' | 'quiz'

/** A graded activity: one column of the gradebook. */
export interface GradeItem {
  activityId: string
  kind: GradeItemKind
  title: string
  maxPoints: number
  /** assignment: the deadline; quiz: the closing time; null = none. ISO 8601 UTC. */
  dueAt: string | null
  /** Owner only (members never get hidden activities): not counted in any total. */
  hidden: boolean
}

/** A section holding graded activities (sections without any are left out). */
export interface GradeSection {
  sectionId: string
  title: string
  items: GradeItem[]
}

/** Where one student stands with one graded activity. */
export interface GradeEntry {
  activityId: string
  /**
   * assignment: as its submission (a grade wins, also without a hand-in); quiz: `graded` once an
   * attempt is submitted (the counted score), else `none` (a running attempt is still `none`).
   */
  status: SubmissionStatus
  /** The points that count (assignment grade, quiz counted score); null until graded. */
  points: number | null
  /** Not graded, nothing handed in and `dueAt` has passed; never for a hidden activity. */
  missing: boolean
  /** assignment: handed in after `dueAt` (stays true once graded); quiz: always false. */
  late: boolean
  /** assignment: the last hand-in; quiz: when the counted attempt was submitted. */
  submittedAt: string | null
  /** assignment: the grade's time; quiz: as `submittedAt`. */
  gradedAt: string | null
  /** assignment: the teacher's name; quiz: null (graded automatically). */
  gradedBy: string | null
  /** assignment: the teacher's feedback ('' without); quiz: ''. */
  feedback: string
  /** quiz: the counted attempt (opens its review); assignment: null. */
  attemptId: string | null
}

export interface StudentGrades {
  studentId: string
  displayName: string
  login: string
  /** One per item of `sections`, in the same order. */
  entries: GradeEntry[]
}

/** GET …/course/grades (owner): every student of the group, sorted by name. */
export interface Gradebook {
  groupId: string
  groupName: string
  sections: GradeSection[]
  students: StudentGrades[]
}

/** GET …/course/grades/me (member): the caller's own grades only. */
export interface MyGrades {
  groupId: string
  sections: GradeSection[]
  /** One per item of `sections`, in the same order. */
  entries: GradeEntry[]
}

// ---- the CSV export (GET …/course/grades/export.csv, owner) ----
//
// 200 `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<grupa>-oceny-
// <YYYY-MM-DD>.csv"` (the group's name as a slug, the server's date). UTF-8 with a BOM, fields
// separated by ";", rows by CRLF, a field with ";", a quote or a line break in quotes (quotes
// doubled), text starting with = + - @ prefixed with an apostrophe. Numbers with a decimal comma.
// Columns: Student; Login; per visible graded activity "<title> (max <n>)"; per section
// "Suma: <section> (max <n>)"; "Razem (max <n>)"; "Procent". A cell holds the points, "do oceny"
// (handed in, not graded), "brak" (missing) or nothing. One row per student, sorted by name.
// The rules are in pages/course/grades/gradesRules.ts (buildGradesCsv, gradesFileName).

// ---- endpoints ----

function gradesUrl(groupId: string): string {
  return `/api/core/groups/${encodeURIComponent(groupId)}/course/grades`
}

/** Owner: every student's grades. */
export function fetchGradebook(groupId: string, signal?: AbortSignal): Promise<Gradebook> {
  return apiRequest<Gradebook>(gradesUrl(groupId), { signal })
}

/** Member: the caller's own grades. */
export function fetchMyGrades(groupId: string, signal?: AbortSignal): Promise<MyGrades> {
  return apiRequest<MyGrades>(`${gradesUrl(groupId)}/me`, { signal })
}

/** Owner: the gradebook as a CSV file. */
export function downloadGradesCsv(groupId: string): Promise<Blob> {
  return apiBlob(`${gradesUrl(groupId)}/export.csv`)
}
