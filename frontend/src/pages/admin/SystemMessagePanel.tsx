import { useState, type FormEvent } from 'react'
import { isNotAvailable } from '../../api/client'
import { apiErrorMessage, problemFieldErrors } from '../../api/errorMessage'
import {
  SYSTEM_MESSAGE_MAX_DAYS,
  SYSTEM_MESSAGE_TEXT_MAX_LENGTH,
  deleteSystemMessage,
  publishSystemMessage,
  type SystemMessage,
  type SystemMessageLevel,
} from '../../api/systemMessage'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { TextArea, TextField } from '../../components/blask/Field'
import { AlertIcon } from '../../components/blask/icons'
import { Panel } from '../../components/blask/Panel'
import { LoadingState, Skeleton } from '../../components/blask/States'
import { dateTimeFormat } from '../../format'
import { useShell } from '../../layout/shellContext'
import { BANNER_WORD, bannerMessage, useSystemMessage } from '../../layout/systemMessage'
import { useNow } from '../kokpit/kokpitParts'
import {
  SERVER_FIELD_ERRORS,
  defaultExpiry,
  expiryBounds,
  fromLocalInput,
  messageErrors,
  type MessageErrors,
  type MessageField,
} from './systemMessageForm'

const LEVEL_LABEL: Record<SystemMessageLevel, string> = {
  info: 'Informacja',
  warning: 'Ostrzeżenie',
}

const FIELD_ID: Record<MessageField, string> = {
  text: 'system-message-text',
  level: 'system-message-level-info',
  expiresAt: 'system-message-expires',
}

/**
 * Komunikat systemowy on the admin's Kokpit: the message every signed-in user sees now (with
 * Usuń komunikat) and the editor of a new one, which replaces it. Reads and updates the shell's
 * copy (useSystemMessage), so the banner above follows at once.
 */
export function SystemMessagePanel() {
  const { state, reload } = useSystemMessage()
  const now = useNow().getTime()

  let body
  if (state.status === 'loading')
    body = (
      <LoadingState label="Ładowanie komunikatu…" className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </LoadingState>
    )
  else if (state.status === 'error' && isNotAvailable(state.error))
    body = (
      <p className="text-[0.9375rem] text-blask-graphite">
        Komunikaty systemowe nie są jeszcze dostępne: pojawią się, gdy serwer zacznie je obsługiwać.
      </p>
    )
  else {
    // An expired message is gone for everyone; the shell may still hold it.
    const current = state.status === 'ready' ? bannerMessage(state.data, now, null) : null
    body = (
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="system-message-current" className="flex flex-col gap-3">
          <h3 id="system-message-current" className="font-semibold">
            Teraz widoczny
          </h3>
          {state.status === 'error' ? (
            <BlaskNotice tone="error" title="Nie udało się wczytać komunikatu.">
              <p className="text-sm">{apiErrorMessage(state.error)}</p>
              <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
                Spróbuj ponownie
              </Button>
            </BlaskNotice>
          ) : current === null ? (
            <p className="text-[0.9375rem] text-blask-graphite">
              Teraz nie ma komunikatu. Opublikowany pojawi się nad treścią strony u wszystkich
              zalogowanych, aż wygaśnie.
            </p>
          ) : (
            <CurrentMessage message={current} />
          )}
        </section>
        <section aria-labelledby="system-message-new" className="flex flex-col gap-3">
          <h3 id="system-message-new" className="font-semibold">
            Nowy komunikat
          </h3>
          <MessageEditor replacing={current !== null} now={now} />
        </section>
      </div>
    )
  }

  return <Panel title="Komunikat systemowy">{body}</Panel>
}

