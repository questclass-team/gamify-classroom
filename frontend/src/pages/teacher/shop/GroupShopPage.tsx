import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { apiErrorMessage } from '../../../api/errorMessage'
import { fetchGameConfig } from '../../../api/gameConfig'
import {
  archiveBonus,
  createBonus,
  fetchBonuses,
  fetchGroupPurchases,
  redeemPurchase,
  updateBonus,
} from '../../../api/shop'
import {
  BONUS_DESCRIPTION_MAX_LENGTH,
  BONUS_LIMIT_MAX,
  BONUS_NAME_MAX_LENGTH,
  BONUS_PRICE_MAX,
  type Bonus,
  type GroupPurchase,
} from '../../../api/types'
import { useApiData } from '../../../api/useApiData'
import { BlaskConfirmDialog } from '../../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { Amount, type Currency } from '../../../components/blask/CurrencyMark'
import { Dialog } from '../../../components/blask/Dialog'
import { TextArea, TextField } from '../../../components/blask/Field'
import { PlusIcon } from '../../../components/blask/icons'
import { Panel } from '../../../components/blask/Panel'
import { EmptyState, LoadingState, Skeleton } from '../../../components/blask/States'
import { Table } from '../../../components/blask/Table'
import { dateTimeFormat, plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { useGroup } from '../groupContext'
import {
  EMPTY_BONUS_DRAFT,
  bonusToDraft,
  validateBonus,
  type BonusDraft,
  type BonusErrors,
} from './bonusForm'
import { limitLabel, splitPurchases } from './purchases'

interface ShopData {
  bonuses: Bonus[]
  purchases: GroupPurchase[]
  currency: Currency
}

const LAYOUT = 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]'

const SAVE_ERRORS = {
  400: 'Serwer odrzucił bonus. Sprawdź nazwę, cenę i limit.',
  404: 'Tego bonusu nie ma już w ofercie. Odśwież stronę.',
}

/** `/teacher/groups/:groupId/sklep`: the offer of bonuses (FR-24) and purchases to redeem (FR-26). */
export function GroupShopPage() {
  const { group } = useGroup()
  const load = useCallback(
    async (signal: AbortSignal): Promise<ShopData> => {
      const [bonuses, purchases, config] = await Promise.all([
        fetchBonuses(group.id, signal),
        fetchGroupPurchases(group.id, signal),
        fetchGameConfig(group.id, signal),
      ])
      return {
        bonuses,
        purchases,
        currency: { name: config.currencyName, iconUrl: config.currencyIconUrl },
      }
    },
    [group.id],
  )
  const { state, reload, update } = useApiData(load)

  if (state.status === 'loading') {
    return (
      <LoadingState label="Ładowanie sklepu…" className={LAYOUT}>
        <div className="blask-panel flex flex-col gap-3 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
        <div className="blask-panel h-72" />
      </LoadingState>
    )
  }
  if (state.status === 'error') {
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać sklepu tej grupy.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  }
  return <Shop groupId={group.id} data={state.data} update={update} />
}

type DialogState = { kind: 'closed' } | { kind: 'new' } | { kind: 'edit'; bonus: Bonus }

