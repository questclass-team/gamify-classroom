import type { AdminUser, AdminUserQuery, AdminUserStatus } from '../../api/accounts'
import type { GrantableRole, UserAccount } from '../../api/admin'
import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import type { Role } from '../../api/types'
import { dateTimeFormat, plural } from '../../format'
import { activeGroupCount, ROLE_GENITIVE, roleChangeErrorMessage } from './teacherRole'

export const ACCOUNTS_PAGE_SIZE = 25
/** Role changes of a selection are sent per account; this many run at once. */
export const ROLE_CHANGE_CONCURRENCY = 4
/** "Ostatnie logowanie: ponad 30 dni temu". */
export const STALE_LOGIN_DAYS = 30
/** The search is sent once typing pauses this long. */
export const SEARCH_DEBOUNCE_MS = 300

export type LastLoginFilter = 'any' | 'stale' | 'never'

/** The account list's filters as they live in the page's URL. */
export interface AccountFilters {
  query: string
  role: Role | null
  lastLogin: LastLoginFilter
  status: AdminUserStatus
  page: number
}

const ROLES: readonly string[] = ['admin', 'teacher', 'student'] satisfies Role[]

/** Filters from the URL (`?q=&role=&login=stale|never&status=deleted&page=`); junk falls back. */
export function parseAccountFilters(params: URLSearchParams): AccountFilters {
  const role = params.get('role')
  const lastLogin = params.get('login')
  const page = Number(params.get('page'))
  return {
    query: params.get('q') ?? '',
    role: role !== null && ROLES.includes(role) ? (role as Role) : null,
    lastLogin: lastLogin === 'stale' || lastLogin === 'never' ? lastLogin : 'any',
    status: params.get('status') === 'deleted' ? 'deleted' : 'active',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/** The URL form of the filters, defaults left out so a plain `/admin/konta` stays plain. */
export function accountFiltersSearch(filters: AccountFilters): URLSearchParams {
  const params = new URLSearchParams()
  const query = filters.query.trim()
  if (query !== '') params.set('q', query)
  if (filters.role !== null) params.set('role', filters.role)
  if (filters.lastLogin !== 'any') params.set('login', filters.lastLogin)
  if (filters.status !== 'active') params.set('status', filters.status)
  if (filters.page > 1) params.set('page', String(filters.page))
  return params
}

/** The API request for the filters; "ponad 30 dni temu" counts back from `now`. */
export function accountsQuery(filters: AccountFilters, now: number): AdminUserQuery {
  return {
    query: filters.query.trim() || undefined,
    role: filters.role ?? undefined,
    lastLoginBefore:
      filters.lastLogin === 'stale'
        ? new Date(now - STALE_LOGIN_DAYS * 86_400_000).toISOString()
        : undefined,
    neverLoggedIn: filters.lastLogin === 'never' || undefined,
    status: filters.status,
    page: filters.page,
    pageSize: ACCOUNTS_PAGE_SIZE,
  }
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

export function lastLoginLabel(lastLoginAt: string | null): string {
  return lastLoginAt === null ? 'nigdy' : dateTimeFormat.format(new Date(lastLoginAt))
}

export function accountsCount(count: number): string {
  return `${count} ${plural(count, 'konto', 'konta', 'kont')}`
}

// ---- delete and restore ----

/** Polish message for a failed DELETE /admin/users/{login}. */
export function deleteErrorMessage(error: unknown, login: string): string {
  if (error instanceof ApiError && error.status === 404) {
    return `Nie ma konta o loginie „${login}”. Odśwież listę.`
  }
  if (error instanceof ApiError && error.status === 409) {
    if (error.problem?.title === 'Users.AdminRoleLocked') {
      return `Konto „${login}” należy do administratora. Kont administratorów nie można usuwać.`
    }
    if (error.problem?.title === 'Users.TeacherHasActiveGroups') {
      const count = activeGroupCount(error.problem.detail)
      const groups =
        count === null
          ? 'aktywne grupy'
          : `${count} ${plural(count, 'aktywną grupę', 'aktywne grupy', 'aktywnych grup')}`
      return `Prowadzący „${login}” ma jeszcze ${groups}. Zanim usuniesz konto, musi je zarchiwizować.`
    }
    return 'Tego konta nie można teraz usunąć.'
  }
  return apiErrorMessage(error, {
    403: 'Usuwanie kont jest dostępne wyłącznie dla administratora.',
  })
}

/** Polish message for a failed POST /admin/users/{login}/restore. */
export function restoreErrorMessage(error: unknown, login: string): string {
  return apiErrorMessage(error, {
    404: `Nie ma konta o loginie „${login}”. Odśwież listę.`,
    403: 'Przywracanie kont jest dostępne wyłącznie dla administratora.',
  })
}

// ---- bulk role change ----

/** Admin accounts are never sent: their role cannot change, the report lists them as skipped. */
export function splitRoleSelection(accounts: readonly AdminUser[]): {
  send: AdminUser[]
  skipped: AdminUser[]
} {
  return {
    send: accounts.filter((account) => account.role !== 'admin'),
    skipped: accounts.filter((account) => account.role === 'admin'),
  }
}

/** The confirmation text for a selection; `skipped` admin accounts are named as left out. */
export function bulkRoleConfirmBody(role: GrantableRole, send: number, skipped: number): string {
  const one = send === 1
  const accounts = one ? 'Zaznaczone konto' : `Zaznaczone konta (${send})`
  const effect =
    role === 'teacher'
      ? `${accounts} ${one ? 'dostanie' : 'dostaną'} rolę prowadzącego. Studenci, którzy należą do aktywnych grup, jej nie dostaną.`
      : `${accounts} ${one ? 'straci rolę prowadzącego i stanie się kontem studenta' : 'stracą rolę prowadzącego i staną się kontami studentów'}. Prowadzący z aktywnymi grupami zachowają rolę.`
  const left =
    skipped === 0
      ? ''
      : ` ${skipped} ${plural(skipped, 'konto administratora zostanie pominięte', 'konta administratorów zostaną pominięte', 'kont administratorów zostanie pominiętych')}.`
  return `${effect}${left}`
}

export type BulkRoleOutcome = 'changed' | 'already' | 'skipped' | 'failed'

export interface BulkRoleRow {
  login: string
  displayName: string
  outcome: BulkRoleOutcome
  message: string
}

export interface BulkRoleReport {
  role: GrantableRole
  rows: BulkRoleRow[]
  counts: Record<BulkRoleOutcome, number>
}

/**
 * The per-account report of a bulk role change. `sent[i]` got `results[i]`; Core answers 200 also
 * when the account already had the role, so "already" is read from the role the list showed.
 */
export function buildBulkRoleReport(
  role: GrantableRole,
  sent: readonly AdminUser[],
  results: readonly PromiseSettledResult<UserAccount>[],
  skipped: readonly AdminUser[],
): BulkRoleReport {
  const rows: BulkRoleRow[] = sent.map((account, index) => {
    const result = results[index]
    const who = { login: account.login, displayName: account.displayName }
    if (result.status === 'rejected') {
      return {
        ...who,
        outcome: 'failed',
        message: roleChangeErrorMessage(result.reason, account.login),
      }
    }
    return account.role === role
      ? { ...who, outcome: 'already', message: `Już ma rolę ${ROLE_GENITIVE[role]}.` }
      : {
          ...who,
          outcome: 'changed',
          message: `Ma teraz rolę ${ROLE_GENITIVE[result.value.role]}.`,
        }
  })
  for (const account of skipped) {
    rows.push({
      login: account.login,
      displayName: account.displayName,
      outcome: 'skipped',
      message: 'Konto administratora: jego roli nie można zmienić.',
    })
  }
  const counts: Record<BulkRoleOutcome, number> = { changed: 0, already: 0, skipped: 0, failed: 0 }
  for (const row of rows) counts[row.outcome] += 1
  return { role, rows, counts }
}

/** One sentence for the top of the report. */
export function bulkRoleReportTitle(report: BulkRoleReport): string {
  const total = report.rows.length
  const { changed, failed } = report.counts
  const verb = report.role === 'teacher' ? 'Nadano rolę prowadzącego' : 'Odebrano rolę prowadzącego'
  if (changed === 0) {
    return failed === 0 ? 'Żadne konto nie wymagało zmiany.' : 'Nie zmieniono roli żadnego konta.'
  }
  return changed === total
    ? `${verb}: ${accountsCount(changed)}.`
    : `${verb}: ${changed} z ${total} kont.`
}