function CurrentMessage({ message }: { message: SystemMessage }) {
  const { replace } = useSystemMessage()
  const { notify } = useShell()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setDeleting(true)
    setError(null)
    try {
      await deleteSystemMessage()
      setConfirming(false)
      replace(null)
      notify('Usunięto komunikat. Zniknął u wszystkich użytkowników.')
    } catch (caught) {
      setError(apiErrorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <BlaskNotice tone={message.level === 'warning' ? 'partial' : 'info'} announce={false}>
        <p className="break-words">
          <span className="font-semibold">{BANNER_WORD[message.level]}:</span> {message.text}
        </p>
      </BlaskNotice>
      <dl className="grid gap-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-4">
        <dt className="text-blask-graphite">Wygasa</dt>
        <dd className="font-medium">{dateTimeFormat.format(new Date(message.expiresAt))}</dd>
        <dt className="text-blask-graphite">Opublikowano</dt>
        <dd className="font-medium">
          {dateTimeFormat.format(new Date(message.updatedAt))}, {message.updatedBy}
        </dd>
      </dl>
      <div>
        <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
          Usuń komunikat
        </Button>
      </div>
      <BlaskConfirmDialog
        open={confirming}
        title="Usunąć komunikat systemowy?"
        confirmLabel="Usuń komunikat"
        busyLabel="Usuwanie…"
        busy={deleting}
        error={error}
        onConfirm={() => void remove()}
        onClose={() => {
          setConfirming(false)
          setError(null)
        }}
      >
        Komunikat zniknie u wszystkich użytkowników od razu, przed terminem wygaśnięcia.
      </BlaskConfirmDialog>
    </div>
  )
}

function MessageEditor({ replacing, now }: { replacing: boolean; now: number }) {
  const { replace } = useSystemMessage()
  const { notify } = useShell()
  const [text, setText] = useState('')
  const [level, setLevel] = useState<SystemMessageLevel>('info')
  const [expires, setExpires] = useState(() => defaultExpiry(Date.now()))
  // Errors show after the first try to publish and follow the edits from then on.
  const [checked, setChecked] = useState(false)
  const [serverErrors, setServerErrors] = useState<MessageErrors>({})
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const request = { text: text.trim(), level, expiresAt: fromLocalInput(expires) ?? '' }
  const errors: MessageErrors = checked ? { ...serverErrors, ...messageErrors(request, now) } : {}
  const bounds = expiryBounds(now)

  function edit(apply: () => void) {
    apply()
    setServerErrors({})
    setFailure(null)
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setChecked(true)
    const found = messageErrors(request, Date.now())
    const first = (Object.keys(FIELD_ID) as MessageField[]).find((field) => found[field])
    if (first !== undefined) {
      document.getElementById(FIELD_ID[first])?.focus()
      return
    }
    setSaving(true)
    setFailure(null)
    try {
      const saved = await publishSystemMessage(request)
      replace(saved)
      notify('Opublikowano komunikat. Widzą go wszyscy zalogowani użytkownicy.')
      setText('')
      setLevel('info')
      setExpires(defaultExpiry(Date.now()))
      setChecked(false)
      setServerErrors({})
    } catch (caught) {
      const fields = problemFieldErrors(caught)
      const rejected = (Object.keys(SERVER_FIELD_ERRORS) as MessageField[]).filter(
        (field) => fields[field] !== undefined,
      )
      if (rejected.length > 0) {
        setServerErrors(
          Object.fromEntries(rejected.map((field) => [field, SERVER_FIELD_ERRORS[field]])),
        )
        document.getElementById(FIELD_ID[rejected[0]])?.focus()
      } else if (isNotAvailable(caught)) {
        setFailure('Publikowanie komunikatów nie jest jeszcze dostępne.')
      } else {
        setFailure(
          apiErrorMessage(caught, { 403: 'Komunikaty może publikować tylko administrator.' }),
        )
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={(event) => void publish(event)}>
      <TextArea
        id={FIELD_ID.text}
        label="Treść"
        rows={3}
        value={text}
        counter={{ length: text.trim().length, max: SYSTEM_MESSAGE_TEXT_MAX_LENGTH }}
        error={errors.text}
        hint="Zwykły tekst, bez formatowania."
        onChange={(event) => edit(() => setText(event.target.value))}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="blask-label mb-2">Rodzaj</legend>
        <div className="blask-seg self-start">
          {(Object.keys(LEVEL_LABEL) as SystemMessageLevel[]).map((value) => (
            <label key={value}>
              <input
                id={`system-message-level-${value}`}
                type="radio"
                name="system-message-level"
                value={value}
                checked={level === value}
                onChange={() => edit(() => setLevel(value))}
              />
              {LEVEL_LABEL[value]}
            </label>
          ))}
        </div>
        {errors.level !== undefined && (
          <p className="blask-field-error">
            <AlertIcon className="mt-0.5 size-3.5" />
            {errors.level}
          </p>
        )}
      </fieldset>
      <TextField
        id={FIELD_ID.expiresAt}
        label="Wygasa"
        type="datetime-local"
        step={60}
        min={bounds.min}
        max={bounds.max}
        value={expires}
        error={errors.expiresAt}
        hint={`Najwyżej ${SYSTEM_MESSAGE_MAX_DAYS} dni od teraz. Po tym czasie komunikat zniknie sam.`}
        onChange={(event) => edit(() => setExpires(event.target.value))}
      />
      {failure !== null && <BlaskNotice tone="error">{failure}</BlaskNotice>}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" type="submit" busy={saving} busyLabel="Publikowanie…">
          Opublikuj komunikat
        </Button>
        {replacing && (
          <p className="text-sm text-blask-graphite">Zastąpi komunikat widoczny teraz.</p>
        )}
      </div>
    </form>
  )
}
