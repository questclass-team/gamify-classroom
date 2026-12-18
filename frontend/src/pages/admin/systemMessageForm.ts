import {
  SYSTEM_MESSAGE_LEVELS,
  SYSTEM_MESSAGE_MAX_DAYS,
  SYSTEM_MESSAGE_TEXT_MAX_LENGTH,
  type SystemMessageLevel,
} from '../../api/systemMessage'
import { plural } from '../../format'

const DAY_MS = 24 * 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

export type MessageField = 'text' | 'level' | 'expiresAt'
export type MessageErrors = Partial<Record<MessageField, string>>

/**
 * The checks of PUT /admin/system-message (its 400 `errors.Text`, `errors.Level`,
 * `errors.ExpiresAt`) with Polish messages: the editor runs them before sending and the mock
 * answers 400 for the same fields. `now` in ms since the epoch.
 */
export function messageErrors(
  request: { text?: unknown; level?: unknown; expiresAt?: unknown },
  now: number,
): MessageErrors {
  const errors: MessageErrors = {}
  const text = typeof request.text === 'string' ? request.text.trim() : ''
  if (text === '') errors.text = 'Wpisz treść komunikatu.'
  else if (text.length > SYSTEM_MESSAGE_TEXT_MAX_LENGTH) {
    errors.text = `Komunikat może mieć najwyżej ${SYSTEM_MESSAGE_TEXT_MAX_LENGTH} znaków (teraz ma ${text.length}).`
  }
  if (!SYSTEM_MESSAGE_LEVELS.includes(request.level as SystemMessageLevel)) {
    errors.level = 'Wybierz rodzaj komunikatu: informacja lub ostrzeżenie.'
  }
  const expiresAt = typeof request.expiresAt === 'string' ? Date.parse(request.expiresAt) : NaN
  if (Number.isNaN(expiresAt)) errors.expiresAt = 'Podaj datę i godzinę wygaśnięcia.'
  else if (expiresAt <= now) errors.expiresAt = 'Termin wygaśnięcia musi być w przyszłości.'
  else if (expiresAt > now + SYSTEM_MESSAGE_MAX_DAYS * DAY_MS) {
    errors.expiresAt = `Komunikat może być widoczny najwyżej ${SYSTEM_MESSAGE_MAX_DAYS} ${plural(SYSTEM_MESSAGE_MAX_DAYS, 'dzień', 'dni', 'dni')} od teraz.`
  }
  return errors
}

/**
 * What the editor says when the server rejects a field its own checks let through (the clock of
 * the browser differs, or the rules changed): the rule, in Polish, for each field in the 400.
 */
export const SERVER_FIELD_ERRORS: Record<MessageField, string> = {
  text: `Treść musi mieć od 1 do ${SYSTEM_MESSAGE_TEXT_MAX_LENGTH} znaków.`,
  level: 'Wybierz rodzaj komunikatu: informacja lub ostrzeżenie.',
  expiresAt: `Termin wygaśnięcia musi być w przyszłości, najwyżej ${SYSTEM_MESSAGE_MAX_DAYS} dni od teraz.`,
}

/** A local `datetime-local` value ('YYYY-MM-DDTHH:MM', the browser's time zone) of `ms`. */
export function toLocalInput(ms: number): string {
  const date = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The instant (ISO 8601 UTC) of a `datetime-local` value; null when it is empty or malformed. */
export function fromLocalInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null
  const ms = new Date(value).getTime()
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

/** The editor's default expiry: a day from now, to the minute. */
export function defaultExpiry(now: number): string {
  return toLocalInput(now + DAY_MS)
}

/** The bounds of the expiry input: from the next minute to SYSTEM_MESSAGE_MAX_DAYS ahead. */
export function expiryBounds(now: number): { min: string; max: string } {
  return {
    min: toLocalInput(now + MINUTE_MS),
    max: toLocalInput(now + SYSTEM_MESSAGE_MAX_DAYS * DAY_MS),
  }
}
