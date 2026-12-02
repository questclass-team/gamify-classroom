import { apiRequest } from './client'
import type { CurrentUser, Role, UserImportReport } from './types'

export function importUsers(file: File): Promise<UserImportReport> {
  const formData = new FormData()
  formData.append('file', file)
  return apiRequest<UserImportReport>('/api/core/admin/users/import', {
    method: 'POST',
    formData,
  })
}

/** The roles the admin can set: the administrator role is never granted or taken away (FR-05). */
export type GrantableRole = Extract<Role, 'teacher' | 'student'>

/** PUT /api/core/admin/users/{login}/role */
export interface ChangeUserRoleRequest {
  role: GrantableRole
}

/** An account as the admin sees it: the same shape as `user` in the session responses. */
export type UserAccount = CurrentUser

/**
 * Grants (`teacher`) or takes away (`student`) the teacher role. 200 also when the account already
 * had the role; 404 `Users.NotFound`; 409 `Users.AdminRoleLocked`, `Users.TeacherHasActiveGroups`,
 * `Users.StudentInActiveGroups` (`detail` gives the number of active groups).
 */
export function changeUserRole(login: string, role: GrantableRole): Promise<UserAccount> {
  return apiRequest<UserAccount>(`/api/core/admin/users/${encodeURIComponent(login)}/role`, {
    method: 'PUT',
    json: { role } satisfies ChangeUserRoleRequest,
  })
}
