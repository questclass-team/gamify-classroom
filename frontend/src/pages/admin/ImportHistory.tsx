import { useCallback, useState } from 'react'
import { fetchImportHistory, type AccountsImportedEvent } from '../../api/accounts'
import { isNotAvailable } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { useApiData } from '../../api/useApiData'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Panel } from '../../components/blask/Panel'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import { Table } from '../../components/blask/Table'
import { dateTimeFormat } from '../../format'

/**
 * "Historia importów" under the import form (SCRUM-84): every CSV import from the event log, newest
 * first, a page at a time. `refresh` changes after an import, which loads the list from the top.
 */
export function ImportHistory({ refresh }: { refresh: number }) {
  const load = useCallback(
    (signal: AbortSignal) => fetchImportHistory(1, signal).then((page) => ({ refresh, page })),
    [refresh],
  )
  const { state, reload } = useApiData(load)
  // Later pages, for the list loaded with the same `refresh` only.
  const [more, setMore] = useState<{
    refresh: number
    page: number
    items: AccountsImportedEvent[]
  }>({ refresh, page: 1, items: [] })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)

  if (state.status === 'error' && isNotAvailable(state.error)) {
    return (
      <EmptyState title="Historia importów nie jest jeszcze dostępna">
        <p>Lista wcześniejszych importów pojawi się tutaj, gdy serwer zacznie ją udostępniać.</p>
      </EmptyState>
    )
  }

  const first = state.status === 'ready' && state.data.refresh === refresh ? state.data.page : null
  const extra = more.refresh === refresh ? more : { refresh, page: 1, items: [] }
  const seen = new Set(first?.items.map((event) => event.id))
  const items = [...(first?.items ?? []), ...extra.items.filter((event) => !seen.has(event.id))]
  const total = first?.total ?? 0

  async function showMore() {
    if (loadingMore) return
    const next = extra.page + 1
    setLoadingMore(true)
    setMoreError(null)
    try {
      const page = await fetchImportHistory(next)
      setMore({ refresh, page: next, items: [...extra.items, ...page.items] })
    } catch (caught) {
      setMoreError(apiErrorMessage(caught))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <Panel
      title="Historia importów"
      aside={first !== null && <span className="blask-num">{total}</span>}
      padded={false}
    >
      {state.status === 'error' ? (
        <div className="blask-panel-body">
          <BlaskNotice tone="error" title="Nie udało się wczytać historii importów.">
            <p className="text-sm">{apiErrorMessage(state.error)}</p>
            <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
              Spróbuj ponownie
            </Button>
          </BlaskNotice>
        </div>
      ) : first === null ? (
        <div className="blask-panel-body">
          <LoadingState label="Wczytywanie historii importów…">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-5/6" />
            <Skeleton className="h-5 w-2/3" />
          </LoadingState>
        </div>
      ) : items.length === 0 ? (
        <p className="blask-panel-body text-blask-graphite">Nie było jeszcze żadnego importu.</p>
      ) : (
        <>
          <Table caption="Historia importów">
            <thead>
              <tr>
                <th scope="col">Kiedy</th>
                <th scope="col">Kto</th>
                <th scope="col">Plik</th>
                <th scope="col" data-numeric>
                  Dodano
                </th>
                <th scope="col" data-numeric>
                  Pominięto
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((event) => (
                <tr key={event.id}>
                  <td className="font-medium text-blask-ink">
                    {dateTimeFormat.format(new Date(event.at))}
                  </td>
                  <td data-label="Kto">{event.actorName}</td>
                  <td data-label="Plik">
                    <span className="font-mono text-sm break-all">{event.details.fileName}</span>
                  </td>
                  <td data-label="Dodano" data-numeric>
                    {event.details.added}
                  </td>
                  <td data-label="Pominięto" data-numeric>
                    {event.details.skipped}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          {(items.length < total || moreError !== null) && (
            <div className="blask-accounts-pager">
              <Button
                variant="quiet"
                size="sm"
                busy={loadingMore}
                busyLabel="Wczytywanie…"
                onClick={() => void showMore()}
              >
                Pokaż więcej
              </Button>
              {moreError !== null && (
                <span role="alert" className="text-sm text-blask-raspberry">
                  {moreError}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  )
}
