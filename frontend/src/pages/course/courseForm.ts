import {
  ACTIVITY_FILE_EXTENSIONS,
  ACTIVITY_FILE_MAX_BYTES,
  ACTIVITY_FILE_NAME_MAX_LENGTH,
  ACTIVITY_SUMMARY_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  ANNOUNCEMENT_TITLE_MAX_LENGTH,
  BANNER_MAX_BYTES,
  BANNER_TYPES,
  COURSE_ABOUT_MAX_LENGTH,
  COURSE_BREAK_LABEL_MAX_LENGTH,
  COURSE_BREAKS_MAX,
  COURSE_CODE_MAX_LENGTH,
  MEETING_PLACE_MAX_LENGTH,
  PAGE_BODY_MAX_LENGTH,
  SECTION_SUMMARY_MAX_LENGTH,
  SECTION_TITLE_MAX_LENGTH,
  URL_MAX_LENGTH,
  type ActivityKind,
  type ActivityPatch,
  type ActivityRequest,
  type AnnouncementRequest,
  type CourseActivity,
  type CourseBreak,
  type CourseDetailsRequest,
  type SectionRequest,
} from '../../api/course'
import { checkAssignmentFields, readMaxPoints } from './assignment/assignmentFields'

/**
 * The course rules of the phase-1 contract, in one place: the forms check a draft before sending
 * it and the MSW handlers check the request the same way (keys there become PascalCase). Messages
 * are Polish, for the person filling the form.
 */

export type Errors<K extends string> = Partial<Record<K, string>>

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** A real calendar date written 'YYYY-MM-DD'. */
export function isIsoDate(value: string): boolean {
  const match = DATE.exec(value)
  if (match === null) return false
  const [, y, m, d] = match.map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
}

/** An absolute http(s) address. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

function tooLong(value: string, max: number, what: string): string | undefined {
  return value.length > max
    ? `${what} może mieć najwyżej ${max.toLocaleString('pl-PL')} znaków.`
    : undefined
}

/** True when any field has a message. */
export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((value) => value !== undefined)
}

// ---- course details ----

export type CourseDetailsField = 'about' | 'code' | 'term' | 'breaks'

/** PUT …/course: the description, the code, the term and the breaks inside it. */
export function checkCourseDetails(request: CourseDetailsRequest): Errors<CourseDetailsField> {
  const errors: Errors<CourseDetailsField> = {
    about: tooLong(request.about, COURSE_ABOUT_MAX_LENGTH, 'Opis'),
    code: tooLong(request.code, COURSE_CODE_MAX_LENGTH, 'Kod'),
  }
  const { startsOn, endsOn, breaks } = request
  if ((startsOn === null) !== (endsOn === null)) {
    errors.term = 'Podaj obie daty semestru albo żadnej.'
  } else if (startsOn !== null && endsOn !== null) {
    if (!isIsoDate(startsOn) || !isIsoDate(endsOn)) errors.term = 'Podaj daty semestru.'
    else if (endsOn < startsOn) errors.term = 'Koniec semestru nie może być przed jego początkiem.'
  }
  errors.breaks = checkBreaks(breaks, startsOn, endsOn)
  return errors
}

function checkBreaks(
  breaks: CourseBreak[],
  startsOn: string | null,
  endsOn: string | null,
): string | undefined {
  if (breaks.length === 0) return undefined
  if (breaks.length > COURSE_BREAKS_MAX)
    return `Kurs może mieć najwyżej ${COURSE_BREAKS_MAX} przerw.`
  if (startsOn === null || endsOn === null) return 'Przerwy wymagają dat semestru.'
  for (const [index, item] of breaks.entries()) {
    const which = `Przerwa ${index + 1}`
    if (!isIsoDate(item.startsOn) || !isIsoDate(item.endsOn)) return `${which}: podaj obie daty.`
    if (item.endsOn < item.startsOn) return `${which}: koniec nie może być przed początkiem.`
    if (item.startsOn < startsOn || item.endsOn > endsOn) return `${which} musi leżeć w semestrze.`
    if (item.label.length > COURSE_BREAK_LABEL_MAX_LENGTH)
      return `${which}: nazwa może mieć najwyżej ${COURSE_BREAK_LABEL_MAX_LENGTH} znaków.`
  }
  return undefined
}

// ---- sections and announcements ----

export type SectionField = 'title' | 'summary'

/** POST …/sections (`partial` false) or PATCH …/sections/{id} (only the fields sent). */
export function checkSection(
  request: Partial<SectionRequest>,
  partial: boolean,
): Errors<SectionField> {
  const errors: Errors<SectionField> = {}
  if (request.title !== undefined || !partial) {
    const title = request.title ?? ''
    errors.title =
      title === '' ? 'Podaj nazwę sekcji.' : tooLong(title, SECTION_TITLE_MAX_LENGTH, 'Nazwa')
  }
  if (request.summary !== undefined)
    errors.summary = tooLong(request.summary, SECTION_SUMMARY_MAX_LENGTH, 'Opis')
  return errors
}

export type AnnouncementField = 'title' | 'body'

