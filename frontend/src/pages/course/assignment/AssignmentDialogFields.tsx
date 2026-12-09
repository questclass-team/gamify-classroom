import { ASSIGNMENT_MAX_POINTS } from '../../../api/assignments'
import { PAGE_BODY_MAX_LENGTH } from '../../../api/course'
import { Checkbox, TextArea, TextField } from '../../../components/blask/Field'
import type { ActivityDraft, ActivityField, Errors } from '../courseForm'

/** The assignment's own fields in the activity dialog: instructions, deadline, points, late work. */
export function AssignmentDialogFields({
  draft,
  errors,
  set,
}: {
  draft: ActivityDraft
  errors: Errors<ActivityField>
  set: (change: Partial<ActivityDraft>) => void
}) {
  return (
    <>
      <TextArea
        label="Polecenie"
        hint="Co student ma zrobić i oddać. Zwykły tekst; pusta linia zaczyna nowy akapit."
        rows={8}
        className="sm:col-span-2"
        value={draft.body}
        counter={{ length: draft.body.trim().length, max: PAGE_BODY_MAX_LENGTH }}
        error={errors.body ?? null}
        onChange={(event) => set({ body: event.target.value })}
      />
      <TextField
        label="Termin oddania"
        type="datetime-local"
        value={draft.dueAt}
        error={errors.dueAt ?? null}
        onChange={(event) => set({ dueAt: event.target.value })}
      />
      <TextField
        label="Punkty do zdobycia"
        inputMode="numeric"
        autoComplete="off"
        hint={`Liczba całkowita od 1 do ${ASSIGNMENT_MAX_POINTS}. Ocena trafia też do QuestClass.`}
        value={draft.maxPoints}
        error={errors.maxPoints ?? null}
        onChange={(event) => set({ maxPoints: event.target.value })}
      />
      <Checkbox
        className="sm:col-span-2"
        label="Przyjmuj prace po terminie"
        description="Student może oddać albo poprawić pracę po terminie; będzie oznaczona jako spóźniona."
        checked={draft.lateAllowed}
        onChange={(event) => set({ lateAllowed: event.target.checked })}
      />
    </>
  )
}
