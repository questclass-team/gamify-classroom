import { useId, useState, type FormEvent } from 'react'
import { changeUserRole, type GrantableRole, type UserAccount } from '../../api/admin'
import { ROLE_LABEL } from '../../auth/roles'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { TextField } from '../../components/blask/Field'
import { PageHeader } from '../../components/blask/PageHeader'
import { Panel } from '../../components/blask/Panel'
import { Table } from '../../components/blask/Table'
import {
  loginError,
  normalizeLogin,
  roleChangedMessage,
  roleChangeErrorMessage,
} from './teacherRole'

type Outcome =
  { tone: 'success'; title: string; already: boolean } | { tone: 'error'; text: string }

const CONFIRM: Record<
  GrantableRole,
  { title: string; confirmLabel: string; busyLabel: string; body: (login: string) => string }
> = {
  teacher: {
    title: 'Nadać rolę prowadzącego?',
    confirmLabel: 'Nadaj rolę',
    busyLabel: 'Nadawanie…',
    body: (login) =>
      `Konto „${login}” będzie mogło tworzyć własne grupy i nimi zarządzać. Student, który należy do aktywnej grupy, nie dostanie tej roli.`,
  },
  student: {
    title: 'Odebrać rolę prowadzącego?',
    confirmLabel: 'Odbierz rolę',
    busyLabel: 'Odbieranie…',
    body: (login) =>
      `Konto „${login}” stanie się kontem studenta i straci dostęp do panelu prowadzącego. Prowadzący z aktywnymi grupami zachowa rolę, dopóki ich nie zarchiwizuje.`,
  },
}

/**
 * Admin: grant or take away the teacher role (FR-05). Core has no account list for the admin, so
 * the account is named by its login; the answer says whose role it was.
 */
export function TeacherRolePage() {
  const formId = useId()
  const [login, setLogin] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  // Kept after the dialog closes, so its text stays while it fades out.
  const [pending, setPending] = useState<{ login: string; role: GrantableRole } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // Accounts changed on this page, newest first: what the admin did and the roles Core reported.
  const [changed, setChanged] = useState<UserAccount[]>([])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const role: GrantableRole =
      submitter?.getAttribute('value') === 'student' ? 'student' : 'teacher'
    const error = loginError(login)
    setFieldError(error)
    setOutcome(null)
    if (error !== null) {
      document.getElementById(`${formId}-login`)?.focus()
      return
    }
    setPending({ login: normalizeLogin(login), role })
    setConfirming(true)
  }

  async function confirm() {
    if (pending === null || busy) return
    setBusy(true)
    try {
      const account = await changeUserRole(pending.login, pending.role)
      const knownRole = changed.find((other) => other.login === account.login)?.role
      setOutcome({
        tone: 'success',
        title: roleChangedMessage(account, pending.role, knownRole),
        already: knownRole === pending.role,
      })
      setChanged((list) => [account, ...list.filter((other) => other.login !== account.login)])
    } catch (caught) {
      setOutcome({ tone: 'error', text: roleChangeErrorMessage(caught, pending.login) })
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  const dialog = pending === null ? null : CONFIRM[pending.role]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Role kont"
        description="Nadaj rolę prowadzącego albo ją odbierz. Konto wskazujesz loginem z domeny LABS; rola administratora nie zmienia się."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel title="Zmiana roli">
          <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            <TextField
              id={`${formId}-login`}
              label="Login konta"
              hint="Wielkość liter nie ma znaczenia, np. jkowalski."
              error={fieldError}
              value={login}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="sm:max-w-sm"
              onChange={(event) => {
                setLogin(event.target.value)
                if (fieldError !== null) setFieldError(null)
              }}
            />

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" type="submit" value="teacher">
                Nadaj rolę prowadzącego
              </Button>
              <Button variant="outline" type="submit" value="student">
                Odbierz rolę prowadzącego
              </Button>
            </div>

            {outcome !== null && (
              <div>
                {outcome.tone === 'success' ? (
                  <BlaskNotice tone="success" title={outcome.title}>
                    {!outcome.already && (
                      <p>
                        Jeśli konto miało już tę rolę, nic się nie zmieniło. Użytkownik zobaczy nową
                        rolę najpóźniej po odświeżeniu sesji.
                      </p>
                    )}
                  </BlaskNotice>
                ) : (
                  <BlaskNotice tone="error">{outcome.text}</BlaskNotice>
                )}
              </div>
            )}
          </form>
        </Panel>

        <Panel title="Zasady">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-blask-graphite">
            <li>
              Prowadzący tworzy własne grupy i nimi zarządza; student dołącza do grup prowadzących.
            </li>
            <li>
              Rolę prowadzącego można odebrać dopiero wtedy, gdy prowadzący zarchiwizuje wszystkie
              swoje grupy.
            </li>
            <li>Student, który należy do aktywnej grupy, nie może zostać prowadzącym.</li>
            <li>Roli administratora nie da się nadać ani odebrać.</li>
          </ul>
        </Panel>
      </div>

      {changed.length > 0 && (
        <Panel
          title="Zmienione w tej sesji"
          aside={<span className="blask-num">{changed.length}</span>}
          padded={false}
        >
          <Table caption="Konta zmienione w tej sesji">
            <thead>
              <tr>
                <th scope="col">Imię i nazwisko</th>
                <th scope="col">Login</th>
                <th scope="col">Rola teraz</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((account) => (
                <tr key={account.id}>
                  <td className="font-medium text-blask-ink">{account.displayName}</td>
                  <td data-label="Login">
                    <span className="font-mono text-sm">{account.login}</span>
                  </td>
                  <td data-label="Rola teraz">{ROLE_LABEL[account.role]}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}

      <BlaskConfirmDialog
        open={confirming}
        title={dialog?.title ?? ''}
        confirmLabel={dialog?.confirmLabel ?? ''}
        busyLabel={dialog?.busyLabel ?? ''}
        busy={busy}
        onConfirm={() => void confirm()}
        onClose={() => {
          if (!busy) setConfirming(false)
        }}
      >
        {pending !== null && dialog !== null && <p>{dialog.body(pending.login)}</p>}
      </BlaskConfirmDialog>
    </div>
  )
}
