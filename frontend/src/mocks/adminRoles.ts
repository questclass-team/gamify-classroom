import type { CurrentUser } from '../api/types'
import type { MockGroup } from './data'

export type MockRoleChange =
  | { ok: true; account: CurrentUser }
  | { ok: false; status: 400 | 404 | 409; title: string; detail: string }

/** A group counts as active until it is archived (groups without `archivedAt` never were). */
function isActive(group: MockGroup & { archivedAt?: string | null }): boolean {
  return group.archivedAt == null
}

/**
 * Mock of Core's ChangeUserRoleHandler (PUT /admin/users/{login}/role): changes `users` in place
 * with the same checks and in the same order as the backend.
 */
export function changeMockUserRole(
  users: CurrentUser[],
  groups: MockGroup[],
  login: string,
  rawRole: unknown,
): MockRoleChange {
  const role = typeof rawRole === 'string' ? rawRole.toLowerCase() : null
  if (role !== 'teacher' && role !== 'student') {
    return {
      ok: false,
      status: 400,
      title: 'Validation Failed',
      detail: 'Role must be "teacher" or "student".',
    }
  }
  const user = users.find((candidate) => candidate.login === login.toLowerCase())
  if (user === undefined) {
    return {
      ok: false,
      status: 404,
      title: 'Users.NotFound',
      detail: 'No account with this login exists.',
    }
  }
  if (user.role === 'admin') {
    return {
      ok: false,
      status: 409,
      title: 'Users.AdminRoleLocked',
      detail: 'The administrator role cannot be changed.',
    }
  }
  if (user.role === role) return { ok: true, account: { ...user } }

  if (role === 'student') {
    const active = groups.filter((group) => group.teacherId === user.id && isActive(group)).length
    if (active > 0) {
      return {
        ok: false,
        status: 409,
        title: 'Users.TeacherHasActiveGroups',
        detail: `The teacher still has ${active} active group(s). Archive them before taking the teacher role away.`,
      }
    }
  } else {
    const active = groups.filter(
      (group) => isActive(group) && group.members.some((member) => member.studentId === user.id),
    ).length
    if (active > 0) {
      return {
        ok: false,
        status: 409,
        title: 'Users.StudentInActiveGroups',
        detail: `The student is still a member of ${active} active group(s). Remove them from these groups, or archive the groups, before granting the teacher role.`,
      }
    }
  }

  user.role = role
  return { ok: true, account: { ...user } }
}
