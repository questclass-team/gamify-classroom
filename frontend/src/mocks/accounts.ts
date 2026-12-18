import { delay, http, HttpResponse } from 'msw'
import {
  ADMIN_USER_QUERY_MAX_LENGTH,
  ADMIN_USERS_PAGE_SIZE_MAX,
  type AdminEvent,
  type AdminEventType,
  type AdminPage,
  type AdminUser,
  type AdminUserDetail,
  type AdminUserGroup,
  type AdminUserPage,
} from '../api/accounts'
import type { CurrentUser, ProblemDetails, Role, UserImportReport } from '../api/types'
import { foldText } from '../pages/teacher/awards/bulkAward'
import { mockGroups, mockUsers } from './data'
import { readMockBearer } from './jwt'

// The admin's account list, account card and event log (SCRUM-85 / SCRUM-89, proposed, see
// api/accounts.ts). `CurrentUser` stays the session's shape, so what only the admin sees (names
// apart, import and sign-in times, the soft delete) is kept here per user id.

interface AccountMeta {
  /** Set by the CSV import; seeded accounts split their display name. */
  firstName?: string
  lastName?: string
  createdAt: string
  lastLoginAt: string | null
  deletedAt: string | null
}

const DAY_MS = 86_400_000
const loadedAt = Date.now()

/** A sign-in some days before the mocks loaded, so "ponad 30 dni temu" always has examples. */
function daysAgo(days: number): string {
  return new Date(loadedAt - days * DAY_MS).toISOString()
}

const BOOTSTRAP = '2026-02-01T07:00:00Z'
const SUMMER_IMPORT = '2026-02-20T09:12:00Z'
const WINTER_IMPORT = '2026-09-15T08:00:00Z'
const OCTOBER_IMPORT = '2026-10-20T13:40:00Z'

function seeded(createdAt: string, lastLoginDaysAgo: number | null): AccountMeta {
  return {
    createdAt,
    lastLoginAt: lastLoginDaysAgo === null ? null : daysAgo(lastLoginDaysAgo),
    deletedAt: null,
  }
}

const meta = new Map<string, AccountMeta>([
  ['u-admin', seeded(BOOTSTRAP, 0)],
  ['u-teacher', seeded(WINTER_IMPORT, 1)],
  ['u-teacher2', seeded(WINTER_IMPORT, 3)],
  ['u-student', seeded(WINTER_IMPORT, 0.5)],
  ['u-student2', seeded(WINTER_IMPORT, 2)],
  ['u-student3', seeded(WINTER_IMPORT, 6)],
  ['u-student4', seeded(WINTER_IMPORT, 12)],
  ['u-student5', seeded(WINTER_IMPORT, 45)],
  ['u-student6', seeded(WINTER_IMPORT, 4)],
  ['u-student7', seeded(WINTER_IMPORT, 33)],
  ['u-student8', seeded(WINTER_IMPORT, 1)],
  ['u-student9', seeded(OCTOBER_IMPORT, null)],
  ['u-teacher3', seeded(OCTOBER_IMPORT, 60)],
  ['u-akaczmarek', seeded(SUMMER_IMPORT, 140)],
  ['u-mpiotrowska', seeded(SUMMER_IMPORT, null)],
  ['u-kgrabowski', seeded(SUMMER_IMPORT, 9)],
  ['u-nzajac', seeded(SUMMER_IMPORT, 200)],
  ['u-pkrol', seeded(SUMMER_IMPORT, null)],
  ['u-owieczorek', seeded(SUMMER_IMPORT, 17)],
  ['u-jjablonski', seeded(SUMMER_IMPORT, 151)],
  ['u-awrobel', seeded(SUMMER_IMPORT, 2)],
  [
    'u-dnowakowski',
    { createdAt: SUMMER_IMPORT, lastLoginAt: daysAgo(120), deletedAt: '2026-11-30T10:15:00Z' },
  ],
  ['u-hmajewska', seeded(SUMMER_IMPORT, 25)],
  ['u-solszewski', seeded(SUMMER_IMPORT, null)],
  ['u-lstepien', seeded(SUMMER_IMPORT, 130)],
  ['u-fmalinowski', seeded(SUMMER_IMPORT, 5)],
  ['u-wjaworska', seeded(SUMMER_IMPORT, 98)],
  ['u-mdudek', seeded(SUMMER_IMPORT, null)],
  ['u-inowak', seeded(SUMMER_IMPORT, 40)],
  ['u-ecwiklinska', seeded(SUMMER_IMPORT, 11)],
  ['u-kslowik', seeded(SUMMER_IMPORT, 160)],
  ['u-zlis', seeded(SUMMER_IMPORT, 7)],
  ['u-bsobczak', seeded(SUMMER_IMPORT, null)],
  ['u-aostrowska', seeded(SUMMER_IMPORT, 66)],
  ['u-ltomaszewski', seeded(SUMMER_IMPORT, 3)],
])

