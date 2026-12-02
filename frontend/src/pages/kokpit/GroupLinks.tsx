import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { mapLimited } from '../../api/mapLimited'
import { fetchMyGroupState } from '../../api/student'
import type { Role, StudentGroupState } from '../../api/types'
import type { LoadState } from '../../api/useApiData'
import { Button } from '../../components/blask/Button'
import { Amount } from '../../components/blask/CurrencyMark'
import { Skeleton } from '../../components/blask/States'
import { CourseBanner } from '../course/banner/CourseBanner'
import { groupHref, type KokpitGroup } from './kokpitParts'

/** Group states are fetched per group; this many at once (as on Moje grupy). */
const STATE_CONCURRENCY = 3

/** A student's balance and rank in a group, from the game service (GET …/me/state). */
function useStandings(groups: readonly KokpitGroup[] | null, enabled: boolean) {
  const [standings, setStandings] = useState<Record<string, StudentGroupState>>({})
  useEffect(() => {
    if (!enabled || groups === null) return
    const controller = new AbortController()
    void mapLimited(
      groups.map((group) => group.id),
      STATE_CONCURRENCY,
      async (id) => {
        // mapLimited settles every task: a missing standing only leaves the row without it.
        const state = await fetchMyGroupState(id, controller.signal)
        setStandings((current) => ({ ...current, [id]: state }))
      },
    )
    return () => controller.abort()
  }, [groups, enabled])
  return standings
}

/**
 * Twoje grupy: quick links to the caller's groups. A student also sees the balance and rank of
 * each group (the game service's own state, as on Moje grupy); a teacher the number of students.
 */
export function GroupLinks({
  state,
  onRetry,
  role,
}: {
  state: LoadState<KokpitGroup[]>
  onRetry: () => void
  role: Role
}) {
  const groups = state.status === 'ready' ? state.data : null
  const standings = useStandings(groups, role === 'student')

  return (
    <section aria-labelledby="blask-groups-title" className="blask-panel overflow-hidden">
      <div className="blask-panel-head">
        <h2 id="blask-groups-title" className="blask-panel-title">
          Twoje grupy
        </h2>
        <Link
          to={`/${role}`}
          className="text-sm font-medium text-blask-cobalt-deep underline decoration-blask-peri underline-offset-4 hover:decoration-blask-cobalt"
        >
          Moje grupy
        </Link>
      </div>
      {state.status === 'loading' && (
        <div role="status" aria-label="Ładowanie grup…" className="grid gap-3 px-5 py-4">
          {[0, 1].map((index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="h-10 w-14 rounded-[8px]" />
              <Skeleton className="h-4 flex-1" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-2 px-5 py-4 text-sm">
          <p>Nie udało się wczytać Twoich grup.</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Spróbuj ponownie
          </Button>
        </div>
      )}
      {groups !== null && groups.length === 0 && (
        <p className="px-5 py-4 text-sm text-blask-graphite">
          {role === 'teacher'
            ? 'Nie prowadzisz jeszcze żadnej grupy.'
            : 'Nie należysz jeszcze do żadnej grupy.'}
        </p>
      )}
      {groups !== null && groups.length > 0 && (
        <ul className="pb-1">
          {groups.map((group) => {
            const standing = standings[group.id]
            return (
              <li key={group.id} className="blask-row relative flex items-center gap-3 px-5 py-2.5">
                <CourseBanner
                  banner={group.banner}
                  seed={group.id}
                  aspect={1.4}
                  className="h-10 w-14 flex-none rounded-[8px] [clip-path:inset(0_round_8px)]"
                />
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-semibold">
                    <Link
                      to={groupHref(role, group.id)}
                      className="blask-agenda-link after:absolute after:inset-0"
                    >
                      {group.name}
                    </Link>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.8125rem] text-blask-graphite">
                    {standing !== undefined ? (
                      <>
                        <Amount
                          value={standing.balance}
                          currency={{
                            name: standing.currencyName,
                            iconUrl: standing.currencyIconUrl,
                          }}
                          className="font-semibold text-blask-ink"
                          markClassName="size-3.5"
                        />
                        <span aria-hidden="true" className="text-blask-lavender">
                          /
                        </span>
                        <span>
                          {standing.rank !== null ? `Ranga ${standing.rank.name}` : 'Bez rangi'}
                        </span>
                      </>
                    ) : (
                      <span className="truncate">{group.detail}</span>
                    )}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
