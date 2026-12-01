import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../components/blask/Button'
import { CurrencyMark, type Currency } from '../../components/blask/CurrencyMark'
import { EmptyState } from '../../components/blask/States'
import { ShellAside } from '../../layout/ShellSlots'
import { balanceLabel } from './progress'

/**
 * The balance chip in the header (hidden on phones), showing `shown`, the counting figure of the
 * page's `useCountUp(balance)`; screen readers hear the final balance.
 */
export function HeaderBalance({
  balance,
  shown,
  currency,
}: {
  balance: number
  shown: number
  currency: Currency
}) {
  return (
    <ShellAside>
      <span className="blask-balance-chip blask-num max-sm:hidden">
        <span className="sr-only">{balanceLabel(balance, currency)}</span>
        <span aria-hidden="true" className="contents">
          <CurrencyMark iconUrl={currency.iconUrl} className="size-[1.375rem]" />
          <span className="leading-none">{shown.toLocaleString('pl-PL')}</span>
        </span>
      </span>
    </ShellAside>
  )
}

/** A group the student is not in (or that is gone): no details, a calm way back. */
export function GroupNotFound() {
  return (
    <EmptyState
      title="Nie znaleziono grupy"
      action={
        <LinkButton variant="primary" to="/student">
          Wróć do Moich grup
        </LinkButton>
      }
    >
      <p>
        Ta grupa nie istnieje albo nie należysz do niej. Jeśli prowadzący dopiero ma Cię dodać, po
        dodaniu zobaczysz ją w Moich grupach.
      </p>
    </EmptyState>
  )
}

/** A failed load with the Polish reason and one way to try again. */
export function LoadError({
  title,
  error,
  onRetry,
}: {
  title: string
  error: unknown
  onRetry: () => void
}) {
  return (
    <BlaskNotice tone="error" title={title}>
      <p className="text-sm">{apiErrorMessage(error)}</p>
      <Button variant="outline" size="sm" className="mt-1 self-start" onClick={onRetry}>
        Spróbuj ponownie
      </Button>
    </BlaskNotice>
  )
}
