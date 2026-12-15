import { useCallback, useState, type FormEvent } from 'react'
import {
  createActivity,
  deleteActivity,
  fetchActivities,
  updateActivity,
} from '../../api/activities'
import { apiErrorMessage } from '../../api/errorMessage'
import { ACTIVITY_NAME_MAX_LENGTH, MAX_ACTIVITIES, type GroupActivity } from '../../api/types'
import { useApiData } from '../../api/useApiData'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Amount, type Currency } from '../../components/blask/CurrencyMark'
import { TextField } from '../../components/blask/Field'
import { PenIcon, PlusIcon } from '../../components/blask/icons'
import { Panel } from '../../components/blask/Panel'
import { Skeleton } from '../../components/blask/States'
import {
  EMPTY_ACTIVITY,
  toActivityDraft,
  validateActivity,
  type ActivityDraft,
  type ActivityErrors,
} from './activityForm'

const SAVE_ERRORS = {
  400: 'Serwer odrzucił aktywność. Sprawdź, czy nazwa się nie powtarza.',
  404: 'Tej aktywności już nie ma. Odśwież stronę.',
}

/**
 * "Typowe aktywności" (FR-13): the group's activities with a default reward, saved one by one.
 * They show up as one-click awards on the "Nagrody" tab.
 */
