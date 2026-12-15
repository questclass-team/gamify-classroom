import { ApiError } from '../../api/client'
import {
  ACTIVITY_NAME_MAX_LENGTH,
  POINTS_MAX,
  REVOKE_REASON_MAX_LENGTH,
  type ActivityRequest,
  type GroupActivity,
  type RewardHistoryItem,
} from '../../api/types'

export interface ActivityDraft {
  name: string
  /** Raw input text. */
  points: string
}

export type ActivityErrors = { name?: string; points?: string }

export type ActivityValidation =
  { valid: true; request: ActivityRequest } | { valid: false; errors: ActivityErrors }

export const EMPTY_ACTIVITY: ActivityDraft = { name: '', points: '' }

export function toActivityDraft(activity: GroupActivity): ActivityDraft {
  return { name: activity.name, points: String(activity.points) }
}

/**
 * A typical activity (FR-13): a name unique in the group (case-insensitive, it becomes the reason
 * of every reward) and a default reward of 1..POINTS_MAX. `others` are the group's other
 * activities, to catch a repeated name before the server does.
 */
export function validateActivity(
  draft: ActivityDraft,
  others: readonly GroupActivity[],
): ActivityValidation {
  const errors: ActivityErrors = {}
  const name = draft.name.trim()
  if (name === '') errors.name = 'Podaj nazwę aktywności.'
  else if (name.length > ACTIVITY_NAME_MAX_LENGTH) {
    errors.name = `Nazwa może mieć najwyżej ${ACTIVITY_NAME_MAX_LENGTH} znaków.`
  } else if (
    others.some((other) => other.name.toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))
  ) {
    errors.name = 'Taka aktywność już jest.'
  }

  const text = draft.points.trim()
  const points = Number(text)
  if (text === '') errors.points = 'Podaj nagrodę.'
  else if (!/^\d+$/.test(text) || !Number.isSafeInteger(points)) {
    errors.points = 'Nagroda musi być dodatnią liczbą całkowitą.'
  } else if (points < 1) errors.points = 'Nagroda musi być większa od zera.'
  else if (points > POINTS_MAX) errors.points = `Nagroda może wynosić najwyżej ${POINTS_MAX}.`

  if (Object.keys(errors).length > 0) return { valid: false, errors }
  return { valid: true, request: { name, points } }
}

/** Error for the reason of taking a reward back (FR-16), or null when it can be sent. */
export function revokeReasonError(reason: string): string | null {
  const text = reason.trim()
  if (text === '') return 'Napisz, dlaczego cofasz nagrodę – student zobaczy to w Kronice.'
  if (text.length > REVOKE_REASON_MAX_LENGTH) {
    return `Powód może mieć najwyżej ${REVOKE_REASON_MAX_LENGTH} znaków.`
  }
  return null
}

/**
 * Whether the teacher can take this reward back: a standing award of points. A purchase (written
 * by the student, with negative points) and a reward already taken back cannot.
 */
export function canRevoke(reward: RewardHistoryItem): boolean {
  return reward.revokedAt === null && reward.points > 0 && reward.awardedBy !== reward.studentId
}

const REVOKE_CONFLICTS: Record<string, string> = {
  insufficient_balance:
    'Nie można cofnąć: student wydał już te punkty, a saldo nie może spaść poniżej zera.',
  already_revoked: 'Ta nagroda została już cofnięta.',
  purchase: 'Zakupu nie da się cofnąć jak nagrody.',
}

/** The message for a 409 of …/revoke by its `code`, or null for any other error. */
export function revokeConflictText(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const code = (error.problem as Record<string, unknown> | null)?.code
  return typeof code === 'string' ? (REVOKE_CONFLICTS[code] ?? null) : null
}
