import { useState } from 'react'
import { apiErrorMessage } from '../../../api/errorMessage'
import { downloadGroupExport, type GroupExportKind } from '../../../api/exports'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { Panel } from '../../../components/blask/Panel'
import { DownloadIcon } from '../../course/courseIcons'
import { useGroup } from '../groupContext'
import { GROUP_EXPORT_FILES, fallbackFileName, type GroupExportFile } from './exportFiles'

type FileState =
  { status: 'busy' } | { status: 'done'; filename: string } | { status: 'error'; message: string }

const DOWNLOAD_ERRORS = {
  404: 'Nie znaleziono grupy. Mogła zostać usunięta albo prowadzi ją inna osoba.',
  503: 'Serwis grup chwilowo nie odpowiada. Spróbuj ponownie za chwilę.',
}

/** `/teacher/groups/:groupId/eksport`: the group's results as CSV files (FR-28). */
export function GroupExportPage() {
  const { group } = useGroup()
  const [files, setFiles] = useState<Partial<Record<GroupExportKind, FileState>>>({})

  async function download(file: GroupExportFile) {
    setFiles((current) => ({ ...current, [file.kind]: { status: 'busy' } }))
    try {
      const { blob, filename } = await downloadGroupExport(group.id, file.kind)
      const name = filename ?? fallbackFileName(group.name, file.report, new Date())
      saveBlob(blob, name)
      setFiles((current) => ({ ...current, [file.kind]: { status: 'done', filename: name } }))
    } catch (caught) {
      const message = apiErrorMessage(caught, DOWNLOAD_ERRORS)
      setFiles((current) => ({ ...current, [file.kind]: { status: 'error', message } }))
    }
  }

  return (
    <Panel title="Eksport do CSV" padded={false}>
      <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
        <p className="max-w-[72ch] text-sm text-blask-graphite">
          Pobierz wyniki grywalizacji grupy, żeby przeanalizować postępy i wykorzystać je przy
          wystawianiu ocen. Pliki są w UTF-8 ze średnikiem jako separatorem, więc Excel i
          LibreOffice otwierają je z polskimi znakami. Dane są aktualne w chwili pobrania.
        </p>
        {group.students.length === 0 && (
          <BlaskNotice tone="info" announce={false} title="W grupie nie ma jeszcze studentów.">
            <p className="text-sm">
              Pliki zawierają na razie tylko nagłówki kolumn. Dodaj studentów w zakładce „Studenci”
              i przyznaj pierwsze nagrody.
            </p>
          </BlaskNotice>
        )}
      </div>
      <ul className="border-t border-[var(--blask-divider)]">
        {GROUP_EXPORT_FILES.map((file) => (
          <ExportRow
            key={file.kind}
            file={file}
            state={files[file.kind]}
            onDownload={() => void download(file)}
          />
        ))}
      </ul>
    </Panel>
  )
}

function ExportRow({
  file,
  state,
  onDownload,
}: {
  file: GroupExportFile
  state: FileState | undefined
  onDownload: () => void
}) {
  const headingId = `blask-export-${file.kind}`
  return (
    <li
      aria-labelledby={headingId}
      className="blask-row flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 id={headingId} className="text-[0.9375rem] font-semibold text-blask-ink">
          {file.title}
        </h3>
        <p className="max-w-[64ch] text-sm text-blask-graphite">{file.description}</p>
        {state?.status === 'done' && (
          <p role="status" className="text-sm text-blask-graphite">
            Pobrano plik{' '}
            <span className="font-medium break-all text-blask-ink">{state.filename}</span>.
          </p>
        )}
        {state?.status === 'error' && (
          <BlaskNotice tone="error" title="Nie udało się pobrać pliku." className="mt-2">
            <p className="text-sm">{state.message}</p>
            <Button variant="quiet" size="sm" className="self-start" onClick={onDownload}>
              Spróbuj ponownie
            </Button>
          </BlaskNotice>
        )}
      </div>
      <Button
        variant="primary"
        className="shrink-0 self-start"
        busy={state?.status === 'busy'}
        busyLabel="Pobieranie…"
        onClick={onDownload}
      >
        <DownloadIcon />
        Pobierz CSV
        <span className="sr-only">: {file.title}</span>
      </Button>
    </li>
  )
}

/** Saves a Blob under a name through a temporary link. */
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
