import { useCallback, useState, type ReactNode } from 'react'
import {
  STATS_PERIODS,
  fetchAdminGroups,
  fetchAdminStats,
  fetchGameAdminStats,
  fetchSystemStatus,
  type AdminGroup,
  type AdminStats,
  type GameAdminStats,
  type ServiceStatus,
  type StatsPeriod,
  type SystemStatus,
} from '../../api/adminStats'
import { isNotAvailable } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { useApiData, type LoadState } from '../../api/useApiData'
import { ArchivedChip } from '../../components/blask/ArchivedChip'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { AlertIcon, CheckCircleIcon } from '../../components/blask/icons'
import { PageHeader } from '../../components/blask/PageHeader'
import { Panel } from '../../components/blask/Panel'
import { LoadingState, Skeleton } from '../../components/blask/States'
import { Table } from '../../components/blask/Table'
import { dateFormat, dateTimeFormat, plural } from '../../format'
import { dayDate } from '../course/courseDates'
import { ActivityChart } from './ActivityChart'
import { SERVICE_LABEL, orderServices, topGroupRows } from './cockpit'
import { SystemMessagePanel } from './SystemMessagePanel'

const number = (value: number) => value.toLocaleString('pl-PL')

/**
 * `/admin`, the admin's home (SCRUM-91): counts of accounts and groups, the game's activity over
 * 7, 30 or 90 days with its most active groups, the state of the services and the system message
 * every signed-in user sees. Each section loads on its own, so one failing or not yet offered
 * endpoint never blanks the others.
 */
export function AdminCockpitPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Kokpit"
        description="Konta i grupy, aktywność w grze, stan usług i komunikat dla wszystkich użytkowników."
      />
      <CountsPanel />
      <ActivitySections />
      <StatusPanel />
      <SystemMessagePanel />
    </div>
  )
}

/**
 * A section's body by the state of its request: placeholders while loading, a calm line when the
 * server does not offer the endpoint yet, an error with a retry, else the content.
 */
function SectionBody<T>({
  state,
  what,
  unavailable,
  onRetry,
  skeleton,
  children,
}: {
  state: LoadState<T>
  /** Genitive, e.g. "statystyk kont" (Ładowanie …, Nie udało się wczytać …). */
  what: string
  unavailable: string
  onRetry: () => void
  skeleton: ReactNode
  children: (data: T) => ReactNode
}) {
  if (state.status === 'loading')
    return <LoadingState label={`Ładowanie ${what}…`}>{skeleton}</LoadingState>
  if (state.status === 'error' && isNotAvailable(state.error))
    return <p className="text-[0.9375rem] text-blask-graphite">{unavailable}</p>
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title={`Nie udało się wczytać ${what}.`}>
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return children(state.data)
}

// ---- Konta i grupy ----

function CountsPanel() {
  const { state, reload } = useApiData(fetchAdminStats)
  return (
    <Panel title="Konta i grupy">
      <SectionBody
        state={state}
        what="statystyk kont"
        unavailable="Statystyki kont i grup nie są jeszcze dostępne: pojawią się, gdy serwer zacznie je obsługiwać."
        onRetry={reload}
        skeleton={
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        }
      >
        {(stats) => <Counts stats={stats} />}
      </SectionBody>
    </Panel>
  )
}

function Counts({ stats }: { stats: AdminStats }) {
  const { accounts, groups, activeUsers } = stats
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label="Konta"
        value={accounts.total}
        lit
        details={[
          ['Prowadzący', accounts.teachers],
          ['Studenci', accounts.students],
          ['Administratorzy', accounts.admins],
        ]}
      />
      <StatTile
        label="Aktywni w ostatnich 7 dniach"
        value={activeUsers.last7Days}
        details={[['W ostatnich 30 dniach', activeUsers.last30Days]]}
      />
      <StatTile
        label="Aktywne grupy"
        value={groups.active}
        details={[['Zarchiwizowane', groups.archived]]}
      />
      <StatTile
        label="Nigdy niezalogowani"
        value={accounts.neverLoggedIn}
        details={[['Usunięte konta', accounts.deleted]]}
      />
    </ul>
  )
}

