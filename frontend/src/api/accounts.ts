import { apiRequest } from './client'
import type { Role } from './types'

// PROPOSED contract for SCRUM-85 (accounts) and SCRUM-89 (event log), Core, no backend yet, served
// by MSW (mocks/accounts.ts): adapt here when it lands. Admin only (401 without a token, 403 for
// others); times are ISO 8601 UTC; errors are problem details with PascalCase keys (`errors.Role`).
//   GET    /api/core/admin/users?query&role&lastLoginBefore&neverLoggedIn&status&page&pageSize
//   GET    /api/core/admin/users/{login}            AdminUserDetail (deleted accounts too)
//   DELETE /api/core/admin/users/{login}            204, soft delete (again → 204)
//   POST   /api/core/admin/users/{login}/restore    200 AdminUserDetail
//   GET    /api/core/admin/events?type&actor&from&to&page&pageSize
// The role itself changes through PUT …/users/{login}/role (`changeUserRole` in api/admin.ts).

/** Longest `query` the account list accepts. */
export const ADMIN_USER_QUERY_MAX_LENGTH = 100
/** Largest `pageSize` of the account list. */
export const ADMIN_USERS_PAGE_SIZE_MAX = 100

export type AdminUserStatus = 'active' | 'deleted'

/**
 * PROPOSED for SCRUM-85: an account in the admin's list. `createdAt` is when it was imported (or
 * bootstrapped); `lastLoginAt` is null until the first sign-in; `deletedAt` is set by DELETE.
 */
export interface AdminUser {
  id: string
  login: string
  displayName: string
  firstName: string
  lastName: string
  role: Role
  createdAt: string
  lastLoginAt: string | null
  deletedAt: string | null
}

/** PROPOSED for SCRUM-85: a group of the account; `relation` says whether it leads or attends it. */
export interface AdminUserGroup {
  id: string
  name: string
  relation: 'teacher' | 'student'
  archivedAt: string | null
}

/** PROPOSED for SCRUM-85: GET /admin/users/{login} and POST …/restore. */
export interface AdminUserDetail extends AdminUser {
  groups: AdminUserGroup[]
}

/** PROPOSED for SCRUM-85 / SCRUM-89: one page of a list, `total` counts every match. */
export interface AdminPage<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** PROPOSED for SCRUM-85: GET /admin/users. */
export type AdminUserPage = AdminPage<AdminUser>

/**
 * PROPOSED for SCRUM-85: the filters of GET /admin/users. `query` matches part of the login or of
 * "First Last" (case and Polish diacritics ignored); `lastLoginBefore` keeps accounts that last
 * signed in before it (never-signed-in left out); `neverLoggedIn` cannot go with `lastLoginBefore`.
 */
export interface AdminUserQuery {
  query?: string
  role?: Role
  lastLoginBefore?: string
  neverLoggedIn?: boolean
  status?: AdminUserStatus
  page?: number
  pageSize?: number
}

/** The query string of GET /admin/users ("" or "?…"): empty and unset filters are left out. */
export function adminUsersSearch(query: AdminUserQuery): string {
  const params = new URLSearchParams()
  const text = query.query?.trim() ?? ''
  if (text !== '') params.set('query', text)
  if (query.role !== undefined) params.set('role', query.role)
  if (query.lastLoginBefore !== undefined) params.set('lastLoginBefore', query.lastLoginBefore)
  if (query.neverLoggedIn === true) params.set('neverLoggedIn', 'true')
  if (query.status !== undefined) params.set('status', query.status)
  if (query.page !== undefined) params.set('page', String(query.page))
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize))
  const search = params.toString()
  return search === '' ? '' : `?${search}`
}

function userUrl(login: string): string {
  return `/api/core/admin/users/${encodeURIComponent(login)}`
}

/** Ordered by last name, first name, login (Polish collation). 400 for a filter out of range. */
export function fetchAdminUsers(query: AdminUserQuery, signal?: AbortSignal) {
  return apiRequest<AdminUserPage>(`/api/core/admin/users${adminUsersSearch(query)}`, { signal })
}

/** 404 `Users.NotFound`. */
export function fetchAdminUser(login: string, signal?: AbortSignal) {
  return apiRequest<AdminUserDetail>(userUrl(login), { signal })
}

/**
 * Soft delete: the account can no longer sign in and its sessions end; groups and game history
 * stay. 404 `Users.NotFound`; 409 `Users.AdminRoleLocked`, `Users.TeacherHasActiveGroups`
 * (`detail` gives the number of active groups).
 */
export function deleteAdminUser(login: string): Promise<void> {
  return apiRequest<void>(userUrl(login), { method: 'DELETE' })
}

/** Undoes the delete (an active account comes back unchanged). 404 `Users.NotFound`. */
export function restoreAdminUser(login: string): Promise<AdminUserDetail> {
  return apiRequest<AdminUserDetail>(`${userUrl(login)}/restore`, { method: 'POST' })
}

// ---- event log (SCRUM-89) ----

export type AdminEventType =
  | 'login_failed'
  | 'accounts_imported'
  | 'role_changed'
  | 'group_archived'
  | 'group_restored'
  | 'account_deleted'
  | 'account_restored'
  | 'system_message_changed'

/** PROPOSED for SCRUM-89: one entry of the event log; `details` depend on `type`. */
export interface AdminEvent {
  id: string
  at: string
  type: AdminEventType
  actorLogin: string
  actorName: string
  targetType: string | null
  targetId: string | null
  targetLabel: string | null
  details: Record<string, unknown>
}

/** PROPOSED for SCRUM-89: `details` of `accounts_imported`: the file and its counts. */
export interface AccountsImportedDetails {
  fileName: string
  added: number
  skipped: number
}

export interface AccountsImportedEvent extends AdminEvent {
  type: 'accounts_imported'
  details: AccountsImportedDetails & Record<string, unknown>
}

/** Page size of the import history. */
export const IMPORT_HISTORY_PAGE_SIZE = 20

/** The CSV imports, newest first (SCRUM-84): GET /admin/events?type=accounts_imported. */
export function fetchImportHistory(page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({
    type: 'accounts_imported',
    page: String(page),
    pageSize: String(IMPORT_HISTORY_PAGE_SIZE),
  })
  return apiRequest<AdminPage<AccountsImportedEvent>>(`/api/core/admin/events?${params}`, {
    signal,
  })
}
