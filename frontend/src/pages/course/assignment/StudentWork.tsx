import { useCallback, useId, useRef, useState, type DragEvent, type FormEvent } from 'react'
import {
  SUBMISSION_FILES_MAX,
  SUBMISSION_TEXT_MAX_LENGTH,
  downloadMyFile,
  fetchMySubmission,
  submitWork,
  withdrawWork,
  type Submission,
  type SubmissionFile,
} from '../../../api/assignments'
import { ACTIVITY_FILE_EXTENSIONS, type Course, type CourseActivity } from '../../../api/course'
import { ApiError } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import { useApiData } from '../../../api/useApiData'
import { BlaskConfirmDialog } from '../../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../../components/blask/Button'
import { TextArea } from '../../../components/blask/Field'
import { CloseIcon, PenIcon } from '../../../components/blask/icons'
import { LoadingState, Skeleton } from '../../../components/blask/States'
import { longDateTime } from '../courseDates'
import { formatSize, hasErrors, type Errors } from '../courseForm'
import { DownloadIcon, FileUpIcon, PaperclipIcon, TrashIcon } from '../courseIcons'
import { ActPanel } from '../CourseParts'
import { putActivity, useCourseOutlet } from '../courseState'
import { saveBlob } from '../saveBlob'
import {
  STATUS_LABEL,
  checkSubmission,
  submitWindow,
  timeLeft,
  type SubmissionField,
} from './assignmentRules'
import { StatusChip } from './AssignmentStatus'
import { ScoreLine } from './ScoreLine'

const FILE_ACCEPT = ACTIVITY_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')

const WORK_ERRORS = {
  400: 'Serwer nie przyjął pracy. Sprawdź pliki i tekst.',
  404: 'Tego zadania już nie ma w kursie. Odśwież stronę.',
  409: 'Tej pracy nie można już zmienić: termin minął albo jest już oceniona. Odśwież stronę.',
}