export function ActivitiesPanel({
  groupId,
  currency,
  readOnly,
}: {
  groupId: string
  currency: Currency
  readOnly: boolean
}) {
  const load = useCallback((signal: AbortSignal) => fetchActivities(groupId, signal), [groupId])
  const { state, reload, update } = useApiData(load)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<GroupActivity | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const activities = state.status === 'ready' ? state.data : []

  async function confirmDelete() {
    if (pendingDelete === null) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteActivity(groupId, pendingDelete.id)
      update((current) => current.filter((item) => item.id !== pendingDelete.id))
      setPendingDelete(null)
    } catch (error) {
      setDeleteError(apiErrorMessage(error, SAVE_ERRORS))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Panel
      title="Typowe aktywności"
      aside={
        state.status === 'ready' ? (
          <span className="blask-num">
            {activities.length} z {MAX_ACTIVITIES}
          </span>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        <p className="blask-copy max-w-[62ch] text-blask-graphite">
          Powtarzające się aktywności z domyślną nagrodą, np. „Zadanie przy tablicy” za 10. W
          zakładce „Nagrody” przyznasz je zaznaczonym osobom jednym kliknięciem, a nazwa trafi do
          historii jako uzasadnienie.
        </p>

        {state.status === 'loading' && (
          <div className="flex flex-col gap-2.5" aria-busy="true">
            <span className="sr-only">Ładowanie aktywności…</span>
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        )}
        {state.status === 'error' && (
          <BlaskNotice tone="error" title="Nie udało się wczytać aktywności.">
            <p className="text-sm">{apiErrorMessage(state.error)}</p>
            <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
              Spróbuj ponownie
            </Button>
          </BlaskNotice>
        )}
        {state.status === 'ready' && activities.length === 0 && (
          <BlaskNotice tone="info" announce={false}>
            {readOnly
              ? 'Ta grupa nie miała typowych aktywności.'
              : 'Nie ma jeszcze aktywności. Dodaj pierwszą, np. „Aktywność na zajęciach” za 5.'}
          </BlaskNotice>
        )}
        {activities.length > 0 && (
          <ul className="flex flex-col divide-y divide-[var(--blask-divider)] rounded-xl ring-1 ring-[var(--blask-divider)]">
            {activities.map((activity) =>
              editingId === activity.id ? (
                <li key={activity.id} className="px-4 py-3">
                  <ActivityForm
                    initial={toActivityDraft(activity)}
                    others={activities.filter((item) => item.id !== activity.id)}
                    currency={currency}
                    submitLabel="Zapisz"
                    onCancel={() => setEditingId(null)}
                    onSave={async (request) => {
                      const saved = await updateActivity(groupId, activity.id, request)
                      update((current) =>
                        current
                          .map((item) => (item.id === saved.id ? saved : item))
                          .toSorted((a, b) => a.name.localeCompare(b.name, 'pl')),
                      )
                      setEditingId(null)
                    }}
                  />
                </li>
              ) : (
                <li key={activity.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1 font-medium break-words">{activity.name}</span>
                  <Amount
                    value={activity.points}
                    currency={currency}
                    signed
                    className="font-semibold"
                  />
                  {!readOnly && (
                    <span className="flex gap-1">
                      <Button
                        variant="quiet"
                        size="sm"
                        aria-label={`Edytuj aktywność „${activity.name}”`}
                        onClick={() => setEditingId(activity.id)}
                      >
                        <PenIcon className="size-3.5" />
                        Edytuj
                      </Button>
                      <Button
                        variant="quiet"
                        size="sm"
                        aria-label={`Usuń aktywność „${activity.name}”`}
                        onClick={() => {
                          setDeleteError(null)
                          setPendingDelete(activity)
                        }}
                      >
                        Usuń
                      </Button>
                    </span>
                  )}
                </li>
              ),
            )}
          </ul>
        )}

        {!readOnly && state.status === 'ready' && activities.length < MAX_ACTIVITIES && (
          <ActivityForm
            key={activities.length}
            initial={EMPTY_ACTIVITY}
            others={activities}
            currency={currency}
            submitLabel="Dodaj aktywność"
            onSave={async (request) => {
              const created = await createActivity(groupId, request)
              update((current) =>
                [...current, created].toSorted((a, b) => a.name.localeCompare(b.name, 'pl')),
              )
            }}
          />
        )}
      </div>

      <BlaskConfirmDialog
        open={pendingDelete !== null}
        title="Usunąć aktywność?"
        confirmLabel="Usuń aktywność"
        busyLabel="Usuwanie…"
        busy={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      >
        {pendingDelete !== null && (
          <p>
            Aktywność „{pendingDelete.name}” zniknie z szybkich nagród. Punkty, które już za nią
            przyznano, zostaną w historii i w saldach.
          </p>
        )}
      </BlaskConfirmDialog>
    </Panel>
  )
}

function ActivityForm({
  initial,
  others,
  currency,
  submitLabel,
  onSave,
  onCancel,
}: {
  initial: ActivityDraft
  others: readonly GroupActivity[]
  currency: Currency
  submitLabel: string
  onSave: (request: { name: string; points: number }) => Promise<void>
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const validation = validateActivity(draft, others)
  const errors: ActivityErrors = submitted && !validation.valid ? validation.errors : {}

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSubmitted(true)
    if (!validation.valid) return
    setSaving(true)
    setError(null)
    try {
      await onSave(validation.request)
    } catch (caught) {
      setError(apiErrorMessage(caught, SAVE_ERRORS))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <TextField
          label="Nazwa aktywności"
          placeholder="np. Zadanie przy tablicy"
          maxLength={ACTIVITY_NAME_MAX_LENGTH}
          value={draft.name}
          error={errors.name}
          className="min-w-[14rem] flex-1"
          onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
        />
        <TextField
          label={`Nagroda (${currency.name})`}
          placeholder="np. 10"
          inputMode="numeric"
          autoComplete="off"
          value={draft.points}
          error={errors.points}
          className="w-40"
          onChange={(event) => setDraft((current) => ({ ...current, points: event.target.value }))}
        />
      </div>
      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" type="submit" busy={saving} busyLabel="Zapisywanie…">
          {onCancel === undefined && <PlusIcon className="size-4" />}
          {submitLabel}
        </Button>
        {onCancel !== undefined && (
          <Button variant="quiet" size="sm" disabled={saving} onClick={onCancel}>
            Anuluj
          </Button>
        )}
      </div>
    </form>
  )
}