export function checkAnnouncement(
  request: Partial<AnnouncementRequest>,
  partial: boolean,
): Errors<AnnouncementField> {
  const errors: Errors<AnnouncementField> = {}
  if (request.title !== undefined || !partial) {
    const title = request.title ?? ''
    errors.title =
      title === ''
        ? 'Dodaj tytuł ogłoszenia.'
        : tooLong(title, ANNOUNCEMENT_TITLE_MAX_LENGTH, 'Tytuł')
  }
  if (request.body !== undefined || !partial) {
    const body = request.body ?? ''
    errors.body =
      body === ''
        ? 'Napisz treść ogłoszenia.'
        : tooLong(body, ANNOUNCEMENT_BODY_MAX_LENGTH, 'Treść')
  }
  return errors
}

// ---- activities ----

/** The activity form's fields, also the camelCased keys of the server's validation errors. */
export const ACTIVITY_FIELDS = [
  'title',
  'summary',
  'body',
  'url',
  'startsAt',
  'endsAt',
  'place',
  'file',
  'dueAt',
  'maxPoints',
] as const
export type ActivityField = (typeof ACTIVITY_FIELDS)[number]

/** The kind-specific values of an activity as the API takes them (ISO dates, trimmed text). */
export type ActivityValues = Omit<ActivityPatch, 'hidden' | 'sectionId'>

/**
 * The fields of an activity of `kind`. `partial` (PATCH) checks only what is sent, against the
 * activity as it is (`current`), so a new end is compared with the saved start.
 */
export function checkActivity(
  kind: ActivityKind,
  values: ActivityValues,
  partial: boolean,
  current?: Pick<CourseActivity, 'startsAt' | 'endsAt'>,
): Errors<ActivityField> {
  const errors: Errors<ActivityField> = {}
  const sent = (key: keyof ActivityValues) => values[key] !== undefined || !partial

  if (sent('title')) {
    const title = values.title ?? ''
    errors.title =
      title === '' ? 'Podaj tytuł aktywności.' : tooLong(title, ACTIVITY_TITLE_MAX_LENGTH, 'Tytuł')
  }
  if (values.summary !== undefined)
    errors.summary = tooLong(values.summary, ACTIVITY_SUMMARY_MAX_LENGTH, 'Opis')

  if (kind === 'page' && values.body !== undefined)
    errors.body = tooLong(values.body, PAGE_BODY_MAX_LENGTH, 'Treść strony')

  if (kind === 'link' && sent('url')) errors.url = urlError(values.url ?? '', true)
  if (kind === 'meeting') {
    if (values.url !== undefined && values.url !== null && values.url !== '')
      errors.url = urlError(values.url, false)
    if (values.place !== undefined)
      errors.place = tooLong(values.place, MEETING_PLACE_MAX_LENGTH, 'Miejsce')
    const startsAt = values.startsAt ?? (partial ? current?.startsAt : undefined)
    const endsAt = values.endsAt !== undefined ? values.endsAt : partial ? current?.endsAt : null
    if (sent('startsAt') && (startsAt === undefined || startsAt === null || !isDateTime(startsAt)))
      errors.startsAt = 'Podaj, kiedy zaczyna się spotkanie.'
    else if (endsAt !== undefined && endsAt !== null) {
      if (!isDateTime(endsAt)) errors.endsAt = 'Podaj poprawny koniec spotkania.'
      else if (startsAt && Date.parse(endsAt) < Date.parse(startsAt))
        errors.endsAt = 'Koniec nie może być przed początkiem.'
    }
  }
  if (kind === 'assignment') Object.assign(errors, checkAssignmentFields(values, partial))
  return errors
}

function isDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))
}

function urlError(url: string, required: boolean): string | undefined {
  if (url === '') return required ? 'Podaj adres strony.' : undefined
  if (url.length > URL_MAX_LENGTH) return `Adres może mieć najwyżej ${URL_MAX_LENGTH} znaków.`
  if (!isHttpUrl(url)) return 'Podaj pełny adres zaczynający się od http:// albo https://.'
  return undefined
}

/** The lower-case extension of a file name, '' without one. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase()
}

/** A file for a file activity: allowed type, at most 20 MB, a sensible name. */
export function checkActivityFile(file: { name: string; size: number }): string | undefined {
  if (!(ACTIVITY_FILE_EXTENSIONS as readonly string[]).includes(extensionOf(file.name)))
    return 'Ten rodzaj pliku nie jest obsługiwany. Wybierz PDF, dokument, arkusz, prezentację, tekst, ZIP albo obraz.'
  if (file.size === 0) return 'Plik jest pusty.'
  if (file.size > ACTIVITY_FILE_MAX_BYTES)
    return `Plik ma ${formatSize(file.size)}; limit to ${formatSize(ACTIVITY_FILE_MAX_BYTES)}.`
  if (file.name.length > ACTIVITY_FILE_NAME_MAX_LENGTH)
    return `Nazwa pliku może mieć najwyżej ${ACTIVITY_FILE_NAME_MAX_LENGTH} znaków.`
  return undefined
}

