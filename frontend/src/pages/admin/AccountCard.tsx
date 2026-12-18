import { useCallback, useState, type ReactNode } from 'react'
import {
  deleteAdminUser,
  fetchAdminUser,
  restoreAdminUser,
  type AdminUserDetail,
} from '../../api/accounts'
import { changeUserRole, type GrantableRole } from '../../api/admin'
import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { useApiData } from '../../api/useApiData'
import { ROLE_LABEL } from '../../auth/roles'
import { ArchivedChip } from '../../components/blask/ArchivedChip'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Dialog } from '../../components/blask/Dialog'
import { LoadingState, Skeleton } from '../../components/blask/States'
import { dateFormat, dateTimeFormat } from '../../format'
import { deleteErrorMessage, lastLoginLabel, restoreErrorMessage } from './accounts'
import { ROLE_CONFIRM, roleChangedMessage, roleChangeErrorMessage } from './teacherRole'

type Action = 'role' | 'delete'

/**
 * The account's card in a side sheet: who it is, its groups and times, and what the admin can do
 * with it (change the teacher role, delete, restore). `onChanged` gets the confirmation for the
 * shell's toast after every change, so the list can load again.
 */
export function AccountCard({
  login,
  open,
  onClose,
  onChanged,
}: {
  login: string
  open: boolean
  onClose: () => void
  onChanged: (text: string) => void
}) {
  const load = useCallback((signal: AbortSignal) => fetchAdminUser(login, signal), [login])
  const { state, reload, update } = useApiData(load)
  const account = state.status === 'ready' ? state.data : null

  // Kept after the confirmation closes, so its text stays while it fades out.
  const [action, setAction] = useState<Action>('role')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)

  const target: GrantableRole = account?.role === 'teacher' ? 'student' : 'teacher'
  // The role asked for, kept while the confirmation is open (the account's role may change).
  const [asked, setAsked] = useState<GrantableRole>('teacher')

  function ask(next: Action) {
    setAction(next)
    setAsked(target)
    setError(null)
    setConfirming(true)
  }

  async function run(change: () => Promise<{ text: string; fresh: AdminUserDetail }>) {
    setBusy(true)
    try {
      const { text, fresh } = await change()
      update(() => fresh)
      setConfirming(false)
      onChanged(text)
    } catch (caught) {
      if (action === 'role') setError(roleChangeErrorMessage(caught, login))
      else setError(deleteErrorMessage(caught, login))
    } finally {
      setBusy(false)
    }
  }

  function confirm() {
    if (account === null || busy) return
    if (action === 'role') {
      void run(async () => {
        const changed = await changeUserRole(login, asked)
        return {
          text: roleChangedMessage(changed, asked, account.role),
          fresh: await fetchAdminUser(login),
        }
      })
    } else {
      void run(async () => {
        await deleteAdminUser(login)
        return {
          text: `Usunięto konto ${account.displayName} (${login}).`,
          fresh: await fetchAdminUser(login),
        }
      })
    }
  }

  async function restore() {
    if (account === null || busy) return
    setBusy(true)
    setRestoreError(null)
    try {
      const fresh = await restoreAdminUser(login)
      update(() => fresh)
      onChanged(`Przywrócono konto ${fresh.displayName} (${login}).`)
    } catch (caught) {
      setRestoreError(restoreErrorMessage(caught, login))
    } finally {
      setBusy(false)
    }
  }

  const roleDialog = ROLE_CONFIRM[asked]

  return (
    <Dialog
      side
      open={open}
      onClose={onClose}
      busy={busy && !confirming}
      title={account?.displayName ?? 'Konto'}
      description={<span className="font-mono">{login}</span>}
    >
      {state.status === 'loading' ? (
        <LoadingState label="Wczytywanie konta…">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-3/4" />
        </LoadingState>
      ) : state.status === 'error' ? (
        <BlaskNotice tone="error" title="Nie udało się wczytać konta.">
          <p className="text-sm">
            {state.error instanceof ApiError && state.error.status === 404
              ? `Nie ma konta o loginie „${login}”.`
              : apiErrorMessage(state.error)}
          </p>
          <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
            Spróbuj ponownie
          </Button>
        </BlaskNotice>
      ) : (
        account !== null && (
          <div className="flex flex-col gap-6">
            {account.deletedAt !== null && (
              <BlaskNotice tone="partial" title="Konto jest usunięte" announce={false}>
                <p className="text-sm">
                  Nie można się na nie zalogować. Grupy i historia gry zostały; po przywróceniu
                  wszystko wróci na swoje miejsce.
                </p>
              </BlaskNotice>
            )}

            <dl className="blask-account-facts">
              <Fact label="Rola">{ROLE_LABEL[account.role]}</Fact>
              <Fact label="Ostatnie logowanie">{lastLoginLabel(account.lastLoginAt)}</Fact>
              <Fact label="Zaimportowano">{dateFormat.format(new Date(account.createdAt))}</Fact>
              {account.deletedAt !== null && (
                <Fact label="Usunięto">{dateTimeFormat.format(new Date(account.deletedAt))}</Fact>
              )}
            </dl>

            <section aria-labelledby={`${account.id}-groups`} className="flex flex-col gap-2">
              <h3 id={`${account.id}-groups`} className="blask-panel-title">
                Grupy
              </h3>
              {account.groups.length === 0 ? (
                <p className="text-sm text-blask-graphite">Nie należy do żadnej grupy.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-(--blask-divider)">
                  {account.groups.map((group) => (
                    <li key={group.id} className="flex flex-wrap items-center gap-2 py-2.5">
                      <span className="min-w-0 flex-1 font-medium">{group.name}</span>
                      <span
                        className={`blask-chip ${group.relation === 'teacher' ? 'blask-chip-cobalt' : 'blask-chip-line'}`}
                      >
                        {group.relation === 'teacher' ? 'prowadzi' : 'student'}
                      </span>
                      {group.archivedAt !== null && <ArchivedChip />}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby={`${account.id}-actions`} className="flex flex-col gap-3">
              <h3 id={`${account.id}-actions`} className="blask-panel-title">
                Działania
              </h3>
              {account.deletedAt !== null ? (
                <>
                  <Button
                    variant="primary"
                    className="self-start"
                    busy={busy}
                    busyLabel="Przywracanie…"
                    onClick={() => void restore()}
                  >
                    Przywróć konto
                  </Button>
                  {restoreError !== null && <BlaskNotice tone="error">{restoreError}</BlaskNotice>}
                </>
              ) : account.role === 'admin' ? (
                <p className="text-sm text-blask-graphite">
                  To konto administratora: jego roli nie można zmienić, a konta nie można usunąć.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => ask('role')}>
                    {target === 'teacher' ? 'Nadaj rolę prowadzącego' : 'Odbierz rolę prowadzącego'}
                  </Button>
                  <Button variant="quiet" onClick={() => ask('delete')}>
                    Usuń konto
                  </Button>
                </div>
              )}
            </section>
          </div>
        )
      )}

      <BlaskConfirmDialog
        open={confirming}
        title={action === 'role' ? roleDialog.title : 'Usunąć konto?'}
        confirmLabel={action === 'role' ? roleDialog.confirmLabel : 'Usuń konto'}
        busyLabel={action === 'role' ? roleDialog.busyLabel : 'Usuwanie…'}
        busy={busy}
        error={error}
        onConfirm={confirm}
        onClose={() => {
          if (!busy) setConfirming(false)
        }}
      >
        {action === 'role' ? (
          <p>{roleDialog.body(login)}</p>
        ) : (
          <p>
            Konto „{login}” nie będzie mogło się zalogować, a jego otwarte sesje się zakończą. Grupy
            i historia gry zostaną. Usunięte konto można później przywrócić.
          </p>
        )}
      </BlaskConfirmDialog>
    </Dialog>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-blask-graphite">{label}</dt>
      <dd className="text-blask-ink">{children}</dd>
    </div>
  )
}
