import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { buyBonus, fetchBonuses, fetchMyPurchases } from '../../api/shop'
import { fetchMyGroupState } from '../../api/student'
import type { Bonus, Purchase, StudentGroupState } from '../../api/types'
import { useApiData } from '../../api/useApiData'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Amount, CurrencyMark, type Currency } from '../../components/blask/CurrencyMark'
import { useCountUp } from '../../components/blask/countUp'
import { Dialog } from '../../components/blask/Dialog'
import { CoinsIcon } from '../../components/blask/icons'
import { Panel } from '../../components/blask/Panel'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import { dateTimeFormat, plural } from '../../format'
import { useShell } from '../../layout/shellContext'
import {
  balanceAfter,
  buyBlock,
  conflictText,
  limitText,
  missingText,
  purchaseStatusText,
  remainingPurchases,
} from './shop'
import { amountInWords, balanceLabel } from './progress'
import { useStudentGroup } from './studentGroupContext'
import { GroupNotFound, HeaderBalance, LoadError } from './StudentParts'

interface ShopData {
  state: StudentGroupState
  bonuses: Bonus[]
  purchases: Purchase[]
}

async function loadShop(groupId: string, signal?: AbortSignal): Promise<ShopData> {
  const [state, bonuses, purchases] = await Promise.all([
    fetchMyGroupState(groupId, signal),
    fetchBonuses(groupId, signal),
    fetchMyPurchases(groupId, signal),
  ])
  return { state, bonuses, purchases }
}

/**
 * `/student/groups/:groupId/sklep`: the student's balance, the group's bonus offer with what each
 * costs and how many times it can still be bought, a confirmed purchase, and the student's own
 * purchases with their status (waiting for the teacher or redeemed).
 */
export function ShopPage() {
  const { group } = useStudentGroup()
  const load = useCallback((signal: AbortSignal) => loadShop(group.id, signal), [group.id])
  const { state, reload, update } = useApiData(load)

  if (state.status === 'loading') {
    return (
      <LoadingState label="Ładowanie sklepu…" className="flex flex-col gap-5">
        <div className="blask-panel flex items-center gap-5 p-6">
          <Skeleton className="size-14 rounded-full" />
          <div className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="blask-panel h-48" />
          <div className="blask-panel h-48" />
          <div className="blask-panel h-48" />
        </div>
      </LoadingState>
    )
  }
  if (state.status === 'error') {
    if (state.error instanceof ApiError && state.error.status === 404) return <GroupNotFound />
    return <LoadError title="Nie udało się wczytać sklepu." error={state.error} onRetry={reload} />
  }
  return (
    <Shop
      groupId={group.id}
      archived={group.archivedAt !== null}
      data={state.data}
      onChange={update}
    />
  )
}