/** An image the banner endpoint takes as it is: png, jpeg or webp up to 2 MB. */
export function checkBannerFile(file: { type: string; size: number }): string | undefined {
  if (!(BANNER_TYPES as readonly string[]).includes(file.type))
    return 'Baner musi być obrazem PNG, JPG albo WebP.'
  if (file.size > BANNER_MAX_BYTES)
    return `Baner może mieć najwyżej ${formatSize(BANNER_MAX_BYTES)}.`
  return undefined
}

/** "820 B", "14 kB", "2,4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`
  const mb = bytes / 1024 / 1024
  return `${mb.toLocaleString('pl-PL', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`
}

// ---- drafts: what the forms hold, turned into requests ----

/** 'YYYY-MM-DDTHH:mm' of a datetime-local field, read in the browser's time zone. */
export function localToIso(value: string): string | null {
  if (value === '') return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

/** An ISO instant as 'YYYY-MM-DDTHH:mm' for a datetime-local field. */
export function isoToLocal(iso: string | null): string {
  if (iso === null) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export interface ActivityDraft {
  kind: ActivityKind
  title: string
  summary: string
  hidden: boolean
  body: string
  url: string
  /** datetime-local values. */
  startsAt: string
  endsAt: string
  place: string
  /** assignment: a datetime-local value, the points as typed, late work taken. */
  dueAt: string
  maxPoints: string
  lateAllowed: boolean
  /** A new file (required when adding a file activity, optional when editing one). */
  file: File | null
}

export function emptyActivityDraft(kind: ActivityKind): ActivityDraft {
  return {
    kind,
    title: '',
    summary: '',
    hidden: false,
    body: '',
    url: '',
    startsAt: '',
    endsAt: '',
    place: '',
    dueAt: '',
    maxPoints: '10',
    lateAllowed: false,
    file: null,
  }
}

export function activityToDraft(activity: CourseActivity): ActivityDraft {
  return {
    kind: activity.kind,
    title: activity.title,
    summary: activity.summary,
    hidden: activity.hidden,
    body: activity.body ?? '',
    url: activity.url ?? '',
    startsAt: isoToLocal(activity.startsAt),
    endsAt: isoToLocal(activity.endsAt),
    place: activity.place ?? '',
    dueAt: isoToLocal(activity.dueAt),
    maxPoints: String(activity.maxPoints ?? 10),
    lateAllowed: activity.lateAllowed ?? false,
    file: null,
  }
}

/** The kind's own values of a draft, trimmed, with ISO dates. */
export function draftValues(draft: ActivityDraft): ActivityValues {
  const base = { title: draft.title.trim(), summary: draft.summary.trim() }
  switch (draft.kind) {
    case 'page':
      return { ...base, body: draft.body.trim() }
    case 'link':
      return { ...base, url: draft.url.trim() }
    case 'file':
    case 'quiz':
      return base
    case 'meeting':
      return {
        ...base,
        startsAt: localToIso(draft.startsAt) ?? '',
        endsAt: localToIso(draft.endsAt),
        place: draft.place.trim(),
        url: draft.url.trim() === '' ? null : draft.url.trim(),
      }
    case 'assignment':
      return {
        ...base,
        body: draft.body.trim(),
        dueAt: localToIso(draft.dueAt) ?? '',
        maxPoints: readMaxPoints(draft.maxPoints),
        lateAllowed: draft.lateAllowed,
      }
  }
}

export type ActivityValidation =
  { valid: true; values: ActivityValues } | { valid: false; errors: Errors<ActivityField> }

/** Checks a draft; `needsFile` when a new file activity is added. */
export function validateActivity(draft: ActivityDraft, needsFile: boolean): ActivityValidation {
  const values = draftValues(draft)
  const errors = checkActivity(draft.kind, values, false)
  if (draft.kind === 'file') {
    if (draft.file !== null) errors.file = checkActivityFile(draft.file)
    else if (needsFile) errors.file = 'Wybierz plik.'
  }
  return hasErrors(errors) ? { valid: false, errors } : { valid: true, values }
}

/** The JSON body of POST …/activities for every kind but file. */
export function activityRequest(
  kind: Exclude<ActivityKind, 'file'>,
  values: ActivityValues,
  hidden: boolean,
): ActivityRequest {
  return { kind, hidden, ...values } as ActivityRequest
}

export interface CourseDetailsDraft {
  about: string
  code: string
  startsOn: string
  endsOn: string
  breaks: CourseBreak[]
}

export type CourseDetailsValidation =
  | { valid: true; request: CourseDetailsRequest }
  | { valid: false; errors: Errors<CourseDetailsField> }

export function validateCourseDetails(draft: CourseDetailsDraft): CourseDetailsValidation {
  const request: CourseDetailsRequest = {
    about: draft.about.trim(),
    code: draft.code.trim(),
    startsOn: draft.startsOn === '' ? null : draft.startsOn,
    endsOn: draft.endsOn === '' ? null : draft.endsOn,
    breaks: draft.breaks.map((item) => ({ ...item, label: item.label.trim() })),
  }
  const errors = checkCourseDetails(request)
  return hasErrors(errors) ? { valid: false, errors } : { valid: true, request }
}