/** The student's side of an assignment: their hand-in, its status and, once graded, the grade. */
export function StudentWork({ course, activity }: { course: Course; activity: CourseActivity }) {
  const load = useCallback(
    (signal: AbortSignal) => fetchMySubmission(course.groupId, activity.id, signal),
    [course.groupId, activity.id],
  )
  const { state, reload, update } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie Twojej pracy…">
        <div className="blask-panel grid gap-3 p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </LoadingState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać Twojej pracy.">
        <p className="text-sm">{apiErrorMessage(state.error, WORK_ERRORS)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return (
    <Work
      course={course}
      activity={activity}
      submission={state.data}
      onChange={(next) => update(() => next)}
    />
  )
}

function Work({
  course,
  activity,
  submission,
  onChange,
}: {
  course: Course
  activity: CourseActivity
  submission: Submission
  onChange: (submission: Submission) => void
}) {
  const outlet = useCourseOutlet()
  const statusRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const [editing, setEditing] = useState(false)
  const [flash, setFlash] = useState('')
  const [withdraw, setWithdraw] = useState({
    open: false,
    busy: false,
    error: null as string | null,
  })

  const dueAt = activity.dueAt ?? ''
  const handed = submission.submittedAt !== null
  const can = submitWindow(activity, submission.status, now)
  const left = timeLeft(dueAt, now)

  /** The new state here and in the course (Przegląd shows the status too); the card glows. */
  function changed(next: Submission, message: string) {
    onChange(next)
    outlet.update((current) =>
      putActivity(current, {
        ...activity,
        myResult: {
          status: next.status,
          points: next.grade?.points ?? null,
          gradedAt: next.grade?.gradedAt ?? null,
        },
      }),
    )
    setEditing(false)
    setNow(Date.now())
    setFlash(message)
    requestAnimationFrame(() => {
      const card = statusRef.current
      if (card === null) return
      card.dataset.flash = 'false'
      void card.offsetWidth
      card.dataset.flash = 'true'
      card.focus({ preventScroll: true })
    })
  }

  async function confirmWithdraw() {
    setWithdraw((current) => ({ ...current, busy: true, error: null }))
    try {
      await withdrawWork(course.groupId, activity.id)
      setWithdraw({ open: false, busy: false, error: null })
      changed(
        { ...submission, status: 'none', submittedAt: null, late: false, text: '', files: [] },
        'Oddanie wycofane.',
      )
    } catch (caught) {
      setWithdraw({ open: true, busy: false, error: apiErrorMessage(caught, WORK_ERRORS) })
    }
  }

  let closedText: string | null = null
  if (!can.open)
    closedText =
      can.reason === 'graded'
        ? 'Praca jest oceniona, więc nie można jej już zmienić.'
        : handed
          ? 'Termin minął; oddanej pracy nie można już zmienić.'
          : `Termin minął ${longDateTime(dueAt)}; oddawanie jest zamknięte.`

  return (
    <>
      <section aria-labelledby="blask-assign-status" className="blask-panel">
        <div className="blask-panel-head flex-wrap gap-y-2">
          <h3 id="blask-assign-status" className="blask-act-panel__title">
            Twoja praca
          </h3>
          <StatusChip status={submission.status} />
        </div>
        <div className="blask-act-panel__body">
          <div ref={statusRef} tabIndex={-1} className="blask-submit-status">
            <dl className="blask-facts">
              <div>
                <dt>Stan</dt>
                <dd className="font-semibold">{STATUS_LABEL[submission.status]}</dd>
              </div>
              <div>
                <dt>Termin</dt>
                <dd>
                  {longDateTime(dueAt)}
                  {submission.status === 'none' && (
                    <span
                      className="blask-left"
                      data-soon={left.soon || undefined}
                      data-past={left.past || undefined}
                    >
                      {left.text}
                    </span>
                  )}
                </dd>
              </div>
              {submission.submittedAt !== null && (
                <div>
                  <dt>Oddano</dt>
                  <dd>
                    {longDateTime(submission.submittedAt)}
                    {submission.late && (
                      <span className="blask-left" data-past>
                        po terminie
                      </span>
                    )}
                  </dd>
                </div>
              )}
            </dl>
            <p role="status" className="blask-submit-flash empty:hidden">
              {flash}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4">
            {handed && !editing && (
              <Handed groupId={course.groupId} activityId={activity.id} submission={submission} />
            )}
            {handed && !editing && can.open && (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFlash('')
                    setEditing(true)
                  }}
                >
                  <PenIcon />
                  Zmień oddaną pracę
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  aria-haspopup="dialog"
                  onClick={() => setWithdraw({ open: true, busy: false, error: null })}
                >
                  <TrashIcon />
                  Wycofaj oddanie
                </Button>
                <span className="text-sm text-blask-graphite">
                  {can.late
                    ? 'Termin minął: zmieniona praca będzie oznaczona jako oddana po terminie.'
                    : `Zmiany możliwe do ${longDateTime(dueAt)}.`}
                </span>
              </div>
            )}
            {can.open && (editing || !handed) && (
              <SubmissionForm
                groupId={course.groupId}
                activityId={activity.id}
                current={editing ? submission : null}
                late={can.late}
                onCancel={editing ? () => setEditing(false) : undefined}
                onSaved={(next) =>
                  changed(
                    next,
                    `${editing ? 'Zapisano zmiany' : 'Oddano pracę'}: ${longDateTime(next.submittedAt!)}${next.late ? ', po terminie' : ''}.`,
                  )
                }
              />
            )}
            {closedText !== null && (
              <p className="text-[0.9375rem] text-blask-graphite">{closedText}</p>
            )}
          </div>
        </div>
      </section>

      {submission.grade !== null && (
        <ActPanel id="blask-assign-grade" title="Ocena i komentarz">
          <ScoreLine points={submission.grade.points} max={activity.maxPoints ?? 0}>
            {submission.grade.feedback !== '' && (
              <blockquote className="blask-feedback">{submission.grade.feedback}</blockquote>
            )}
            <p className="mt-3 text-sm text-blask-graphite">
              Ocenił(a) {submission.grade.gradedBy}, {longDateTime(submission.grade.gradedAt)}
            </p>
          </ScoreLine>
          {submission.grade.rewardedPoints > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <p className="text-[0.9375rem]">
                <span className="font-semibold">
                  +<span className="blask-num">{submission.grade.rewardedPoints}</span>
                </span>{' '}
                w QuestClass: punkty za tę ocenę są w Twojej Kronice.
              </p>
              <LinkButton variant="quiet" size="sm" to={`${outlet.base}/stan`}>
                Mój stan
              </LinkButton>
            </div>
          )}
        </ActPanel>
      )}

      <BlaskConfirmDialog
        open={withdraw.open}
        title="Wycofać oddaną pracę?"
        confirmLabel="Wycofaj oddanie"
        busyLabel="Wycofywanie…"
        busy={withdraw.busy}
        error={withdraw.error}
        onConfirm={() => void confirmWithdraw()}
        onClose={() => setWithdraw((current) => ({ ...current, open: false }))}
      >
        <p>
          Pliki i tekst znikną, a zadanie wróci do stanu „Nie oddano”. Do terminu możesz oddać pracę
          jeszcze raz.
        </p>
      </BlaskConfirmDialog>
    </>
  )
}