function metaOf(userId: string): AccountMeta {
  let found = meta.get(userId)
  if (found === undefined) {
    found = { createdAt: new Date().toISOString(), lastLoginAt: null, deletedAt: null }
    meta.set(userId, found)
  }
  return found
}

/** The CSV import keeps the names as given (a first name may have a space in it). */
export function rememberImportedAccount(userId: string, firstName: string, lastName: string) {
  meta.set(userId, {
    firstName,
    lastName,
    createdAt: new Date().toISOString(),
    lastLoginAt: null,
    deletedAt: null,
  })
}

export function isDeletedMockUser(userId: string): boolean {
  return meta.get(userId)?.deletedAt != null
}

/** The accounts that can sign in and be found; role changes see only these (a deleted one is 404). */
export function activeMockUsers(): CurrentUser[] {
  return mockUsers.filter((user) => !isDeletedMockUser(user.id))
}

/** A successful mock sign-in: the account's last login is now. */
export function noteMockSignIn(userId: string) {
  metaOf(userId).lastLoginAt = new Date().toISOString()
}

export function toAdminUser(user: CurrentUser): AdminUser {
  const { firstName, lastName, createdAt, lastLoginAt, deletedAt } = metaOf(user.id)
  const space = user.displayName.indexOf(' ')
  return {
    id: user.id,
    login: user.login,
    displayName: user.displayName,
    firstName: firstName ?? (space < 0 ? user.displayName : user.displayName.slice(0, space)),
    lastName: lastName ?? (space < 0 ? '' : user.displayName.slice(space + 1)),
    role: user.role,
    createdAt,
    lastLoginAt,
    deletedAt,
  }
}

function toAdminUserDetail(user: CurrentUser): AdminUserDetail {
  const groups = mockGroups
    .flatMap((group): AdminUserGroup[] => {
      const { id, name, archivedAt } = group
      if (group.teacherId === user.id) return [{ id, name, relation: 'teacher', archivedAt }]
      return group.members.some((member) => member.studentId === user.id)
        ? [{ id, name, relation: 'student', archivedAt }]
        : []
    })
    .sort(
      (a, b) =>
        Number(a.archivedAt !== null) - Number(b.archivedAt !== null) ||
        a.name.localeCompare(b.name, 'pl'),
    )
  return { ...toAdminUser(user), groups }
}

// ---- the list ----

const ROLES: readonly string[] = ['admin', 'teacher', 'student'] satisfies Role[]
const DEFAULT_PAGE_SIZE = 25

type FieldErrors = Record<string, string[]>

function positiveInt(raw: string | null, fallback: number): number | null {
  if (raw === null) return fallback
  const value = Number(raw)
  return Number.isInteger(value) && value >= 1 ? value : null
}

/**
 * GET /admin/users on `accounts`: the filters, Polish order (last name, first name, login) and the
 * page; the 400 field errors under Core's PascalCase keys when a parameter is out of range.
 */
