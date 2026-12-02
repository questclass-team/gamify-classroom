import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { GROUP_ARCHIVED_CODE } from '../../api/groups'
import { GROUP_NAME_MAX_LENGTH } from '../../api/types'

/** The name rules in one sentence, for the server's 400. */
export const GROUP_NAME_RULES = `Nazwa grupy jest wymagana i może mieć najwyżej ${GROUP_NAME_MAX_LENGTH} znaków.`

/**
 * Core's group name rules (1–100 characters after trimming), checked before sending, for both
 * creating and renaming; null when the name is valid.
 */
export function groupNameError(raw: string): string | null {
  const name = raw.trim()
  if (name === '') return 'Podaj nazwę grupy.'
  if (name.length > GROUP_NAME_MAX_LENGTH) {
    return `Nazwa grupy może mieć najwyżej ${GROUP_NAME_MAX_LENGTH} znaków.`
  }
  return null
}

/** True for Core's 409 `Groups.Archived`: the group became read-only. */
export function isGroupArchivedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.problem?.title === GROUP_ARCHIVED_CODE
  )
}

/** Polish message for a failed POST /groups or PATCH /groups/{groupId}. */
export function groupSaveError(error: unknown): string {
  if (isGroupArchivedError(error)) {
    return 'Ta grupa jest zarchiwizowana: jej nazwy nie można już zmienić.'
  }
  return apiErrorMessage(error, {
    400: GROUP_NAME_RULES,
    404: 'Nie znaleziono tej grupy: mogła zostać usunięta albo prowadzi ją inna osoba.',
  })
}
