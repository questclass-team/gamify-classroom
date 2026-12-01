import { describe, expect, it } from 'vitest'
import {
  BONUS_DESCRIPTION_MAX_LENGTH,
  BONUS_LIMIT_MAX,
  BONUS_NAME_MAX_LENGTH,
  BONUS_PRICE_MAX,
  type Bonus,
} from '../../../api/types'
import { bonusToDraft, validateBonus, type BonusDraft } from './bonusForm'

function draft(change: Partial<BonusDraft> = {}): BonusDraft {
  return { name: 'Dodatkowa próba', description: '', price: '50', limit: '', ...change }
}

/** "1 000 000" with whatever space Intl uses, so the test does not depend on it. */
function plain(text: string | undefined): string | undefined {
  return text?.replace(/\s/g, ' ')
}

describe('validateBonus', () => {
  it('returns a trimmed request with numbers and no limit for an empty limit field', () => {
    expect(
      validateBonus({
        name: '  Dodatkowa próba na kolokwium ',
        description: ' Jedna dodatkowa próba ',
        price: ' 50 ',
        limit: '  ',
      }),
    ).toEqual({
      valid: true,
      request: {
        name: 'Dodatkowa próba na kolokwium',
        description: 'Jedna dodatkowa próba',
        price: 50,
        limit: null,
      },
    })
  })

  it('allows a free bonus and limit 0 (visible, not for sale)', () => {
    expect(validateBonus(draft({ price: '0', limit: '0' }))).toEqual({
      valid: true,
      request: { name: 'Dodatkowa próba', description: '', price: 0, limit: 0 },
    })
  })

  it('accepts the upper bounds of the game service', () => {
    const result = validateBonus(
      draft({
        name: 'x'.repeat(BONUS_NAME_MAX_LENGTH),
        description: 'x'.repeat(BONUS_DESCRIPTION_MAX_LENGTH),
        price: String(BONUS_PRICE_MAX),
        limit: String(BONUS_LIMIT_MAX),
      }),
    )
    expect(result.valid).toBe(true)
  })

  it('requires a name and a price', () => {
    expect(validateBonus(draft({ name: '   ', price: '' }))).toEqual({
      valid: false,
      errors: { name: 'Podaj nazwę bonusu.', price: 'Podaj cenę bonusu (0 = za darmo).' },
    })
  })

  it('rejects texts over their limits', () => {
    expect(
      validateBonus(
        draft({
          name: 'x'.repeat(BONUS_NAME_MAX_LENGTH + 1),
          description: 'x'.repeat(BONUS_DESCRIPTION_MAX_LENGTH + 1),
        }),
      ),
    ).toEqual({
      valid: false,
      errors: {
        name: `Nazwa może mieć najwyżej ${BONUS_NAME_MAX_LENGTH} znaków.`,
        description: `Opis może mieć najwyżej ${BONUS_DESCRIPTION_MAX_LENGTH} znaków.`,
      },
    })
  })

  it.each([
    ['abc', 'Wpisz cenę jako liczbę, np. 50.'],
    ['1e3', 'Wpisz cenę jako liczbę, np. 50.'],
    ['12.5', 'Cena musi być liczbą całkowitą.'],
    ['12,5', 'Cena musi być liczbą całkowitą.'],
    ['-5', 'Cena nie może być ujemna.'],
    [String(BONUS_PRICE_MAX + 1), 'Cena może wynosić najwyżej 2 147 483 647.'],
  ])('rejects price %j', (price, message) => {
    const result = validateBonus(draft({ price }))
    expect(result.valid).toBe(false)
    if (!result.valid) expect(plain(result.errors.price)).toBe(message)
  })

  it.each([
    ['-1', 'Limit nie może być ujemny.'],
    ['2.5', 'Limit musi być liczbą całkowitą.'],
    ['dużo', 'Wpisz limit jako liczbę, np. 50.'],
    [String(BONUS_LIMIT_MAX + 1), 'Limit może wynosić najwyżej 10 000.'],
  ])('rejects limit %j', (limit, message) => {
    const result = validateBonus(draft({ limit }))
    expect(result.valid).toBe(false)
    if (!result.valid) expect(plain(result.errors.limit)).toBe(message)
  })
})

describe('bonusToDraft', () => {
  it('fills the form with a saved bonus, leaving the limit empty when there is none', () => {
    const bonus: Bonus = {
      id: 1,
      groupId: 'g-1',
      name: 'Dodatkowa próba',
      description: 'Opis',
      price: 0,
      limit: null,
      createdAt: '2026-12-01T10:00:00Z',
    }
    expect(bonusToDraft(bonus)).toEqual({
      name: 'Dodatkowa próba',
      description: 'Opis',
      price: '0',
      limit: '',
    })
    expect(bonusToDraft({ ...bonus, limit: 0 }).limit).toBe('0')
  })
})
