import { describe, expect, it } from 'vitest'
import { adminUsersSearch, type AdminUser } from '../../api/accounts'
import type { UserAccount } from '../../api/admin'
import { ApiError } from '../../api/client'
import {
  accountFiltersSearch,
  accountsQuery,
  buildBulkRoleReport,
  bulkRoleReportTitle,
  deleteErrorMessage,
  pageCount,
  parseAccountFilters,
  splitRoleSelection,
} from './accounts'

function account(login: string, role: AdminUser['role']): AdminUser {
  return {
    id: `u-${login}`,
    login,
    displayName: login.toUpperCase(),
    firstName: login,
    lastName: login,
    role,
    createdAt: '2026-09-15T08:00:00Z',
    lastLoginAt: null,
    deletedAt: null,
  }
}

const NOW = Date.parse('2026-12-18T12:00:00Z')

describe('account filters in the URL', () => {
  it('reads the filters and falls back on junk', () => {
    expect(
      parseAccountFilters(
        new URLSearchParams('q=Wójcik&role=teacher&login=never&status=deleted&page=3'),
      ),
    ).toEqual({ query: 'Wójcik', role: 'teacher', lastLogin: 'never', status: 'deleted', page: 3 })
    expect(
      parseAccountFilters(new URLSearchParams('role=boss&login=yesterday&status=gone&page=-2')),
    ).toEqual({ query: '', role: null, lastLogin: 'any', status: 'active', page: 1 })
  })

  it('leaves the defaults out and round-trips', () => {
    const plain = parseAccountFilters(new URLSearchParams())
    expect(accountFiltersSearch(plain).toString()).toBe('')
    const search = accountFiltersSearch({ ...plain, query: '  kowal ', role: 'student', page: 2 })
    expect(search.toString()).toBe('q=kowal&role=student&page=2')
    expect(parseAccountFilters(search)).toEqual({
      ...plain,
      query: 'kowal',
      role: 'student',
      page: 2,
    })
  })
})

describe('the account list request', () => {
  const filters = parseAccountFilters(new URLSearchParams())

  it('sends only the filters that are set', () => {
    expect(adminUsersSearch(accountsQuery(filters, NOW))).toBe('?status=active&page=1&pageSize=25')
    expect(
      adminUsersSearch(accountsQuery({ ...filters, query: ' nowak ', role: 'teacher' }, NOW)),
    ).toBe('?query=nowak&role=teacher&status=active&page=1&pageSize=25')
  })

  it('turns "ponad 30 dni temu" into lastLoginBefore and "nigdy" into neverLoggedIn', () => {
    const stale = accountsQuery({ ...filters, lastLogin: 'stale' }, NOW)
    expect(stale.lastLoginBefore).toBe('2026-11-18T12:00:00.000Z')
    expect(stale.neverLoggedIn).toBeUndefined()
    const never = accountsQuery({ ...filters, lastLogin: 'never' }, NOW)
    expect(never.lastLoginBefore).toBeUndefined()
    expect(adminUsersSearch(never)).toContain('neverLoggedIn=true')
  })

  it('counts pages, one at least', () => {
    expect(pageCount(0, 25)).toBe(1)
    expect(pageCount(25, 25)).toBe(1)
    expect(pageCount(26, 25)).toBe(2)
  })
})

describe('bulk role change report', () => {
  const ok = (login: string, role: UserAccount['role']): PromiseSettledResult<UserAccount> => ({
    status: 'fulfilled',
    value: { id: `u-${login}`, login, displayName: login, role },
  })

  it('skips admin accounts instead of sending them', () => {
    const { send, skipped } = splitRoleSelection([
      account('admin', 'admin'),
      account('ewa', 'student'),
    ])
    expect(send.map((a) => a.login)).toEqual(['ewa'])
    expect(skipped.map((a) => a.login)).toEqual(['admin'])
  })

  it('tells changed, already, failed (with the Polish reason) and skipped apart', () => {
    const sent = [account('ewa', 'student'), account('jan', 'teacher'), account('ola', 'student')]
    const failure = new ApiError(
      409,
      { title: 'Users.StudentInActiveGroups', status: 409, detail: 'Member of 2 active group(s).' },
      'conflict',
    )
    const report = buildBulkRoleReport(
      'teacher',
      sent,
      [ok('ewa', 'teacher'), ok('jan', 'teacher'), { status: 'rejected', reason: failure }],
      [account('admin', 'admin')],
    )
    expect(report.rows.map((row) => [row.login, row.outcome])).toEqual([
      ['ewa', 'changed'],
      ['jan', 'already'],
      ['ola', 'failed'],
      ['admin', 'skipped'],
    ])
    expect(report.rows[2].message).toContain('należy jeszcze do 2 aktywnych grup')
    expect(report.counts).toEqual({ changed: 1, already: 1, skipped: 1, failed: 1 })
    expect(bulkRoleReportTitle(report)).toBe('Nadano rolę prowadzącego: 1 z 4 kont.')
  })

  it('says so when nothing needed a change', () => {
    const report = buildBulkRoleReport(
      'student',
      [account('jan', 'student')],
      [ok('jan', 'student')],
      [],
    )
    expect(bulkRoleReportTitle(report)).toBe('Żadne konto nie wymagało zmiany.')
  })
})

describe('delete errors', () => {
  it('names the active groups a teacher still has', () => {
    const error = new ApiError(
      409,
      { title: 'Users.TeacherHasActiveGroups', status: 409, detail: '3 active group(s)' },
      'conflict',
    )
    expect(deleteErrorMessage(error, 'jan')).toBe(
      'Prowadzący „jan” ma jeszcze 3 aktywne grupy. Zanim usuniesz konto, musi je zarchiwizować.',
    )
  })
})