function StatTile({
  label,
  value,
  details,
  lit = false,
}: {
  label: string
  value: number
  details: readonly [string, number][]
  lit?: boolean
}) {
  return (
    <li className="rounded-xl border border-blask-line bg-blask-paper px-4 py-3">
      <dl className="flex flex-col gap-2">
        <div className="flex flex-col-reverse gap-0.5">
          <dt className="text-sm text-blask-graphite">{label}</dt>
          <dd
            className={`blask-num font-blask-display text-3xl font-semibold ${lit ? 'text-blask-cobalt' : 'text-blask-ink'}`}
          >
            {number(value)}
          </dd>
        </div>
        {details.map(([name, count]) => (
          <div key={name} className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="text-blask-graphite">{name}</dt>
            <dd className="blask-num font-semibold text-blask-ink">{number(count)}</dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

// ---- Aktywność w czasie, Najaktywniejsze grupy ----

const PERIOD_LABEL: Record<StatsPeriod, string> = { 7: '7 dni', 30: '30 dni', 90: '90 dni' }

/** The game's numbers for the chosen period feed both the charts and the most active groups. */
function ActivitySections() {
  const [period, setPeriod] = useState<StatsPeriod>(30)
  const load = useCallback((signal: AbortSignal) => fetchGameAdminStats(period, signal), [period])
  const { state, reload } = useApiData(load)
  // The previous period stays on screen until the new one arrives.
  const busy = state.status === 'ready' && state.data.days.length !== period

  const periodSwitch = (
    <div role="radiogroup" aria-label="Okres" className="blask-seg">
      {STATS_PERIODS.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={period === value}
          onClick={() => setPeriod(value)}
        >
          {PERIOD_LABEL[value]}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <Panel title="Aktywność w czasie" aside={periodSwitch} aria-busy={busy || undefined}>
        <SectionBody
          state={state}
          what="aktywności"
          unavailable="Statystyki aktywności nie są jeszcze dostępne: pojawią się, gdy serwis gry zacznie je obsługiwać."
          onRetry={reload}
          skeleton={
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-56 w-full rounded-xl" />
              <Skeleton className="h-56 w-full rounded-xl" />
            </div>
          }
        >
          {(stats) => <Activity stats={stats} busy={busy} />}
        </SectionBody>
      </Panel>
      <Panel
        title="Najaktywniejsze grupy"
        aside={`ostatnie ${PERIOD_LABEL[period]}`}
        padded={state.status !== 'ready' || state.data.topGroups.length === 0}
        aria-busy={busy || undefined}
      >
        <SectionBody
          state={state}
          what="najaktywniejszych grup"
          unavailable="Ranking grup nie jest jeszcze dostępny: pojawi się, gdy serwis gry zacznie go obsługiwać."
          onRetry={reload}
          skeleton={
            <div className="flex flex-col gap-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          }
        >
          {(stats) =>
            stats.topGroups.length === 0 ? (
              <p className="text-[0.9375rem] text-blask-graphite">
                W tym okresie żadna grupa nie miała aktywności.
              </p>
            ) : (
              <TopGroups stats={stats} />
            )
          }
        </SectionBody>
      </Panel>
    </>
  )
}

function Activity({ stats, busy }: { stats: GameAdminStats; busy: boolean }) {
  const { totals } = stats
  const range = `${dateFormat.format(dayDate(stats.from))} – ${dateFormat.format(dayDate(stats.to))}`
  return (
    <div className={`flex flex-col gap-6 transition-opacity ${busy ? 'opacity-60' : ''}`}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-blask-graphite">{range}</p>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Total label="Nagrody" value={totals.rewards} detail={`${number(totals.points)} pkt`} />
          <Total label="Cofnięte nagrody" value={totals.revoked} />
          <Total label="Zakupy bonusów" value={totals.purchases} />
          <Total label="Odznaki" value={totals.badges} />
        </dl>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="admin-points-title" className="flex min-w-0 flex-col gap-3">
          <h3 id="admin-points-title" className="font-semibold">
            Punkty z nagród dziennie
          </h3>
          <ActivityChart
            title="Punkty z nagród dziennie"
            days={stats.days}
            area={{ key: 'points', label: 'Punkty', color: 'var(--color-blask-cobalt)' }}
            marks={{
              key: 'revoked',
              label: 'Cofnięte nagrody',
              color: 'var(--color-blask-raspberry)',
            }}
            extra={[{ key: 'rewards', label: 'Nagrody' }]}
          />
        </section>
        <section aria-labelledby="admin-purchases-title" className="flex min-w-0 flex-col gap-3">
          <h3 id="admin-purchases-title" className="font-semibold">
            Zakupy i odznaki dziennie
          </h3>
          <ActivityChart
            title="Zakupy i odznaki dziennie"
            days={stats.days}
            bars={[
              { key: 'purchases', label: 'Zakupy bonusów', color: 'var(--color-blask-cobalt)' },
              // The chart's peri: apart from cobalt in both themes (iris is too close in dark).
              { key: 'badges', label: 'Odznaki', color: 'var(--blask-chart-area)' },
            ]}
          />
        </section>
      </div>
    </div>
  )
}

function Total({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="flex flex-col-reverse gap-0.5 rounded-xl border border-blask-line px-4 py-3">
      <dt className="text-sm text-blask-graphite">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className="blask-num font-blask-display text-2xl font-semibold">{number(value)}</span>
        {detail !== undefined && (
          <span className="blask-num text-sm text-blask-graphite">{detail}</span>
        )}
      </dd>
    </div>
  )
}

/** The game's top groups, named with one lookup in Core (a failed lookup keeps id labels). */
function TopGroups({ stats }: { stats: GameAdminStats }) {
  const ids = stats.topGroups.map((group) => group.groupId).join(',')
  const load = useCallback(
    async (signal: AbortSignal) => ({
      ids,
      groups: await fetchAdminGroups(ids.split(','), signal),
    }),
    [ids],
  )
  const { state } = useApiData(load)
  // Undefined while the names for these ids load; null when the lookup failed.
  let groups: AdminGroup[] | null | undefined
  if (state.status === 'error') groups = null
  else if (state.status === 'ready' && state.data.ids === ids) groups = state.data.groups

  if (groups === undefined)
    return (
      <LoadingState label="Ładowanie nazw grup…" className="flex flex-col gap-3 p-5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </LoadingState>
    )

  const rows = topGroupRows(stats.topGroups, groups)
  return (
    <Table caption="Najaktywniejsze grupy">
      <thead>
        <tr>
          <th scope="col">Grupa</th>
          <th scope="col" data-numeric>
            Punkty
          </th>
          <th scope="col" data-numeric>
            Nagrody
          </th>
          <th scope="col" data-numeric>
            Zakupy
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.groupId}>
            <td>
              <span className="flex flex-col gap-1">
                <span className="font-medium text-blask-ink">{row.name}</span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-blask-graphite">
                  {row.named ? `Prowadzi: ${row.teacherName}` : 'Nazwa niedostępna'}
                  {row.archived && <ArchivedChip />}
                </span>
              </span>
            </td>
            <td data-label="Punkty" data-numeric>
              {number(row.points)}
            </td>
            <td data-label="Nagrody" data-numeric>
              {number(row.rewards)}
            </td>
            <td data-label="Zakupy" data-numeric>
              {number(row.purchases)}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

// ---- Stan usług ----

function StatusPanel() {
  const { state, reload } = useApiData(fetchSystemStatus)
  const unavailable = state.status === 'error' && isNotAvailable(state.error)
  return (
    <Panel
      title="Stan usług"
      aside={
        !unavailable && (
          <Button
            variant="quiet"
            size="sm"
            busy={state.status === 'loading'}
            busyLabel="Sprawdzanie…"
            onClick={reload}
          >
            Sprawdź ponownie
          </Button>
        )
      }
    >
      <SectionBody
        state={state}
        what="stanu usług"
        unavailable="Stan usług nie jest jeszcze dostępny: pojawi się, gdy serwer zacznie go sprawdzać."
        onRetry={reload}
        skeleton={
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        }
      >
        {(status) => <Services status={status} />}
      </SectionBody>
    </Panel>
  )
}

function Services({ status }: { status: SystemStatus }) {
  const services = orderServices(status.services)
  const down = services.filter((service) => service.status === 'down').length
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-blask-graphite">
        {down === 0
          ? 'Wszystkie usługi działają.'
          : `${down} ${plural(down, 'usługa nie odpowiada', 'usługi nie odpowiadają', 'usług nie odpowiada')}.`}{' '}
        Sprawdzono {dateTimeFormat.format(new Date(status.checkedAt))}.
      </p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {services.map((service) => (
          <ServiceTile key={service.name} service={service} />
        ))}
      </ul>
    </div>
  )
}

function ServiceTile({ service }: { service: ServiceStatus }) {
  const up = service.status === 'up'
  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border px-4 py-3 ${up ? 'border-blask-line' : 'border-blask-raspberry'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{SERVICE_LABEL[service.name] ?? service.name}</h3>
        <span className={`blask-chip ${up ? 'blask-chip-cobalt' : 'blask-chip-overdue'}`}>
          {up ? <CheckCircleIcon className="size-3.5" /> : <AlertIcon className="size-3.5" />}
          {up ? 'Działa' : 'Nie odpowiada'}
        </span>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-blask-graphite">Czas odpowiedzi</dt>
          <dd className="blask-num font-semibold">
            {service.responseMs === null ? 'brak odpowiedzi' : `${number(service.responseMs)} ms`}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-blask-graphite">Ostatnia awaria</dt>
          <dd className="font-medium">
            {service.lastFailureAt === null
              ? 'brak awarii'
              : dateTimeFormat.format(new Date(service.lastFailureAt))}
          </dd>
        </div>
      </dl>
    </li>
  )
}
