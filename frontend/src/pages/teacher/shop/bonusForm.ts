import {
  BONUS_DESCRIPTION_MAX_LENGTH,
  BONUS_LIMIT_MAX,
  BONUS_NAME_MAX_LENGTH,
  BONUS_PRICE_MAX,
  type Bonus,
  type BonusRequest,
} from '../../../api/types'

/** The bonus form as typed: price and limit are the raw input text; an empty limit = no limit. */
export interface BonusDraft {
  name: string
  description: string
  price: string
  limit: string
}

export type BonusErrors = { name?: string; description?: string; price?: string; limit?: string }

export type BonusValidation =
  { valid: true; request: BonusRequest } | { valid: false; errors: BonusErrors }

export const EMPTY_BONUS_DRAFT: BonusDraft = { name: '', description: '', price: '', limit: '' }

/** The form filled with a saved bonus, for editing. */
export function bonusToDraft(bonus: Bonus): BonusDraft {
  return {
    name: bonus.name,
    description: bonus.description,
    price: String(bonus.price),
    limit: bonus.limit === null ? '' : String(bonus.limit),
  }
}

interface Noun {
  /** Subject form, e.g. "Cena". */
  this: string
  /** Object form, e.g. "cenę". */
  it: string
  /** "nie może być ujemna" / "ujemny": the adjective agrees with the noun. */
  negative: string
}

const PRICE: Noun = { this: 'Cena', it: 'cenę', negative: 'ujemna' }
const LIMIT: Noun = { this: 'Limit', it: 'limit', negative: 'ujemny' }

/** Parses a whole number from 0 to `max`; returns an error message when it is not one. */
function parseWhole(raw: string, max: number, noun: Noun): number | string {
  const text = raw.trim()
  if (!/^-?\d+([.,]\d+)?$/.test(text)) return `Wpisz ${noun.it} jako liczbę, np. 50.`
  if (!/^-?\d+$/.test(text)) return `${noun.this} musi być liczbą całkowitą.`
  const value = Number(text)
  if (value < 0) return `${noun.this} nie może być ${noun.negative}.`
  if (value > max) return `${noun.this} może wynosić najwyżej ${max.toLocaleString('pl-PL')}.`
  return value
}

/**
 * Client-side mirror of the game service rules for a bonus (SCRUM-56, FR-24): a name of 1–40
 * characters after trimming, a description up to 200, a whole price from 0 (free) and an optional
 * whole limit per student, where 0 keeps the bonus visible but not for sale.
 */
export function validateBonus(draft: BonusDraft): BonusValidation {
  const errors: BonusErrors = {}

  const name = draft.name.trim()
  if (name === '') errors.name = 'Podaj nazwę bonusu.'
  else if (name.length > BONUS_NAME_MAX_LENGTH) {
    errors.name = `Nazwa może mieć najwyżej ${BONUS_NAME_MAX_LENGTH} znaków.`
  }

  const description = draft.description.trim()
  if (description.length > BONUS_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Opis może mieć najwyżej ${BONUS_DESCRIPTION_MAX_LENGTH} znaków.`
  }

  const price =
    draft.price.trim() === ''
      ? 'Podaj cenę bonusu (0 = za darmo).'
      : parseWhole(draft.price, BONUS_PRICE_MAX, PRICE)
  if (typeof price === 'string') errors.price = price

  // An empty limit means the student may buy the bonus any number of times.
  const limit = draft.limit.trim() === '' ? null : parseWhole(draft.limit, BONUS_LIMIT_MAX, LIMIT)
  if (typeof limit === 'string') errors.limit = limit

  if (Object.keys(errors).length > 0) return { valid: false, errors }
  return {
    valid: true,
    request: { name, description, price: price as number, limit: limit as number | null },
  }
}
