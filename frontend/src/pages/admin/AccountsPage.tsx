import { useCallback, useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { fetchAdminUsers, type AdminUser } from '../../api/accounts'
import { changeUserRole, type GrantableRole } from '../../api/admin'
import { isNotAvailable } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { mapLimited } from '../../api/mapLimited'
import { useApiData } from '../../api/useApiData'
import { ROLE_LABEL } from '../../auth/roles'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../components/blask/Button'
import { Checkbox, SelectField, TextField } from '../../components/blask/Field'
import { PageHeader } from '../../components/blask/PageHeader'
import { Panel } from '../../components/blask/Panel'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import { Table } from '../../components/blask/Table'
import { dateFormat } from '../../format'
import { useShell } from '../../layout/shellContext'
import { AccountCard } from './AccountCard'
import { BulkRoleReportDialog } from './BulkRoleReportDialog'
import {
  accountFiltersSearch,
  accountsCount,
  accountsQuery,
  buildBulkRoleReport,
  bulkRoleConfirmBody,
  lastLoginLabel,
  pageCount,
  parseAccountFilters,
  ROLE_CHANGE_CONCURRENCY,
  SEARCH_DEBOUNCE_MS,
  splitRoleSelection,
  type AccountFilters,
  type BulkRoleReport,
} from './accounts'
import { ROLE_CONFIRM } from './teacherRole'

interface BulkPending {
  role: GrantableRole
  send: AdminUser[]
  skipped: AdminUser[]
}

/**
 * `/admin/konta` (FR-04, FR-05): every account with search, filters and pages (all kept in the
 * URL), the account's card in a side sheet, and the teacher role granted or taken away for a
 * selection, account by account, with a report of what happened to each.
 */
export function AccountsPage() {
  const formId = useId()
  const { notify } = useShell()
  const [params, setParams] = useSearchParams()
  const filters = parseAccountFilters(params)
  const searchKey = accountFiltersSearch(filters).toString()

  // Bumped after a change, so the list loads again without dropping the rows it shows.
  const [refresh, setRefresh] = useState(0)
  const requestKey = `${searchKey}#${refresh}`
  const load = useCallback(
    (signal: AbortSignal) => {
      const [search] = requestKey.split('#')
      const query = accountsQuery(parseAccountFilters(new URLSearchParams(search)), Date.now())
      return fetchAdminUsers(query, signal).then((page) => ({ key: requestKey, page }))
    },
    [requestKey],
  )
  const { state, reload } = useApiData(load)
  const loaded = state.status === 'ready' ? state.data : null
  const stale = loaded !== null && loaded.key !== requestKey

  function applyFilters(change: Partial<AccountFilters>, replace = false) {
    setParams(accountFiltersSearch({ ...filters, page: 1, ...change }), { replace })
  }

  // The search box follows the URL (back, forward) and writes to it once typing pauses.
  const [queryInput, setQueryInput] = useState(filters.query)
  const [seenQuery, setSeenQuery] = useState(filters.query)
  if (seenQuery !== filters.query) {
    setSeenQuery(filters.query)
    setQueryInput(filters.query)
  }
  useEffect(() => {
    const current = parseAccountFilters(new URLSearchParams(searchKey))
    if (queryInput.trim() === current.query.trim()) return
    const timer = window.setTimeout(() => {
      setParams(accountFiltersSearch({ ...current, query: queryInput, page: 1 }), {
        replace: true,
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [queryInput, searchKey, setParams])

  // The selection belongs to the page of the list it was made on.
  const [selection, setSelection] = useState<{ key: string; logins: ReadonlySet<string> }>({
    key: searchKey,
    logins: new Set(),
  })
  const selected = selection.key === searchKey ? selection.logins : new Set<string>()
  const items = loaded?.page.items ?? []
  const selectable = filters.status === 'active'
  const selectedAccounts = items.filter((account) => selected.has(account.login))
  const allSelected = items.length > 0 && selectedAccounts.length === items.length

  function toggle(login: string, on: boolean) {
    const next = new Set(selected)
    if (on) next.add(login)
    else next.delete(login)
    setSelection({ key: searchKey, logins: next })
  }

  // The card: kept mounted while the sheet closes, so its content stays during the fade.
  const [cardLogin, setCardLogin] = useState<string | null>(null)
  const [cardOpen, setCardOpen] = useState(false)

  function openCard(login: string) {
    setCardLogin(login)
    setCardOpen(true)
  }

  const [bulk, setBulk] = useState<BulkPending | null>(null)
  const [bulkConfirming, setBulkConfirming] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [report, setReport] = useState<BulkRoleReport | null>(null)
  const [reportOpen, setReportOpen] = useState(false)

  function startBulk(role: GrantableRole) {
    const split = splitRoleSelection(selectedAccounts)
    if (split.send.length === 0) {
      // Only admin accounts: nothing to send, the report says why.
      setReport(buildBulkRoleReport(role, [], [], split.skipped))
      setReportOpen(true)
      return
    }
    setBulk({ role, ...split })
    setBulkConfirming(true)
  }

  async function confirmBulk() {
    if (bulk === null || bulkBusy) return
    setBulkBusy(true)
    const results = await mapLimited(bulk.send, ROLE_CHANGE_CONCURRENCY, (account) =>
      changeUserRole(account.login, bulk.role),
    )
    setBulkBusy(false)
    setBulkConfirming(false)
    setReport(buildBulkRoleReport(bulk.role, bulk.send, results, bulk.skipped))
    setReportOpen(true)
    setSelection({ key: searchKey, logins: new Set() })
    setRefresh((count) => count + 1)
  }

  const total = loaded?.page.total ?? 0
  const pages = loaded === null ? 1 : pageCount(total, loaded.page.pageSize)
  // A page past the end (the last accounts on it were deleted, an old link): go to the last one.
  const pastEnd = loaded !== null && !stale && items.length === 0 && filters.page > pages
  useEffect(() => {
    if (!pastEnd) return
    const current = parseAccountFilters(new URLSearchParams(searchKey))
    setParams(accountFiltersSearch({ ...current, page: pages }), { replace: true })
  }, [pastEnd, pages, searchKey, setParams])

  if (state.status === 'error' && isNotAvailable(state.error)) {
    return (
      <div className="flex flex-col gap-6">
        <AccountsHeader />
        <EmptyState
          title="Lista kont nie jest jeszcze dostępna"
          action={
            <LinkButton variant="outline" to="/admin/role">
              Przejdź do ról
            </LinkButton>
          }
        >
          <p>
            Serwer nie udostępnia jeszcze listy kont. Do tego czasu rolę prowadzącego nadasz albo
            odbierzesz na karcie Role, podając login konta.
          </p>
        </EmptyState>
      </div>
    )
  }

  const filtered =
    filters.query.trim() !== '' || filters.role !== null || filters.lastLogin !== 'any'
  const bulkDialog = bulk === null ? null : ROLE_CONFIRM[bulk.role]

  return (
    <div className="flex flex-col gap-6">
      <AccountsHeader />

      <Panel title="Szukaj i filtruj" headingLevel={2}>
        <form
          role="search"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]"
          onSubmit={(event) => {
            event.preventDefault()
            applyFilters({ query: queryInput }, true)
          }}
        >
          <TextField
            id={`${formId}-query`}
            label="Szukaj"
            hint="Login albo imię i nazwisko."
            type="search"
            value={queryInput}
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQueryInput(event.target.value)}
          />
          <SelectField
            label="Rola"
            value={filters.role ?? ''}
            onChange={(event) =>
              applyFilters({
                role: event.target.value === '' ? null : (event.target.value as AdminUser['role']),
              })
            }
          >
            <option value="">Wszystkie</option>
            <option value="admin">Administrator</option>
            <option value="teacher">Prowadzący</option>
            <option value="student">Student</option>
          </SelectField>
          <SelectField
            label="Ostatnie logowanie"
            value={filters.lastLogin}
            onChange={(event) =>
              applyFilters({ lastLogin: event.target.value as AccountFilters['lastLogin'] })
            }
          >
            <option value="any">Dowolne</option>
            <option value="stale">Ponad 30 dni temu</option>
            <option value="never">Nigdy</option>
          </SelectField>
          <SelectField
            label="Status"
            value={filters.status}
            onChange={(event) =>
              applyFilters({ status: event.target.value as AccountFilters['status'] })
            }
          >
            <option value="active">Aktywne</option>
            <option value="deleted">Usunięte</option>
          </SelectField>
        </form>
      </Panel>

      <Panel
        title={filters.status === 'deleted' ? 'Usunięte konta' : 'Lista kont'}
        aside={loaded !== null && <span className="blask-num">{accountsCount(total)}</span>}
        padded={false}
      >
        {state.status === 'error' ? (
          <div className="blask-panel-body">
            <BlaskNotice tone="error" title="Nie udało się wczytać listy kont.">
              <p className="text-sm">
                {apiErrorMessage(state.error, {
                  400: 'Tych filtrów nie da się zastosować. Wyczyść je i spróbuj ponownie.',
                  403: 'Lista kont jest dostępna wyłącznie dla administratora.',
                })}
              </p>
              <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
                Spróbuj ponownie
              </Button>
            </BlaskNotice>
          </div>
        ) : loaded === null ? (
          <div className="blask-panel-body">
            <LoadingState label="Wczytywanie kont…">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-5 w-full" />
              ))}
            </LoadingState>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            bare
            headingLevel={3}
            title={filtered ? 'Brak kont dla tych filtrów' : 'Brak kont'}
            action={
              filtered && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setQueryInput('')
                    applyFilters({ query: '', role: null, lastLogin: 'any' })
                  }}
                >
                  Wyczyść filtry
                </Button>
              )
            }
          >
            <p>
              {filters.status === 'deleted'
                ? 'Żadne pasujące konto nie zostało usunięte.'
                : 'Zmień wyszukiwanie albo filtry; konta dodasz na karcie Import kont.'}
            </p>
          </EmptyState>
        ) : (
          <div aria-busy={stale || undefined} className={stale ? 'opacity-60 transition' : ''}>
            {selectable && (
              <div className="blask-accounts-bar">
                <Checkbox
                  label="Zaznacz wszystkie na stronie"
                  checked={allSelected}
                  onChange={(event) =>
                    setSelection({
                      key: searchKey,
                      logins: new Set(
                        event.target.checked ? items.map((account) => account.login) : [],
                      ),
                    })
                  }
                />
                {selected.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-blask-graphite">
                      Zaznaczono: <span className="blask-num">{selected.size}</span>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => startBulk('teacher')}>
                      Nadaj rolę prowadzącego
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => startBulk('student')}>
                      Odbierz rolę prowadzącego
                    </Button>
                  </div>
                )}
              </div>
            )}
            <Table caption="Konta">
              <thead>
                <tr>
                  <th scope="col">Imię i nazwisko</th>
                  <th scope="col">Login</th>
                  <th scope="col">Rola</th>
                  <th scope="col">Ostatnie logowanie</th>
                  <th scope="col">{filters.status === 'deleted' ? 'Usunięto' : 'Import'}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((account) => (
                  <tr
                    key={account.id}
                    className="blask-accounts-row"
                    data-selected={selected.has(account.login) || undefined}
                    onClick={(event) => {
                      // The checkbox and the name button handle their own clicks.
                      if ((event.target as HTMLElement).closest('input, button') === null) {
                        openCard(account.login)
                      }
                    }}
                  >
                    <td>
                      <span className="flex items-center gap-3">
                        {selectable && (
                          <input
                            type="checkbox"
                            className="blask-check"
                            aria-label={`Zaznacz: ${account.displayName}`}
                            checked={selected.has(account.login)}
                            onChange={(event) => toggle(account.login, event.target.checked)}
                          />
                        )}
                        <button
                          type="button"
                          className="blask-accounts-open"
                          aria-haspopup="dialog"
                          onClick={() => openCard(account.login)}
                        >
                          {account.displayName}
                        </button>
                      </span>
                    </td>
                    <td data-label="Login">
                      <span className="font-mono text-sm">{account.login}</span>
                    </td>
                    <td data-label="Rola">{ROLE_LABEL[account.role]}</td>
                    <td data-label="Ostatnie logowanie">
                      <span className={account.lastLoginAt === null ? 'text-blask-graphite' : ''}>
                        {lastLoginLabel(account.lastLoginAt)}
                      </span>
                    </td>
                    <td data-label={filters.status === 'deleted' ? 'Usunięto' : 'Import'}>
                      {dateFormat.format(
                        new Date(
                          filters.status === 'deleted' && account.deletedAt !== null
                            ? account.deletedAt
                            : account.createdAt,
                        ),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {pages > 1 && (
              <nav aria-label="Strony listy kont" className="blask-accounts-pager">
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => applyFilters({ page: filters.page - 1 })}
                >
                  Poprzednia
                </Button>
                <span className="text-sm text-blask-graphite">
                  Strona <span className="blask-num">{Math.min(filters.page, pages)}</span> z{' '}
                  <span className="blask-num">{pages}</span>
                </span>
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={filters.page >= pages}
                  onClick={() => applyFilters({ page: filters.page + 1 })}
                >
                  Następna
                </Button>
              </nav>
            )}
          </div>
        )}
      </Panel>

      {cardLogin !== null && (
        <AccountCard
          key={cardLogin}
          login={cardLogin}
          open={cardOpen}
          onClose={() => setCardOpen(false)}
          onChanged={(text) => {
            notify(text)
            setRefresh((count) => count + 1)
          }}
        />
      )}

      <BlaskConfirmDialog
        open={bulkConfirming}
        title={bulkDialog?.title ?? ''}
        confirmLabel={bulkDialog?.confirmLabel ?? ''}
        busyLabel={bulkDialog?.busyLabel ?? ''}
        busy={bulkBusy}
        onConfirm={() => void confirmBulk()}
        onClose={() => {
          if (!bulkBusy) setBulkConfirming(false)
        }}
      >
        {bulk !== null && (
          <p>{bulkRoleConfirmBody(bulk.role, bulk.send.length, bulk.skipped.length)}</p>
        )}
      </BlaskConfirmDialog>

      {report !== null && (
        <BulkRoleReportDialog
          open={reportOpen}
          report={report}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  )
}

function AccountsHeader() {
  return (
    <PageHeader
      title="Konta"
      description="Wszystkie zaimportowane konta: wyszukaj je, sprawdź ostatnie logowanie, zmień rolę albo usuń konto, które nie jest już potrzebne."
    />
  )
}
