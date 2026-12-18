import { beforeEach, describe, expect, it } from 'vitest'
import type { SystemMessage } from '../api/systemMessage'
import { bannerMessage, readDismissed, saveDismissed } from './systemMessage'

const NOW = Date.parse('2026-12-18T12:00:00Z')

function message(updatedAt: string, expiresAt = '2026-12-19T12:00:00Z'): SystemMessage {
  return {
    text: 'Przerwa techniczna w sobotę.',
    level: 'warning',
    expiresAt,
    updatedAt,
    updatedBy: 'Anna Administratorka',
  }
}

describe('bannerMessage', () => {
  it('shows a message until it expires', () => {
    const current = message('2026-12-18T09:00:00Z')
    expect(bannerMessage(current, NOW, null)).toBe(current)
    expect(bannerMessage(current, Date.parse('2026-12-19T11:59:59Z'), null)).toBe(current)
    expect(bannerMessage(current, Date.parse('2026-12-19T12:00:00Z'), null)).toBeNull()
  })

  it('shows nothing without a message', () => {
    expect(bannerMessage(null, NOW, null)).toBeNull()
  })

  it('hides the message the user closed, but not a newer one', () => {
    const closed = message('2026-12-18T09:00:00Z')
    expect(bannerMessage(closed, NOW, closed.updatedAt)).toBeNull()
    const newer = message('2026-12-18T11:30:00Z')
    expect(bannerMessage(newer, NOW, closed.updatedAt)).toBe(newer)
  })
})

describe('dismissal storage', () => {
  beforeEach(() => sessionStorage.clear())

  it('remembers the closed message per login', () => {
    const closed = message('2026-12-18T09:00:00Z')
    expect(readDismissed(sessionStorage, 'admin')).toBeNull()
    saveDismissed(sessionStorage, 'admin', closed)
    expect(readDismissed(sessionStorage, 'admin')).toBe(closed.updatedAt)
    expect(readDismissed(sessionStorage, 'student')).toBeNull()
  })
})
