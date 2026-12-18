import { describe, expect, it } from 'vitest'
import {
  defaultExpiry,
  expiryBounds,
  fromLocalInput,
  messageErrors,
  toLocalInput,
} from './systemMessageForm'

const NOW = Date.parse('2026-12-18T12:00:00Z')
const HOUR = 60 * 60 * 1000
const valid = {
  text: 'Przerwa techniczna w sobotę 8:00–10:00.',
  level: 'info',
  expiresAt: new Date(NOW + 24 * HOUR).toISOString(),
}

describe('messageErrors', () => {
  it('accepts a message of 1 to 300 characters, info or warning, expiring within 30 days', () => {
    expect(messageErrors(valid, NOW)).toEqual({})
    expect(messageErrors({ ...valid, level: 'warning', text: 'x'.repeat(300) }, NOW)).toEqual({})
    expect(
      messageErrors({ ...valid, expiresAt: new Date(NOW + 30 * 24 * HOUR).toISOString() }, NOW),
    ).toEqual({})
  })

  it('rejects an empty or blank text and one over 300 characters (after trimming)', () => {
    expect(messageErrors({ ...valid, text: '   ' }, NOW).text).toBe('Wpisz treść komunikatu.')
    expect(messageErrors({ ...valid, text: undefined }, NOW).text).toBe('Wpisz treść komunikatu.')
    expect(messageErrors({ ...valid, text: ` ${'x'.repeat(300)} ` }, NOW)).toEqual({})
    expect(messageErrors({ ...valid, text: 'x'.repeat(301) }, NOW).text).toBe(
      'Komunikat może mieć najwyżej 300 znaków (teraz ma 301).',
    )
  })

  it('rejects a level other than info or warning', () => {
    expect(messageErrors({ ...valid, level: 'error' }, NOW).level).toBeDefined()
    expect(messageErrors({ ...valid, level: undefined }, NOW).level).toBeDefined()
  })

  it('rejects a missing, past or too distant expiry', () => {
    expect(messageErrors({ ...valid, expiresAt: '' }, NOW).expiresAt).toBe(
      'Podaj datę i godzinę wygaśnięcia.',
    )
    expect(messageErrors({ ...valid, expiresAt: new Date(NOW).toISOString() }, NOW).expiresAt).toBe(
      'Termin wygaśnięcia musi być w przyszłości.',
    )
    expect(
      messageErrors({ ...valid, expiresAt: new Date(NOW + 30 * 24 * HOUR + 1).toISOString() }, NOW)
        .expiresAt,
    ).toBe('Komunikat może być widoczny najwyżej 30 dni od teraz.')
  })
})

describe('datetime-local values', () => {
  it('round-trips an instant to the minute in the browser time zone', () => {
    const at = Date.parse('2026-12-24T17:45:00Z')
    expect(fromLocalInput(toLocalInput(at))).toBe('2026-12-24T17:45:00.000Z')
  })

  it('reads nothing from an empty or malformed value', () => {
    expect(fromLocalInput('')).toBeNull()
    expect(fromLocalInput('2026-12-24')).toBeNull()
    expect(fromLocalInput('jutro 10:00')).toBeNull()
  })

  it('defaults to a day ahead, which passes the checks', () => {
    const expiresAt = fromLocalInput(defaultExpiry(NOW))
    expect(Date.parse(expiresAt!) - NOW).toBeGreaterThan(23 * HOUR)
    expect(messageErrors({ ...valid, expiresAt }, NOW)).toEqual({})
  })

  it('bounds the input to the next minute and 30 days ahead, both accepted', () => {
    const { min, max } = expiryBounds(NOW)
    expect(messageErrors({ ...valid, expiresAt: fromLocalInput(min) }, NOW)).toEqual({})
    expect(messageErrors({ ...valid, expiresAt: fromLocalInput(max) }, NOW)).toEqual({})
  })
})
