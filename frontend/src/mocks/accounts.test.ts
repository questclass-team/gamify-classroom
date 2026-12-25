import { describe, expect, it } from 'vitest'
import type { AdminUser } from '../api/accounts'
import { listMockAccounts } from './accounts'

function account(
  login: string,
  firstName: string,
  lastName: string,
  extra: Partial<AdminUser> = {},
): AdminUser {
  return {
    id: `u-${login}`,
    login,
    displayName: `${firstName} ${lastName}`,
    firstName,
    lastName,
    role: 'student',
    createdAt: '2026-09-15T08:00:00Z',
    lastLoginAt: '2026-12-01T10:00:00Z',
    deletedAt: null,
    ...extra,
  }
}

const accounts = [
  account('kwojcik', 'Katarzyna', 'Wójcik'),
  account('lstepien', 'Lena', 'Stępień', { lastLoginAt: null }),
  account('ecwiklinska', 'Emilia', 'Ćwiklińska', { lastLoginAt: '2026-08-01T10:00:00Z' }),
  account('acichy', 'Adam', 'Cichy', { role: 'teacher' }),
  account('ltomaszewski', 'Łukasz', 'Tomaszewski'),
  account('dnowakowski', 'Dawid', 'Nowakowski', { deletedAt: '2026-11-30T10:15:00Z' }),
]

function list(search: string) {
  const result = listMockAccounts(accounts, new URLSearchParams(search))
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.page
}

const logins = (search: string) => list(search).items.map((item) => item.login)

describe('mock account list', () => {
  it('orders by last name in Polish collation and hides deleted accounts by default', () => {
    expect(logins('')).toEqual(['acichy', 'ecwiklinska', 'lstepien', 'ltomaszewski', 'kwojcik'])
    expect(logins('status=deleted')).toEqual(['dnowakowski'])
  })

  it('ignores case and Polish diacritics in the login and the full name', () => {
    expect(logins('query=WOJCIK')).toEqual(['kwojcik'])
    expect(logins('query=lukasz')).toEqual(['ltomaszewski'])
    expect(logins('query=ćwik')).toEqual(['ecwiklinska'])
    expect(logins('query=lena stepien')).toEqual(['lstepien'])
  })

  it('filters by role and last sign-in', () => {
    expect(logins('role=teacher')).toEqual(['acichy'])
    expect(logins('neverLoggedIn=true')).toEqual(['lstepien'])
    // Never-signed-in accounts are not "before" any date.
    expect(logins('lastLoginBefore=2026-11-01T00:00:00Z')).toEqual(['ecwiklinska'])
  })

  it('pages with the total of all matches', () => {
    const page = list('pageSize=2&page=2')
    expect(page.items.map((item) => item.login)).toEqual(['lstepien', 'ltomaszewski'])
    expect(page).toMatchObject({ total: 5, page: 2, pageSize: 2 })
  })

  it('rejects parameters out of range with the field errors', () => {
    const result = listMockAccounts(
      accounts,
      new URLSearchParams(
        'role=boss&status=gone&page=0&pageSize=101&neverLoggedIn=true&lastLoginBefore=2026-11-01T00:00:00Z',
      ),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual([
        'LastLoginBefore',
        'Page',
        'PageSize',
        'Role',
        'Status',
      ])
    }
  })
})