export function listMockAccounts(
  accounts: readonly AdminUser[],
  params: URLSearchParams,
): { ok: true; page: AdminUserPage } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {}
  const query = params.get('query') ?? ''
  if (query.length > ADMIN_USER_QUERY_MAX_LENGTH) {
    errors.Query = [`The query may have at most ${ADMIN_USER_QUERY_MAX_LENGTH} characters.`]
  }
  const role = params.get('role')
  if (role !== null && !ROLES.includes(role)) {
    errors.Role = ['Role must be admin, teacher or student.']
  }
  const beforeRaw = params.get('lastLoginBefore')
  const before = beforeRaw === null ? null : Date.parse(beforeRaw)
  const never = params.get('neverLoggedIn')
  if (before !== null && Number.isNaN(before)) {
    errors.LastLoginBefore = ['LastLoginBefore must be an ISO 8601 date-time.']
  } else if (before !== null && never === 'true') {
    errors.LastLoginBefore = ['LastLoginBefore cannot be combined with NeverLoggedIn.']
  }
  if (never !== null && never !== 'true' && never !== 'false') {
    errors.NeverLoggedIn = ['NeverLoggedIn must be true or false.']
  }
  const status = params.get('status') ?? 'active'
  if (status !== 'active' && status !== 'deleted') {
    errors.Status = ['Status must be active or deleted.']
  }
  const page = positiveInt(params.get('page'), 1)
  if (page === null) errors.Page = ['Page must be a whole number from 1.']
  const pageSize = positiveInt(params.get('pageSize'), DEFAULT_PAGE_SIZE)
  if (pageSize === null || pageSize > ADMIN_USERS_PAGE_SIZE_MAX) {
    errors.PageSize = [`PageSize must be from 1 to ${ADMIN_USERS_PAGE_SIZE_MAX}.`]
  }
  if (Object.keys(errors).length > 0 || page === null || pageSize === null) {
    return { ok: false, errors }
  }

  const folded = foldText(query)
  const matches = accounts
    .filter(
      (account) =>
        (account.deletedAt !== null) === (status === 'deleted') &&
        (role === null || account.role === role) &&
        (before === null ||
          (account.lastLoginAt !== null && Date.parse(account.lastLoginAt) < before)) &&
        (never !== 'true' || account.lastLoginAt === null) &&
        (folded === '' ||
          foldText(account.login).includes(folded) ||
          foldText(`${account.firstName} ${account.lastName}`).includes(folded)),
    )
    .sort(
      (a, b) =>
        a.lastName.localeCompare(b.lastName, 'pl') ||
        a.firstName.localeCompare(b.firstName, 'pl') ||
        a.login.localeCompare(b.login, 'pl'),
    )
  const items = matches.slice((page - 1) * pageSize, page * pageSize)
  return { ok: true, page: { items, total: matches.length, page, pageSize } }
}

// ---- the event log ----

const EVENT_TYPES: readonly string[] = [
  'login_failed',
  'accounts_imported',
  'role_changed',
  'group_archived',
  'group_restored',
  'account_deleted',
  'account_restored',
  'system_message_changed',
] satisfies AdminEventType[]
const EVENTS_PAGE_SIZE_MAX = 200

const ADMIN_ACTOR = { actorLogin: 'admin', actorName: 'Anna Administratorka' }

function importEvent(id: string, at: string, fileName: string, added: number, skipped: number) {
  return {
    id,
    at,
    type: 'accounts_imported',
    ...ADMIN_ACTOR,
    targetType: null,
    targetId: null,
    targetLabel: null,
    details: { fileName, added, skipped },
  } satisfies AdminEvent
}

/** Newest last; the list endpoint turns it around. */
const events: AdminEvent[] = [
  importEvent('e-1', SUMMER_IMPORT, 'studenci-lato-2026.csv', 22, 1),
  importEvent('e-2', WINTER_IMPORT, 'konta-zima-2026.csv', 10, 1),
  importEvent('e-3', OCTOBER_IMPORT, 'uzupelnienie-pazdziernik.csv', 2, 3),
  {
    id: 'e-4',
    at: '2026-11-30T10:15:00Z',
    type: 'account_deleted',
    ...ADMIN_ACTOR,
    targetType: 'user',
    targetId: 'u-dnowakowski',
    targetLabel: 'Dawid Nowakowski (dnowakowski)',
    details: {},
  },
]

function recordEvent(
  actor: CurrentUser,
  type: AdminEventType,
  target: CurrentUser | null,
  details: Record<string, unknown>,
) {
  events.push({
    id: `e-${events.length + 1}`,
    at: new Date().toISOString(),
    type,
    actorLogin: actor.login,
    actorName: actor.displayName,
    targetType: target === null ? null : 'user',
    targetId: target?.id ?? null,
    targetLabel: target === null ? null : `${target.displayName} (${target.login})`,
    details,
  })
}

/** The import handler's entry in the log: who imported which file and what it added. */
export function recordImportEvent(actor: CurrentUser, fileName: string, report: UserImportReport) {
  recordEvent(actor, 'accounts_imported', null, {
    fileName,
    added: report.created.length,
    skipped: report.skipped.length,
  })
}

// ---- handlers ----