/** The work as handed in: its files (downloadable) and its text. */
function Handed({
  groupId,
  activityId,
  submission,
}: {
  groupId: string
  activityId: string
  submission: Submission
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function download(file: SubmissionFile) {
    setBusyId(file.id)
    setError(null)
    try {
      saveBlob(await downloadMyFile(groupId, activityId, file.id), file.name)
    } catch (caught) {
      setError(apiErrorMessage(caught, { 404: 'Tego pliku już nie ma.' }))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {submission.files.length > 0 && (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5" aria-label="Oddane pliki">
          {submission.files.map((file) => (
            <li key={file.id} className="blask-file-row">
              <PaperclipIcon />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="blask-num text-sm text-blask-graphite">{formatSize(file.size)}</span>
              <Button
                variant="quiet"
                size="sm"
                busy={busyId === file.id}
                onClick={() => void download(file)}
              >
                <DownloadIcon />
                <span className="sr-only">Pobierz {file.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {submission.text !== '' && <p className="blask-handed-text">{submission.text}</p>}
      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
    </div>
  )
}

/**
 * Handing in or replacing the work: files (picked or dropped; earlier ones can stay) and a text
 * answer, checked with the contract's rules before they go.
 */
function SubmissionForm({
  groupId,
  activityId,
  current,
  late,
  onCancel,
  onSaved,
}: {
  groupId: string
  activityId: string
  /** The hand-in being replaced; null for the first one. */
  current: Submission | null
  late: boolean
  onCancel?: () => void
  onSaved: (submission: Submission) => void
}) {
  const id = useId()
  const [kept, setKept] = useState<SubmissionFile[]>(current?.files ?? [])
  const [added, setAdded] = useState<File[]>([])
  const [text, setText] = useState(current?.text ?? '')
  const [over, setOver] = useState(false)
  const [errors, setErrors] = useState<Errors<SubmissionField>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function add(list: FileList | null) {
    if (list === null || list.length === 0) return
    // Copied now: the FileList empties when the input is reset right after.
    const names = new Set([...kept, ...added].map((file) => file.name))
    const picked = [...list].filter((file) => !names.has(file.name))
    setAdded((previous) => [...previous, ...picked])
    setErrors((previous) => ({ ...previous, files: undefined, submission: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = checkSubmission({ text, files: added, kept: kept.length })
    setErrors(found)
    if (hasErrors(found)) return
    setSaving(true)
    setError(null)
    try {
      onSaved(
        await submitWork(groupId, activityId, {
          text: text.trim(),
          files: added,
          keepFileIds: kept.map((file) => file.id),
        }),
      )
    } catch (caught) {
      const fields = caught instanceof ApiError ? caught.problem?.errors : undefined
      setError(fields?.Files?.[0] ?? fields?.Text?.[0] ?? apiErrorMessage(caught, WORK_ERRORS))
      setSaving(false)
    }
  }

  const files = [
    ...kept.map((file) => ({
      key: file.id,
      name: file.name,
      size: file.size,
      drop: () => setKept((list) => list.filter((item) => item !== file)),
    })),
    ...added.map((file) => ({
      key: `new-${file.name}`,
      name: file.name,
      size: file.size,
      drop: () => setAdded((list) => list.filter((item) => item !== file)),
    })),
  ]

  return (
    <form
      noValidate
      aria-label={current === null ? 'Oddawanie pracy' : 'Zmiana oddanej pracy'}
      className="grid gap-4"
      onSubmit={(event) => void submit(event)}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
        <p id={`${id}-files`} className="blask-label">
          Pliki
        </p>
        <label
          className="blask-drop"
          data-over={over || undefined}
          onDragOver={(event: DragEvent) => {
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event: DragEvent) => {
            event.preventDefault()
            setOver(false)
            add(event.dataTransfer.files)
          }}
        >
          <input
            type="file"
            multiple
            accept={FILE_ACCEPT}
            className="sr-only"
            aria-labelledby={`${id}-files ${id}-pick`}
            aria-describedby={`${id}-hint`}
            aria-invalid={errors.files !== undefined || undefined}
            onChange={(event) => {
              add(event.target.files)
              event.target.value = ''
            }}
          />
          <FileUpIcon className="size-5 text-blask-cobalt" />
          <span id={`${id}-pick`} className="font-semibold">
            Wybierz pliki
          </span>
          <span className="text-blask-graphite"> albo upuść je tutaj</span>
          <span id={`${id}-hint`} className="blask-drop__hint">
            PDF, dokumenty, arkusze, prezentacje, TXT, CSV, ZIP albo obrazy, do 20 MB każdy,
            najwyżej {SUBMISSION_FILES_MAX}
          </span>
        </label>
        {files.length > 0 && (
          <ul className="mt-1 grid grid-cols-[minmax(0,1fr)] gap-1.5" aria-label="Pliki do oddania">
            {files.map((file) => (
              <li key={file.key} className="blask-file-row">
                <PaperclipIcon />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="blask-num text-sm text-blask-graphite">
                  {formatSize(file.size)}
                </span>
                <button
                  type="button"
                  className="blask-icon-btn size-9"
                  aria-label={`Usuń ${file.name}`}
                  onClick={file.drop}
                >
                  <CloseIcon className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {errors.files !== undefined && <p className="blask-field-error">{errors.files}</p>}
      </div>

      <TextArea
        label="Odpowiedź tekstowa (opcjonalnie)"
        rows={6}
        value={text}
        counter={{ length: text.trim().length, max: SUBMISSION_TEXT_MAX_LENGTH }}
        error={errors.text ?? null}
        onChange={(event) => {
          setText(event.target.value)
          if (errors.submission !== undefined)
            setErrors((previous) => ({ ...previous, submission: undefined }))
        }}
      />

      {errors.submission !== undefined && (
        <BlaskNotice tone="error">{errors.submission}</BlaskNotice>
      )}
      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" busy={saving} busyLabel="Wysyłanie…">
          {current !== null ? 'Zapisz zmiany' : late ? 'Oddaj po terminie' : 'Oddaj pracę'}
        </Button>
        {onCancel !== undefined && (
          <Button variant="quiet" disabled={saving} onClick={onCancel}>
            Anuluj
          </Button>
        )}
        {late && current === null && (
          <span className="text-sm text-blask-graphite">
            Termin minął; praca będzie oznaczona jako oddana po terminie.
          </span>
        )}
      </div>
    </form>
  )
}