function Shop({
  groupId,
  data,
  update,
}: {
  groupId: string
  data: ShopData
  update: (change: (data: ShopData) => ShopData) => void
}) {
  const { notify } = useShell()
  const { group } = useGroup()
  const [dialog, setDialog] = useState<DialogState>({ kind: 'closed' })
  const [pendingArchive, setPendingArchive] = useState<Bonus | null>(null)
  const [archiving, setArchiving] = useState(false)
  const [archiveError, setArchiveError] = useState<string | null>(null)
  const [redeemingId, setRedeemingId] = useState<number | null>(null)
  const [redeemError, setRedeemError] = useState<string | null>(null)

  const { bonuses, purchases, currency } = data
  // Game still accepts shop changes for an archived group, so the page itself keeps it read-only.
  const archived = group.archivedAt !== null
  const studentName = useMemo(() => {
    const names = new Map(group.students.map((student) => [student.id, student.displayName]))
    return (studentId: string) => names.get(studentId) ?? 'Osoba spoza grupy'
  }, [group.students])
  const { waiting, redeemed } = splitPurchases(purchases)

  function saved(bonus: Bonus, created: boolean) {
    update((current) => ({
      ...current,
      // The offer is oldest first, like GET /bonuses: a new bonus goes to the end.
      bonuses: created
        ? [...current.bonuses, bonus]
        : current.bonuses.map((item) => (item.id === bonus.id ? bonus : item)),
    }))
    setDialog({ kind: 'closed' })
    notify(created ? `Dodano bonus „${bonus.name}”.` : `Zapisano bonus „${bonus.name}”.`)
  }

  async function confirmArchive() {
    if (pendingArchive === null || archiving) return
    setArchiving(true)
    setArchiveError(null)
    try {
      await archiveBonus(groupId, pendingArchive.id)
      const archived = pendingArchive
      update((current) => ({
        ...current,
        bonuses: current.bonuses.filter((item) => item.id !== archived.id),
      }))
      setPendingArchive(null)
      notify(`Wycofano bonus „${archived.name}” z oferty.`)
    } catch (caught) {
      setArchiveError(apiErrorMessage(caught, SAVE_ERRORS))
    } finally {
      setArchiving(false)
    }
  }

  async function redeem(purchase: GroupPurchase) {
    if (redeemingId !== null) return
    setRedeemingId(purchase.id)
    setRedeemError(null)
    try {
      const done = await redeemPurchase(groupId, purchase.id)
      update((current) => ({
        ...current,
        purchases: current.purchases.map((item) => (item.id === done.id ? done : item)),
      }))
      notify(`Zrealizowano: ${done.bonusName} (${studentName(done.studentId)}).`)
    } catch (caught) {
      setRedeemError(apiErrorMessage(caught))
    } finally {
      setRedeemingId(null)
    }
  }

  return (
    <div className={LAYOUT}>
      <Panel
        title="Oferta bonusów"
        aside={
          bonuses.length > 0 &&
          !archived && (
            <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'new' })}>
              <PlusIcon className="size-4" />
              Dodaj bonus
            </Button>
          )
        }
        padded={false}
        className="min-w-0"
      >
        {bonuses.length === 0 ? (
          <EmptyState
            title="Sklep tej grupy jest pusty"
            headingLevel={3}
            bare
            action={
              archived ? undefined : (
                <Button variant="primary" onClick={() => setDialog({ kind: 'new' })}>
                  <PlusIcon className="size-4" />
                  Dodaj pierwszy bonus
                </Button>
              )
            }
          >
            <p>
              Bonus to korzyść na zajęciach, którą studenci kupują za zdobytą walutę, np. dodatkowa
              próba na kolokwium albo późniejszy termin oddania zadania.
            </p>
          </EmptyState>
        ) : (
          <Table caption={`Oferta bonusów grupy ${group.name}`}>
            <thead>
              <tr>
                <th scope="col">Bonus</th>
                <th scope="col">Cena</th>
                <th scope="col">Limit na osobę</th>
                {!archived && (
                  <th scope="col">
                    <span className="sr-only">Akcje</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {bonuses.map((bonus) => (
                <tr key={bonus.id}>
                  <td>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium text-blask-ink">{bonus.name}</span>
                      {bonus.description !== '' && (
                        <span className="max-w-[48ch] text-sm text-blask-graphite">
                          {bonus.description}
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Cena" data-numeric className="whitespace-nowrap">
                    <Price value={bonus.price} currency={currency} />
                  </td>
                  <td data-label="Limit na osobę" className="whitespace-nowrap">
                    <span
                      className={
                        bonus.limit === null || bonus.limit === 0
                          ? 'text-blask-graphite'
                          : 'blask-num'
                      }
                    >
                      {limitLabel(bonus.limit)}
                    </span>
                  </td>
                  {!archived && (
                    <td data-actions>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="quiet"
                          size="sm"
                          aria-label={`Edytuj bonus „${bonus.name}”`}
                          onClick={() => setDialog({ kind: 'edit', bonus })}
                        >
                          Edytuj
                        </Button>
                        <Button
                          variant="quiet"
                          size="sm"
                          aria-label={`Wycofaj bonus „${bonus.name}” z oferty`}
                          onClick={() => {
                            setArchiveError(null)
                            setPendingArchive(bonus)
                          }}
                        >
                          Wycofaj
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <Panel
        title="Zakupy do realizacji"
        aside={<span className="blask-num">{waiting.length}</span>}
        padded={false}
        className="lg:sticky lg:top-[calc(var(--blask-head-h)+1.5rem)]"
      >
        {redeemError !== null && (
          <div className="px-5 pt-4">
            <BlaskNotice tone="error">{redeemError}</BlaskNotice>
          </div>
        )}
        {waiting.length === 0 ? (
          <p className="px-5 py-5 text-sm text-blask-graphite">
            {purchases.length === 0
              ? 'Nikt jeszcze nic nie kupił. Zakupy studentów pojawią się tutaj.'
              : 'Wszystkie zakupy są zrealizowane.'}
          </p>
        ) : (
          <ul aria-label="Zakupy czekające na realizację">
            {waiting.map((purchase) => (
              <li key={purchase.id} className="blask-row flex flex-col gap-3 px-5 py-4">
                <PurchaseLine
                  purchase={purchase}
                  student={studentName(purchase.studentId)}
                  currency={currency}
                />
                {!archived && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-start"
                    busy={redeemingId === purchase.id}
                    busyLabel="Zapisywanie…"
                    aria-label={`Oznacz jako zrealizowany: ${purchase.bonusName}, ${studentName(purchase.studentId)}`}
                    onClick={() => void redeem(purchase)}
                  >
                    Oznacz jako zrealizowany
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {redeemed.length > 0 && (
          <details className="border-t border-[var(--blask-divider)]">
            <summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-blask-ink">
              Zrealizowane ({redeemed.length})
            </summary>
            <ul aria-label="Zrealizowane zakupy">
              {redeemed.map((purchase) => (
                <li key={purchase.id} className="blask-row px-5 py-3">
                  <PurchaseLine
                    purchase={purchase}
                    student={studentName(purchase.studentId)}
                    currency={currency}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}
      </Panel>

      <BonusDialog
        key={dialog.kind === 'edit' ? `edit-${dialog.bonus.id}` : dialog.kind}
        state={dialog}
        groupId={groupId}
        currency={currency}
        onSaved={saved}
        onClose={() => setDialog({ kind: 'closed' })}
      />

      <BlaskConfirmDialog
        open={pendingArchive !== null}
        title="Wycofać bonus z oferty?"
        confirmLabel="Wycofaj bonus"
        busyLabel="Wycofywanie…"
        busy={archiving}
        error={archiveError}
        onConfirm={() => void confirmArchive()}
        onClose={() => setPendingArchive(null)}
      >
        {pendingArchive !== null && (
          <p>
            Bonus „{pendingArchive.name}” zniknie ze sklepu i nie będzie można go kupić ani
            edytować. Dotychczasowe zakupy zostaną w historii i nadal możesz je zrealizować. Jeśli
            chcesz tylko na chwilę wstrzymać sprzedaż, ustaw limit 0.
          </p>
        )}
      </BlaskConfirmDialog>
    </div>
  )
}

/** A price with the currency mark, or "za darmo" for a free bonus. */
function Price({
  value,
  currency,
  className = '',
}: {
  value: number
  currency: Currency
  className?: string
}) {
  if (value === 0) return <span className={`text-blask-graphite ${className}`}>za darmo</span>
  return <Amount value={value} currency={currency} className={className} />
}

/** Who bought what, when and for how much; redeemed ones say when they were done. */
function PurchaseLine({
  purchase,
  student,
  currency,
}: {
  purchase: GroupPurchase
  student: string
  currency: Currency
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start justify-between gap-3">
        <span className="font-medium text-blask-ink">{purchase.bonusName}</span>
        <Price value={purchase.price} currency={currency} className="shrink-0 text-sm" />
      </div>
      <p className="text-sm text-blask-graphite">
        {student} · kupiono {dateTimeFormat.format(new Date(purchase.purchasedAt))}
      </p>
      {purchase.redeemedAt !== null && (
        <span className="blask-chip blask-chip-done self-start text-xs">
          Zrealizowano {dateTimeFormat.format(new Date(purchase.redeemedAt))}
        </span>
      )}
    </div>
  )
}

/** Adding a bonus or editing one: a small form in a dialog (FR-24). */
function BonusDialog({
  state,
  groupId,
  currency,
  onSaved,
  onClose,
}: {
  state: DialogState
  groupId: string
  currency: Currency
  onSaved: (bonus: Bonus, created: boolean) => void
  onClose: () => void
}) {
  const editing = state.kind === 'edit' ? state.bonus : null
  const [draft, setDraft] = useState<BonusDraft>(() =>
    editing === null ? EMPTY_BONUS_DRAFT : bonusToDraft(editing),
  )
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const validation = validateBonus(draft)
  const errors: BonusErrors = submitted && !validation.valid ? validation.errors : {}
  const count = Object.keys(errors).length

  function change(patch: Partial<BonusDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSubmitted(true)
    if (!validation.valid) {
      const form = event.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setSaving(true)
    setError(null)
    try {
      const bonus =
        editing === null
          ? await createBonus(groupId, validation.request)
          : await updateBonus(groupId, editing.id, validation.request)
      onSaved(bonus, editing === null)
    } catch (caught) {
      setError(apiErrorMessage(caught, SAVE_ERRORS))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={state.kind !== 'closed'}
      onClose={onClose}
      title={editing === null ? 'Nowy bonus' : 'Edytuj bonus'}
      description="Studenci zobaczą bonus w sklepie grupy i kupią go za walutę."
      busy={saving}
      onSubmit={(event) => void handleSubmit(event)}
      footer={
        <>
          <Button variant="quiet" disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button variant="primary" type="submit" busy={saving} busyLabel="Zapisywanie…">
            {editing === null ? 'Dodaj bonus' : 'Zapisz zmiany'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Nazwa"
          placeholder="np. Dodatkowa próba na kolokwium"
          maxLength={BONUS_NAME_MAX_LENGTH}
          counter={{ length: draft.name.length, max: BONUS_NAME_MAX_LENGTH }}
          value={draft.name}
          error={errors.name}
          data-autofocus
          autoComplete="off"
          onChange={(event) => change({ name: event.target.value })}
        />
        <TextArea
          label={
            <>
              Co student dostaje{' '}
              <span className="font-normal text-blask-graphite">(opcjonalnie)</span>
            </>
          }
          placeholder="np. Jedna dodatkowa próba zaliczenia kolokwium"
          rows={2}
          maxLength={BONUS_DESCRIPTION_MAX_LENGTH}
          counter={{ length: draft.description.length, max: BONUS_DESCRIPTION_MAX_LENGTH }}
          value={draft.description}
          error={errors.description}
          onChange={(event) => change({ description: event.target.value })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label={`Cena (${currency.name})`}
            hint="0: bonus za darmo."
            type="number"
            inputMode="numeric"
            min={0}
            max={BONUS_PRICE_MAX}
            step={1}
            value={draft.price}
            error={errors.price}
            onChange={(event) => change({ price: event.target.value })}
          />
          <TextField
            label="Limit na osobę"
            hint="Puste: bez limitu. 0: widoczny, ale nie na sprzedaż."
            type="number"
            inputMode="numeric"
            min={0}
            max={BONUS_LIMIT_MAX}
            step={1}
            placeholder="bez limitu"
            value={draft.limit}
            error={errors.limit}
            onChange={(event) => change({ limit: event.target.value })}
          />
        </div>
        {count > 0 && (
          <p aria-live="polite" className="text-sm text-blask-graphite">
            {count} {plural(count, 'pole wymaga', 'pola wymagają', 'pól wymaga')} poprawy.
          </p>
        )}
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>
    </Dialog>
  )
}
