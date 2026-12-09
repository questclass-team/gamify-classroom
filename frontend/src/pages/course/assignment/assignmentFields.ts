import { ASSIGNMENT_MAX_POINTS } from '../../../api/assignments'
import { PAGE_BODY_MAX_LENGTH, type ActivityPatch } from '../../../api/course'

/**
 * The assignment's own fields of POST / PATCH …/activities (SCRUM-45): the instructions in
 * `body`, the deadline and the most points. courseForm's checkActivity runs this for the kind,
 * so the activity dialog and the MSW handlers check them the same way.
 */

export type AssignmentField = 'body' | 'dueAt' | 'maxPoints'

/** `partial` (PATCH) checks only what is sent. */
export function checkAssignmentFields(
  values: Pick<ActivityPatch, 'body' | 'dueAt' | 'maxPoints'>,
  partial: boolean,
): Partial<Record<AssignmentField, string>> {
  const errors: Partial<Record<AssignmentField, string>> = {}
  if (values.body !== undefined && values.body.length > PAGE_BODY_MAX_LENGTH)
    errors.body = `Polecenie może mieć najwyżej ${PAGE_BODY_MAX_LENGTH.toLocaleString('pl-PL')} znaków.`
  if (values.dueAt !== undefined || !partial) {
    const dueAt = values.dueAt ?? ''
    if (!/^\d{4}-\d{2}-\d{2}T/.test(dueAt) || Number.isNaN(Date.parse(dueAt)))
      errors.dueAt = 'Podaj termin oddania.'
  }
  if (values.maxPoints !== undefined || !partial)
    errors.maxPoints = maxPointsError(values.maxPoints)
  return errors
}

function maxPointsError(value: number | undefined): string | undefined {
  return value !== undefined &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= ASSIGNMENT_MAX_POINTS
    ? undefined
    : `Podaj liczbę całkowitą od 1 do ${ASSIGNMENT_MAX_POINTS}.`
}

/** The draft's "10" as a number; anything else becomes NaN, which the check above rejects. */
export function readMaxPoints(text: string): number {
  const clean = text.trim()
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN
}