function problem(status: number, title: string, detail: string) {
  return HttpResponse.json<ProblemDetails>(
    { title, status, detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

function invalid(errors: FieldErrors) {
  return HttpResponse.json<ProblemDetails>(
    { title: 'Validation Failed', status: 400, errors },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

function admin(request: Request): CurrentUser | Response {
  const userId = readMockBearer(request.headers.get('Authorization'))
  const user = mockUsers.find((candidate) => candidate.id === userId)
  if (user === undefined || isDeletedMockUser(user.id)) {
    return problem(401, 'Unauthorized', 'Missing or expired token.')
  }
  if (user.role !== 'admin') return problem(403, 'Forbidden', 'Requires role admin.')
  return user
}

function findAccount(login: unknown): CurrentUser | Response {
  const user = mockUsers.find((candidate) => candidate.login === String(login).toLowerCase())
  return user ?? problem(404, 'Users.NotFound', 'No account with this login exists.')
}

export const accountHandlers = [
  http.get('/api/core/admin/users', async ({ request }) => {
    await delay(300)
    const caller = admin(request)
    if (caller instanceof Response) return caller
    const result = listMockAccounts(mockUsers.map(toAdminUser), new URL(request.url).searchParams)
    return result.ok ? HttpResponse.json(result.page) : invalid(result.errors)
  }),

  http.get('/api/core/admin/users/:login', async ({ request, params }) => {
    await delay(250)
    const caller = admin(request)
    if (caller instanceof Response) return caller
    const user = findAccount(params.login)
    return user instanceof Response ? user : HttpResponse.json(toAdminUserDetail(user))
  }),

  http.delete('/api/core/admin/users/:login', async ({ request, params }) => {
    await delay(350)
    const caller = admin(request)
    if (caller instanceof Response) return caller
    const user = findAccount(params.login)
    if (user instanceof Response) return user
    const account = metaOf(user.id)
    if (account.deletedAt !== null) return new HttpResponse(null, { status: 204 })
    if (user.role === 'admin') {
      return problem(409, 'Users.AdminRoleLocked', 'Administrator accounts cannot be deleted.')
    }
    const active = mockGroups.filter(
      (group) => group.teacherId === user.id && group.archivedAt === null,
    ).length
    if (active > 0) {
      return problem(
        409,
        'Users.TeacherHasActiveGroups',
        `The teacher still has ${active} active group(s). Archive them before deleting the account.`,
      )
    }
    account.deletedAt = new Date().toISOString()
    recordEvent(caller, 'account_deleted', user, {})
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/core/admin/users/:login/restore', async ({ request, params }) => {
    await delay(350)
    const caller = admin(request)
    if (caller instanceof Response) return caller
    const user = findAccount(params.login)
    if (user instanceof Response) return user
    const account = metaOf(user.id)
    if (account.deletedAt !== null) {
      account.deletedAt = null
      recordEvent(caller, 'account_restored', user, {})
    }
    return HttpResponse.json(toAdminUserDetail(user))
  }),

  http.get('/api/core/admin/events', async ({ request }) => {
    await delay(250)
    const caller = admin(request)
    if (caller instanceof Response) return caller
    const params = new URL(request.url).searchParams
    const errors: FieldErrors = {}
    const type = params.get('type')
    if (type !== null && !EVENT_TYPES.includes(type)) errors.Type = ['Unknown event type.']
    const from = params.has('from') ? Date.parse(params.get('from') ?? '') : null
    if (from !== null && Number.isNaN(from)) errors.From = ['From must be an ISO 8601 date-time.']
    const to = params.has('to') ? Date.parse(params.get('to') ?? '') : null
    if (to !== null && Number.isNaN(to)) errors.To = ['To must be an ISO 8601 date-time.']
    const page = positiveInt(params.get('page'), 1)
    if (page === null) errors.Page = ['Page must be a whole number from 1.']
    const pageSize = positiveInt(params.get('pageSize'), 50)
    if (pageSize === null || pageSize > EVENTS_PAGE_SIZE_MAX) {
      errors.PageSize = [`PageSize must be from 1 to ${EVENTS_PAGE_SIZE_MAX}.`]
    }
    if (Object.keys(errors).length > 0 || page === null || pageSize === null) {
      return invalid(errors)
    }
    const actor = params.get('actor')?.toLowerCase()
    const matches = events
      .filter((event) => {
        const at = Date.parse(event.at)
        return (
          (type === null || event.type === type) &&
          (actor === undefined || event.actorLogin === actor) &&
          (from === null || at >= from) &&
          (to === null || at < to)
        )
      })
      .reverse()
    return HttpResponse.json({
      items: matches.slice((page - 1) * pageSize, page * pageSize),
      total: matches.length,
      page,
      pageSize,
    } satisfies AdminPage<AdminEvent>)
  }),
]
