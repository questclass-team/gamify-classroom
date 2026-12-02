import { ApiError } from './client'

/** Polish, user-facing message for a failed request; `byStatus` overrides per HTTP status. */
export function apiErrorMessage(error: unknown, byStatus: Record<number, string> = {}): string {
  if (error instanceof ApiError) {
    const specific = byStatus[error.status]
    if (specific !== undefined) return specific
    if (error.status === 0) return 'Brak połączenia z serwerem. Spróbuj ponownie później.'
    if (error.status === 403) return 'Brak uprawnień do wykonania tej operacji.'
  }
  return 'Wystąpił błąd serwera. Spróbuj ponownie później.'
}

/**
 * The field messages of a 400 validation problem, keyed like the forms' fields: Core's PascalCase
 * keys (`MaxPoints`) become camelCase (`maxPoints`), the first message of each is kept.
 */
export function problemFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 400) return {}
  const fields: Record<string, string> = {}
  for (const [key, messages] of Object.entries(error.problem?.errors ?? {})) {
    const message = messages[0]
    if (message !== undefined) fields[key.charAt(0).toLowerCase() + key.slice(1)] = message
  }
  return fields
}
