import { useState } from 'react'
import type { SubmissionFile } from '../../../api/assignments'
import { apiErrorMessage } from '../../../api/errorMessage'
import { formatSize } from '../courseForm'
import { PaperclipIcon } from '../courseIcons'
import { saveBlob } from '../saveBlob'

/**
 * Handed-in files as Moodle's file links: a clip, the name in cobalt (downloads it with the
 * Bearer token, so a button, not an anchor) and the size.
 */
export function FileLinks({
  files,
  fetchFile,
}: {
  files: readonly SubmissionFile[]
  fetchFile: (file: SubmissionFile) => Promise<Blob>
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function download(file: SubmissionFile) {
    if (busyId !== null) return
    setBusyId(file.id)
    setError(null)
    try {
      saveBlob(await fetchFile(file), file.name)
    } catch (caught) {
      setError(apiErrorMessage(caught, { 404: 'Tego pliku już nie ma.' }))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <ul className="blask-asg-files">
        {files.map((file) => (
          <li key={file.id}>
            <PaperclipIcon className="size-4 flex-none text-blask-graphite" />
            <button
              type="button"
              className="blask-mdl-link blask-asg-file"
              aria-busy={busyId === file.id || undefined}
              onClick={() => void download(file)}
            >
              {file.name}
              <span className="sr-only">, pobierz</span>
            </button>
            <span className="blask-num text-blask-graphite">
              {busyId === file.id ? 'Pobieranie…' : formatSize(file.size)}
            </span>
          </li>
        ))}
      </ul>
      {error !== null && (
        <p role="alert" className="blask-field-error">
          {error}
        </p>
      )}
    </>
  )
}
