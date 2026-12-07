import { useState, type FormEvent } from 'react'
import { archiveGroup, renameGroup } from '../../api/groups'
import { GROUP_NAME_MAX_LENGTH, type GroupDetail } from '../../api/types'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { Button } from '../../components/blask/Button'
import { Dialog } from '../../components/blask/Dialog'
import { TextField } from '../../components/blask/Field'
import { ArchiveIcon, PenIcon } from '../../components/blask/icons'
import { useShell } from '../../layout/shellContext'
import { groupNameError, groupSaveError, isGroupArchivedError } from './groupName'

/**
 * The header actions of an active group: rename it and archive it, each behind its own dialog.
 * `onSaved` gets the group as Core returned it; `onArchivedElsewhere` runs when Core says the
 * group is already archived (e.g. from another tab), so the page can reload it.
 */
export function GroupActions({
  group,
  onSaved,
  onArchivedElsewhere,
}: {
  group: GroupDetail
  onSaved: (group: GroupDetail) => void
  onArchivedElsewhere: () => void
}) {
  const [dialog, setDialog] = useState<'rename' | 'archive' | null>(null)

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        onClick={() => setDialog('rename')}
      >
        <PenIcon className="size-4" />
        Zmień nazwę
      </Button>
      <Button variant="quiet" size="sm" aria-haspopup="dialog" onClick={() => setDialog('archive')}>
        <ArchiveIcon className="size-4" />
        Archiwizuj
      </Button>

      <RenameGroupDialog
        open={dialog === 'rename'}
        group={group}
        onClose={() => setDialog(null)}
        onSaved={onSaved}
        onArchivedElsewhere={onArchivedElsewhere}
      />
      <ArchiveGroupDialog
        open={dialog === 'archive'}
        group={group}
        onClose={() => setDialog(null)}
        onArchived={onSaved}
      />
    </>
  )
}

function RenameGroupDialog({
  open,
  group,
  onClose,
  onSaved,
  onArchivedElsewhere,
}: {
  open: boolean
  group: GroupDetail
  onClose: () => void
  onSaved: (group: GroupDetail) => void
  onArchivedElsewhere: () => void
}) {
  const { notify } = useShell()
  const [name, setName] = useState(group.name)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)

  // Every opening starts from the group's current name.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(group.name)
      setError(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const invalid = groupNameError(name)
    if (invalid !== null) {
      setError(invalid)
      event.currentTarget.querySelector<HTMLInputElement>('input')?.focus()
      return
    }
    const trimmed = name.trim()
    if (trimmed === group.name) {
      onClose()
      return
    }
    setError(null)
    setSaving(true)
    try {
      const saved = await renameGroup(group.id, { name: trimmed })
      onSaved(saved)
      notify(`Zmieniono nazwę grupy na „${saved.name}”.`)
      onClose()
    } catch (caught) {
      if (isGroupArchivedError(caught)) {
        notify(groupSaveError(caught))
        onClose()
        onArchivedElsewhere()
      } else {
        setError(groupSaveError(caught))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Zmień nazwę grupy"
      description="Nową nazwę zobaczą od razu studenci tej grupy."
      busy={saving}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button variant="quiet" disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button variant="primary" type="submit" busy={saving} busyLabel="Zapisywanie…">
            Zapisz nazwę
          </Button>
        </>
      }
    >
      <TextField
        label="Nazwa grupy"
        value={name}
        maxLength={GROUP_NAME_MAX_LENGTH}
        counter={{ length: name.length, max: GROUP_NAME_MAX_LENGTH }}
        error={error}
        autoComplete="off"
        data-autofocus
        onChange={(event) => {
          setName(event.target.value)
          if (error !== null && groupNameError(event.target.value) === null) setError(null)
        }}
      />
    </Dialog>
  )
}

function ArchiveGroupDialog({
  open,
  group,
  onClose,
  onArchived,
}: {
  open: boolean
  group: GroupDetail
  onClose: () => void
  onArchived: (group: GroupDetail) => void
}) {
  const { notify } = useShell()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wasOpen, setWasOpen] = useState(open)

  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setError(null)
  }

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const archived = await archiveGroup(group.id)
      onArchived(archived)
      notify(`Zarchiwizowano grupę „${archived.name}”.`)
      onClose()
    } catch (caught) {
      setError(groupSaveError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <BlaskConfirmDialog
      open={open}
      title="Zarchiwizować grupę?"
      confirmLabel="Archiwizuj grupę"
      busyLabel="Archiwizowanie…"
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onClose={onClose}
    >
      <p>
        Grupa „<strong className="font-semibold text-blask-ink">{group.name}</strong>” przejdzie do
        sekcji Zarchiwizowane.
      </p>
      <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5">
        <li>
          Będzie tylko do odczytu: nie zmienisz jej nazwy, studentów, punktów ani rang, nie
          przyznasz nagród, a sklep przestanie sprzedawać bonusy.
        </li>
        <li>
          Zostanie widoczna w archiwum: Ty i studenci nadal zobaczycie listę studentów, salda,
          rangi, odznaki i zakupy.
        </li>
        <li>
          <strong className="font-semibold text-blask-ink">Archiwizacji nie można cofnąć.</strong>
        </li>
      </ul>
    </BlaskConfirmDialog>
  )
}
