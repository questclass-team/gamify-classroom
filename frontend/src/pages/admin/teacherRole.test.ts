import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import type { CurrentUser, ProblemDetails } from '../../api/types'
import { changeMockUserRole } from '../../mocks/adminRoles'
import type { MockGroup } from '../../mocks/data'
import {
  loginError,
  normalizeLogin,
  roleChangedMessage,
  roleChangeErrorMessage,
} from './teacherRole'

function apiError(status: number, problem: ProblemDetails | null = null) {
  return new ApiError(status, problem, problem?.detail ?? `HTTP ${status}`)
}

describe('login', () => {
  it('trims and lower-cases, as Core matches logins in any letter case', () => {
    expect(normalizeLogin('  JKowalski ')).toBe('jkowalski')
    expect(loginError('  JKowalski ')).toBeNull()
    expect(loginError('j.kowalski_2-a')).toBeNull()
  })

  it('rejects an empty login and characters an LDAP login cannot have', () => {
    expect(loginError('   ')).toBe('Wpisz login konta.')
    expect(loginError('jan kowalski')).not.toBeNull()
    expect(loginError('jkowalski@labs')).not.toBeNull()
    expect(loginError('a/../admin')).not.toBeNull()
    expect(loginError('a'.repeat(65))).not.toBeNull()
    expect(loginError('a'.repeat(64))).toBeNull()
  })
})

describe('roleChangeErrorMessage', () => {
  it('tells the admin how many groups the teacher must archive first', () => {
    const error = apiError(409, {
      title: 'Users.TeacherHasActiveGroups',
      status: 409,
      detail:
        'The teacher still has 2 active group(s). Archive them before taking the teacher role away.',
    })
    expect(roleChangeErrorMessage(error, 'nauczyciel')).toBe(
      'Prowadzący „nauczyciel” ma jeszcze 2 aktywne grupy. Zanim odbierzesz mu rolę, musi je zarchiwizować.',
    )
  })

  it('uses Polish plural forms for the group count', () => {
    const teacher = (count: number) =>
      roleChangeErrorMessage(
        apiError(409, {
          title: 'Users.TeacherHasActiveGroups',
          detail: `still has ${count} active`,
        }),
        'x',
      )
    expect(teacher(1)).toContain('1 aktywną grupę')
    expect(teacher(5)).toContain('5 aktywnych grup')
    const student = (count: number) =>
      roleChangeErrorMessage(
        apiError(409, {
          title: 'Users.StudentInActiveGroups',
          detail: `member of ${count} active`,
        }),
        'student',
      )
    expect(student(1)).toContain('należy jeszcze do 1 aktywnej grupy')
    expect(student(3)).toContain('należy jeszcze do 3 aktywnych grup')
  })

  it('still explains the conflict when detail has no number', () => {
    const error = apiError(409, { title: 'Users.TeacherHasActiveGroups' })
    expect(roleChangeErrorMessage(error, 'x')).toContain('ma jeszcze aktywne grupy')
  })

  it('maps the admin lock, a missing account and a bad role', () => {
    expect(
      roleChangeErrorMessage(apiError(409, { title: 'Users.AdminRoleLocked' }), 'admin'),
    ).toContain('Roli administratora nie można zmienić')
    expect(roleChangeErrorMessage(apiError(404, { title: 'Users.NotFound' }), 'nikt')).toContain(
      'Nie ma konta o loginie „nikt”',
    )
    expect(roleChangeErrorMessage(apiError(400), 'x')).toBe(
      'Można nadać tylko rolę prowadzącego albo studenta.',
    )
    expect(roleChangeErrorMessage(apiError(0), 'x')).toContain('Brak połączenia')
  })
})

describe('roleChangedMessage', () => {
  const account: CurrentUser = {
    id: 'u',
    login: 'bgorska',
    displayName: 'Barbara Górska',
    role: 'teacher',
  }

  it('says "already" only when the page saw that role before', () => {
    expect(roleChangedMessage(account, 'teacher', 'teacher')).toContain('już ma rolę prowadzącego')
    expect(roleChangedMessage(account, 'teacher', 'student')).toBe(
      'Barbara Górska (bgorska) ma teraz rolę prowadzącego.',
    )
    expect(roleChangedMessage(account, 'teacher', undefined)).toContain('ma teraz rolę')
  })
})

describe('changeMockUserRole (mirrors Core)', () => {
  function fixture() {
    const users: CurrentUser[] = [
      { id: 'a', login: 'admin', displayName: 'A', role: 'admin' },
      { id: 't', login: 'busy', displayName: 'T', role: 'teacher' },
      { id: 't2', login: 'free', displayName: 'T2', role: 'teacher' },
      { id: 's', login: 'member', displayName: 'S', role: 'student' },
      { id: 's2', login: 'loner', displayName: 'S2', role: 'student' },
    ]
    const groups: (MockGroup & { archivedAt?: string | null })[] = [
      {
        id: 'g1',
        name: 'G1',
        teacherId: 't',
        members: [{ studentId: 's', addedAt: '' }],
        createdAt: '',
      },
      {
        id: 'g2',
        name: 'G2',
        teacherId: 't2',
        members: [{ studentId: 's2', addedAt: '' }],
        createdAt: '',
        archivedAt: '2026-11-01T00:00:00Z',
      },
    ]
    return { users, groups }
  }

  it('applies the checks in Core order and changes only allowed accounts', () => {
    const { users, groups } = fixture()
    expect(changeMockUserRole(users, groups, 'ADMIN', 'student')).toMatchObject({
      status: 409,
      title: 'Users.AdminRoleLocked',
    })
    expect(changeMockUserRole(users, groups, 'nobody', 'teacher')).toMatchObject({ status: 404 })
    expect(changeMockUserRole(users, groups, 'admin', 'admin')).toMatchObject({ status: 400 })
    expect(changeMockUserRole(users, groups, 'busy', 'student')).toMatchObject({
      status: 409,
      title: 'Users.TeacherHasActiveGroups',
    })
    expect(changeMockUserRole(users, groups, 'member', 'teacher')).toMatchObject({
      status: 409,
      title: 'Users.StudentInActiveGroups',
    })
    // Archived groups block neither change.
    expect(changeMockUserRole(users, groups, 'free', 'student')).toMatchObject({
      ok: true,
      account: { role: 'student' },
    })
    expect(changeMockUserRole(users, groups, 'Loner', 'Teacher')).toMatchObject({
      ok: true,
      account: { role: 'teacher' },
    })
    expect(users.find((user) => user.login === 'loner')?.role).toBe('teacher')
  })
})