function Shop({
  groupId,
  archived,
  data,
  onChange,
}: {
  groupId: string
  /** An archived group: the offer is shown, but nothing can be bought (game would still sell). */
  archived: boolean
  data: ShopData
  onChange: (change: (data: ShopData) => ShopData) => void
}) {
  const { notify } = useShell()
  const { state, bonuses, purchases } = data
  const currency: Currency = { name: state.currencyName, iconUrl: state.currencyIconUrl }
  const shown = useCountUp(state.balance, 1200)

  const [selected, setSelected] = useState<Bonus | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The dialog returns focus to its Kup button; when a purchase (or a refresh after a conflict)
  // has disabled that button, the bonus card takes the focus instead.
  const focusAfterClose = useRef<number | null>(null)

  /** Reads the shop again in place (no loading state); a failure keeps what is shown. */
  const refresh = useCallback(() => {
    loadShop(groupId).then(
      (fresh) => onChange(() => fresh),
      () => {},
    )
  }, [groupId, onChange])

  useEffect(() => {
    if (open || focusAfterClose.current === null) return
    const card = document.getElementById(cardId(focusAfterClose.current))
    const button = card?.querySelector('button')
    if (button?.disabled === true || document.activeElement === document.body) card?.focus()
    focusAfterClose.current = null
  }, [open, data])

  function startPurchase(bonus: Bonus) {
    focusAfterClose.current = bonus.id
    setSelected(bonus)
    setError(null)
    setOpen(true)
  }

  async function confirmPurchase() {
    if (selected === null) return
    setBusy(true)
    setError(null)
    try {
      const result = await buyBonus(groupId, selected.id)
      if (!result.ok) {
        setError(conflictText(result.code, currency.name))
        refresh()
        return
      }
      const { purchase } = result
      onChange((current) => ({
        ...current,
        state: { ...current.state, balance: current.state.balance - purchase.price },
        purchases: [purchase, ...current.purchases],
      }))
      refresh()
      setOpen(false)
      notify(
        `Kupiono bonus „${purchase.bonusName}”. Zostało Ci ${amountInWords(state.balance - purchase.price, currency.name)}.`,
      )
    } catch (caught) {
      setError(
        apiErrorMessage(caught, {
          404: 'Tego bonusu nie ma już w ofercie.',
          409: 'Nie udało się kupić bonusu. Sprawdź saldo i limit, a potem spróbuj ponownie.',
        }),
      )
      refresh()
    } finally {
      setBusy(false)
    }
  }

  // The selected bonus as it is now (a refresh after a conflict may have changed or removed it).
  const current = selected === null ? null : (bonuses.find((b) => b.id === selected.id) ?? null)

  return (
    <div className="flex flex-col gap-5">
      <HeaderBalance balance={state.balance} shown={shown} currency={currency} />

      <section aria-labelledby="sklep-saldo-title" className="blask-panel">
        <h2 id="sklep-saldo-title" className="sr-only">
          Twoje saldo
        </h2>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <CurrencyMark iconUrl={currency.iconUrl} className="size-14 flex-none" />
            <p className="min-w-0">
              <span className="sr-only">{balanceLabel(state.balance, currency)}</span>
              <span aria-hidden="true" className="block">
                <span className="block text-sm font-medium text-blask-graphite">
                  Saldo, {currency.name}
                </span>
                <span className="blask-balance-figure mt-1 block">
                  {shown.toLocaleString('pl-PL')}
                </span>
              </span>
            </p>
          </div>
          <p className="max-w-[52ch] text-[0.9375rem] text-blask-graphite">
            {archived
              ? 'Grupa jest zarchiwizowana, więc sklep jest zamknięty. Poniżej zostają oferta i Twoje zakupy.'
              : `Za ${currency.name} kupujesz bonusy od prowadzącego. Kupiony bonus czeka na liście Moje zakupy, aż prowadzący zrealizuje go na zajęciach.`}
          </p>
        </div>
      </section>

      <Panel
        title="Oferta"
        aside={
          bonuses.length === 0
            ? undefined
            : `${bonuses.length} ${plural(bonuses.length, 'bonus', 'bonusy', 'bonusów')}`
        }
      >
        {bonuses.length === 0 ? (
          <EmptyState
            bare
            headingLevel={3}
            icon={<CoinsIcon className="size-6" />}
            title="Sklep jest jeszcze pusty"
          >
            <p>
              Prowadzący nie dodał jeszcze żadnych bonusów. Gdy to zrobi, zobaczysz je tutaj z ceną
              i limitem.
            </p>
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {bonuses.map((bonus) => (
              <BonusCard
                key={bonus.id}
                bonus={bonus}
                balance={state.balance}
                purchases={purchases}
                currency={currency}
                onBuy={archived ? undefined : () => startPurchase(bonus)}
              />
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Moje zakupy"
        padded={purchases.length === 0}
        aside={
          purchases.length === 0
            ? undefined
            : `${purchases.length} ${plural(purchases.length, 'zakup', 'zakupy', 'zakupów')}`
        }
      >
        {purchases.length === 0 ? (
          <EmptyState bare headingLevel={3} title="Nie masz jeszcze zakupów">
            <p>
              Kupione bonusy pojawią się tutaj z ceną, datą i informacją, czy już je zrealizowano.
            </p>
          </EmptyState>
        ) : (
          <ul>
            {purchases.map((purchase) => (
              <PurchaseRow key={purchase.id} purchase={purchase} currency={currency} />
            ))}
          </ul>
        )}
      </Panel>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Kupić bonus?"
        busy={busy}
        footer={
          <>
            <Button variant="quiet" disabled={busy} data-autofocus onClick={() => setOpen(false)}>
              Anuluj
            </Button>
            <Button
              variant="primary"
              busy={busy}
              busyLabel="Kupowanie…"
              disabled={current === null || buyBlock(current, state.balance, purchases) !== null}
              onClick={() => void confirmPurchase()}
            >
              {selected !== null && selected.price === 0 ? 'Odbierz za darmo' : 'Kup'}
            </Button>
          </>
        }
      >
        {selected !== null && (
          <PurchaseSummary
            bonus={current ?? selected}
            balance={state.balance}
            purchases={purchases}
            currency={currency}
            error={error}
          />
        )}
      </Dialog>
    </div>
  )
}

function cardId(bonusId: number): string {
  return `bonus-${bonusId}`
}

function Price({ price, currency }: { price: number; currency: Currency }) {
  return price === 0 ? (
    <span className="blask-chip blask-chip-cobalt">Za darmo</span>
  ) : (
    <Amount value={price} currency={currency} markClassName="size-[1.1em]" />
  )
}

function BonusCard({
  bonus,
  balance,
  purchases,
  currency,
  onBuy,
}: {
  bonus: Bonus
  balance: number
  purchases: readonly Purchase[]
  currency: Currency
  /** Without it the bonus cannot be bought (an archived group). */
  onBuy?: () => void
}) {
  const titleId = useId()
  const limitId = useId()
  const reasonId = useId()
  const remaining = remainingPurchases(bonus, purchases)
  const block = buyBlock(bonus, balance, purchases)
  const soldOut = block !== null && block.kind !== 'balance'

  return (
    <li className="flex">
      <article
        id={cardId(bonus.id)}
        tabIndex={-1}
        aria-labelledby={titleId}
        className="flex w-full flex-col gap-3 rounded-[16px] bg-[linear-gradient(160deg,var(--color-blask-white),var(--color-blask-mist))] p-4 shadow-[inset_0_0_0_1px_var(--color-blask-haze)] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blask-cobalt"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id={titleId} className="min-w-0 leading-snug font-semibold break-words">
            {bonus.name}
          </h3>
          <p className="flex-none text-lg leading-none font-semibold">
            <span className="sr-only">Cena: </span>
            <Price price={bonus.price} currency={currency} />
          </p>
        </div>
        {bonus.description !== '' && (
          <p className="text-[0.875rem] leading-snug break-words text-blask-graphite">
            {bonus.description}
          </p>
        )}
        <div className="mt-auto flex flex-col gap-1 pt-1">
          <p
            id={limitId}
            className={`text-sm ${soldOut ? 'font-semibold text-blask-ink' : 'text-blask-graphite'}`}
          >
            {limitText(bonus, remaining)}
          </p>
          {block?.kind === 'balance' && (
            <p id={reasonId} className="text-sm font-semibold text-blask-raspberry">
              {missingText(block.missing, currency.name)}
            </p>
          )}
        </div>
        {onBuy !== undefined && (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={block !== null}
            aria-describedby={block?.kind === 'balance' ? `${limitId} ${reasonId}` : limitId}
            onClick={onBuy}
          >
            {bonus.price === 0 ? 'Odbierz' : 'Kup'}
            <span className="sr-only"> {bonus.name}</span>
          </Button>
        )}
      </article>
    </li>
  )
}

function PurchaseSummary({
  bonus,
  balance,
  purchases,
  currency,
  error,
}: {
  bonus: Bonus
  balance: number
  purchases: readonly Purchase[]
  currency: Currency
  error: string | null
}) {
  const remaining = remainingPurchases(bonus, purchases)
  const block = buyBlock(bonus, balance, purchases)
  const rows: [string, ReactNode][] = [
    ['Cena', <Price key="price" price={bonus.price} currency={currency} />],
    ['Saldo teraz', <Amount key="now" value={balance} currency={currency} />],
  ]
  // Only a purchase that can go ahead has a balance after it.
  if (block === null) {
    rows.push([
      'Saldo po zakupie',
      <Amount
        key="after"
        value={balanceAfter(balance, bonus.price)}
        currency={currency}
        className="font-semibold"
      />,
    ])
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="leading-snug font-semibold break-words">{bonus.name}</p>
        {bonus.description !== '' && (
          <p className="mt-1 text-[0.9375rem] break-words text-blask-graphite">
            {bonus.description}
          </p>
        )}
      </div>
      <dl className="flex flex-col divide-y divide-(--blask-divider) rounded-[14px] shadow-[inset_0_0_0_1px_var(--color-blask-haze)]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <dt className="text-blask-graphite">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[0.9375rem] text-blask-graphite">
        {remaining !== null && remaining > 0 && remaining - 1 === 0
          ? 'To Twój ostatni zakup tego bonusu. '
          : remaining !== null && remaining > 1
            ? `Potem możesz go kupić jeszcze ${remaining - 1} ${plural(remaining - 1, 'raz', 'razy', 'razy')}. `
            : ''}
        Bonus zrealizuje prowadzący na zajęciach.
      </p>
      {block !== null && error === null && (
        <BlaskNotice tone="partial">
          {block.kind === 'balance'
            ? missingText(block.missing, currency.name)
            : limitText(bonus, remaining)}
        </BlaskNotice>
      )}
      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
    </div>
  )
}

function PurchaseRow({ purchase, currency }: { purchase: Purchase; currency: Currency }) {
  const redeemed = purchase.redeemedAt !== null
  return (
    <li className="blask-row flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6">
      <div className="min-w-0">
        <p className="leading-snug font-semibold break-words">{purchase.bonusName}</p>
        <p className="text-[0.8125rem] text-blask-graphite">
          Kupiony {dateTimeFormat.format(new Date(purchase.purchasedAt))}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">
          <span className="sr-only">Zapłacono: </span>
          {purchase.price === 0 ? (
            <span className="text-sm text-blask-graphite">za darmo</span>
          ) : (
            <Amount value={purchase.price} currency={currency} />
          )}
        </span>
        <span className={`blask-chip ${redeemed ? 'blask-chip-done' : 'blask-chip-todo'}`}>
          {purchaseStatusText(purchase)}
        </span>
      </div>
    </li>
  )
}
