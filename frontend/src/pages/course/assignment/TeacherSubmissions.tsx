import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  FEEDBACK_MAX_LENGTH,
  downloadSubmissionFile,
  fetchSubmissions,
  gradeSubmission,
  type SubmissionFile,
  type SubmissionRow,
} from '../../../api/assignments'
import type { Course, CourseActivity } from '../../../api/course'
import { ApiError } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { Dialog } from '../../../components/blask/Dialog'
import { TextArea, TextField } from '../../../components/blask/Field'
import { ChevronIcon } from '../../../components/blask/icons'
import { LoadingState, Skeleton } from '../../../components/blask/States'
import { plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { longDateTime, meetingWhen } from '../courseDates'
import { formatSize, hasErrors, type Errors } from '../courseForm'
import { DownloadIcon, PaperclipIcon } from '../courseIcons'
import { putActivity, useCourseOutlet } from '../courseState'
import type { OpenWorkState } from '../grades/openWork'
import { saveBlob } from '../saveBlob'
import {
  checkGrade,
  lateBy,
  parsePoints,
  tally,
  type GradeField,
  type SubmissionTally,
} from './assignmentRules'
import { StatusChip } from './AssignmentStatus'

type Filter = 'all' | 'pending' | 'graded' | 'missing'

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'Wszyscy' },
  { id: 'pending', label: 'Do oceny' },
  { id: 'graded', label: 'Ocenione' },
  { id: 'missing', label: 'Bez oddania' },
]

/** Waiting for a grade first (oldest hand-in first), then missing work, then graded. */
function rank(row: SubmissionRow): number {
  if (row.status === 'submitted' || row.status === 'late') return 0
  return row.status === 'none' ? 1 : 2
}

function matches(row: SubmissionRow, filter: Filter, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase('pl')
  if (
    needle !== '' &&
    !row.studentName.toLocaleLowerCase('pl').includes(needle) &&
    !row.studentLogin.toLocaleLowerCase('pl').includes(needle)
  )
    return false
  if (filter === 'pending') return rank(row) === 0
  if (filter === 'graded') return row.status === 'graded'
  if (filter === 'missing') return row.status === 'none'
  return true
}

const FILTER_COUNT: Record<Filter, keyof SubmissionTally> = {
  all: 'students',
  pending: 'pending',
  graded: 'graded',
  missing: 'missing',
}

/**
 * The teacher's side of an assignment (the lab's TeacherSubmissions): how many handed in and are
 * graded, every student's status, and a dialog to read the work, download its files and grade it.
 */
export function TeacherSubmissions({
  course,
  activity,
}: {
  course: Course
  activity: CourseActivity
}) {
  const load = useCallback(
    (signal: AbortSignal) => fetchSubmissions(course.groupId, activity.id, signal),
    [course.groupId, activity.id],
  )
  const { state, reload, update } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie oddanych prac…">
        <div className="blask-panel grid gap-3 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </LoadingState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać oddanych prac.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return (
    <Submissions
      course={course}
      activity={activity}
      rows={state.data}
      onSaved={(row) =>
        update((rows) => rows.map((item) => (item.studentId === row.studentId ? row : item)))
      }
    />
  )
}

function Submissions({
  course,
  activity,
  rows,
  onSaved,
}: {
  course: Course
  activity: CourseActivity
  rows: SubmissionRow[]
  onSaved: (row: SubmissionRow) => void
}) {
  const outlet = useCourseOutlet()
  const { notify } = useShell()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  // Opened from a gradebook cell: that student's work in the dialog, once (not after a reload).
  const fromGradebook = (location.state as OpenWorkState | null)?.gradeStudentId
  const [dialog, setDialog] = useState(() =>
    rows.some((row) => row.studentId === fromGradebook)
      ? { open: true, studentId: fromGradebook!, key: 1 }
      : { open: false, studentId: '', key: 0 },
  )
  useEffect(() => {
    if (fromGradebook !== undefined) navigate(location.pathname, { replace: true, state: null })
  }, [fromGradebook, navigate, location.pathname])
  const max = activity.maxPoints ?? 0
  const counts = tally(rows)
  const graded = rows.flatMap((row) => (row.grade === null ? [] : [row.grade.points]))
  const average = graded.length > 0 ? graded.reduce((a, b) => a + b, 0) / graded.length : null
  const shown = rows
    .filter((row) => matches(row, filter, query))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (rank(a) === 0 ? a.submittedAt!.localeCompare(b.submittedAt!) : 0) ||
        a.studentName.localeCompare(b.studentName, 'pl'),
    )
  const oldestPending = rows
    .filter((row) => rank(row) === 0)
    .sort((a, b) => a.submittedAt!.localeCompare(b.submittedAt!))[0]
  const open = rows.find((row) => row.studentId === dialog.studentId)

  const openRow = (studentId: string) =>
    setDialog((current) => ({ open: true, studentId, key: current.key + 1 }))

  return (
    <section aria-labelledby="blask-subs-title" className="blask-subs blask-panel">
      <div className="blask-panel-head flex-wrap gap-y-2">
        <h3 id="blask-subs-title" className="blask-act-panel__title">
          Oddane prace
        </h3>
        {oldestPending !== undefined && (
          <Button
            variant="primary"
            size="sm"
            aria-haspopup="dialog"
            onClick={() => openRow(oldestPending.studentId)}
          >
            Oceń najstarszą pracę
          </Button>
        )}
      </div>

      <div className="grid gap-2 px-4 pt-4 sm:px-6">
        <p className="text-sm">
          Oddało <span className="blask-num font-semibold">{counts.submitted}</span> z{' '}
          <span className="blask-num">{counts.students}</span>{' '}
          {plural(counts.students, 'studenta', 'studentów', 'studentów')}
          {counts.late > 0 && (
            <>
              {' '}
              (<span className="blask-num">{counts.late}</span> po terminie)
            </>
          )}
          , ocenione: <span className="blask-num font-semibold">{counts.graded}</span>
          {counts.pending > 0 && (
            <>
              , czeka na ocenę: <span className="blask-num font-semibold">{counts.pending}</span>
            </>
          )}
          .
        </p>
        <span
          role="progressbar"
          aria-label="Oddane prace"
          aria-valuemin={0}
          aria-valuemax={counts.students}
          aria-valuenow={counts.submitted}
          className="blask-bar"
          style={
            {
              '--blask-bar': `${counts.students > 0 ? (counts.submitted / counts.students) * 100 : 0}%`,
            } as CSSProperties
          }
        >
          <span className="blask-bar__fill" />
        </span>
        {average !== null && (
          <p className="text-sm text-blask-graphite">
            Średnia z ocenionych:{' '}
            <span className="blask-num font-semibold text-blask-ink">
              {(Math.round(average * 10) / 10).toLocaleString('pl-PL')}
            </span>{' '}
            / {max} pkt
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 px-4 py-4 sm:px-6">
        <div role="radiogroup" aria-label="Pokaż" className="flex flex-1 flex-wrap gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={filter === item.id}
              onClick={() => setFilter(item.id)}
              className="blask-pill"
            >
              {item.label}
              <span className="blask-num text-sm">{counts[FILTER_COUNT[item.id]]}</span>
            </button>
          ))}
        </div>
        <TextField
          label="Szukaj studenta"
          labelHidden
          type="search"
          placeholder="Szukaj studenta"
          autoComplete="off"
          className="w-full sm:w-64"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {shown.length > 0 ? (
        <ul className="border-t border-blask-line">
          {shown.map((row) => (
            <li key={row.studentId} className="border-t border-blask-line first:border-t-0">
              <button
                type="button"
                aria-haspopup="dialog"
                className="blask-sub-row"
                onClick={() => openRow(row.studentId)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{row.studentName}</span>
                  <span className="blask-sub-row__sub truncate text-sm text-blask-graphite">
                    {row.submittedAt !== null
                      ? `${row.late ? 'po terminie, ' : ''}oddane ${meetingWhen(row.submittedAt, null)}`
                      : 'nic nie oddano'}
                  </span>
                </span>
                <span className="blask-sub-row__chip">
                  <StatusChip status={row.status} />
                </span>
                <span className="blask-sub-row__when text-sm text-blask-graphite">
                  {row.submittedAt !== null ? meetingWhen(row.submittedAt, null) : '–'}
                  {row.late && row.submittedAt !== null && activity.dueAt !== null && (
                    <span className="block text-xs font-semibold text-blask-raspberry">
                      {lateBy(row.submittedAt, activity.dueAt)}
                    </span>
                  )}
                </span>
                <span className="blask-num flex items-center justify-end gap-2 text-right">
                  {row.grade !== null ? (
                    <span>
                      <span className="font-semibold">{row.grade.points}</span>
                      <span className="text-blask-graphite"> / {max}</span>
                    </span>
                  ) : (
                    <span className="text-sm text-blask-graphite">
                      {rank(row) === 0 ? 'do oceny' : '–'}
                    </span>
                  )}
                  <ChevronIcon className="size-4 -rotate-90 text-blask-graphite" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-blask-line px-5 py-10 text-center text-blask-graphite">
          {query.trim() !== ''
            ? `Nikt nie pasuje do „${query.trim()}”.`
            : rows.length === 0
              ? 'W grupie nie ma jeszcze studentów.'
              : 'Nikogo w tym widoku.'}
        </p>
      )}

      {open !== undefined && (
        <GradeDialog
          key={dialog.key}
          open={dialog.open}
          course={course}
          activity={activity}
          row={open}
          onClose={() => setDialog((current) => ({ ...current, open: false }))}
          onSaved={(row) => {
            onSaved(row)
            const next = rows.map((item) => (item.studentId === row.studentId ? row : item))
            const nextCounts = tally(next)
            outlet.update((current) =>
              putActivity(current, {
                ...activity,
                submissionCounts: {
                  students: nextCounts.students,
                  submitted: nextCounts.submitted,
                  graded: nextCounts.graded,
                },
              }),
            )
            notify(`Zapisano ocenę: ${row.studentName}, ${row.grade?.points ?? 0}/${max} pkt.`)
          }}
        />
      )}
    </section>
  )
}

/** One student's work and the grade form, in the kit's dialog. */
function GradeDialog({
  open,
  course,
  activity,
  row,
  onClose,
  onSaved,
}: {
  open: boolean
  course: Course
  activity: CourseActivity
  row: SubmissionRow
  onClose: () => void
  onSaved: (row: SubmissionRow) => void
}) {
  const max = activity.maxPoints ?? 0
  const [points, setPoints] = useState(row.grade === null ? '' : String(row.grade.points))
  const [feedback, setFeedback] = useState(row.grade?.feedback ?? '')
  const [errors, setErrors] = useState<Errors<GradeField>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyFile, setBusyFile] = useState<string | null>(null)
  const quick =
    max <= 10 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max]

  async function download(file: SubmissionFile) {
    setBusyFile(file.id)
    setError(null)
    try {
      saveBlob(
        await downloadSubmissionFile(course.groupId, activity.id, row.studentId, file.id),
        file.name,
      )
    } catch (caught) {
      setError(apiErrorMessage(caught, { 404: 'Tego pliku już nie ma.' }))
    } finally {
      setBusyFile(null)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = { points: parsePoints(points), feedback: feedback.trim() }
    const found = checkGrade(request, max)
    setErrors(found)
    if (hasErrors(found)) {
      event.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setSaving(true)
    setError(null)
    try {
      onSaved(await gradeSubmission(course.groupId, activity.id, row.studentId, request))
      onClose()
    } catch (caught) {
      const fields = caught instanceof ApiError ? caught.problem?.errors : undefined
      if (fields?.Points !== undefined || fields?.Feedback !== undefined)
        setErrors({ points: fields.Points?.[0], feedback: fields.Feedback?.[0] })
      else
        setError(
          apiErrorMessage(caught, {
            404: 'Tego studenta albo zadania już nie ma w kursie. Odśwież stronę.',
          }),
        )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      wide
      busy={saving}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      title={row.studentName}
      description={activity.title}
      footer={
        <>
          <Button variant="quiet" disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
            {row.grade === null ? 'Zapisz ocenę' : 'Zapisz zmiany'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section aria-labelledby="blask-sub-work" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h3 id="blask-sub-work" className="blask-label">
            Praca
          </h3>
          {row.submittedAt !== null ? (
            <>
              <p className="flex flex-wrap items-center gap-2 text-sm">
                Oddane {longDateTime(row.submittedAt)}
                {row.late && activity.dueAt !== null && (
                  <span className="blask-chip blask-chip-overdue">
                    {lateBy(row.submittedAt, activity.dueAt)}
                  </span>
                )}
              </p>
              {row.files.length > 0 && (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5" aria-label="Pliki studenta">
                  {row.files.map((file) => (
                    <li key={file.id} className="blask-file-row">
                      <PaperclipIcon />
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <span className="blask-num text-sm text-blask-graphite">
                        {formatSize(file.size)}
                      </span>
                      <Button
                        variant="quiet"
                        size="sm"
                        busy={busyFile === file.id}
                        onClick={() => void download(file)}
                      >
                        <DownloadIcon />
                        Pobierz
                        <span className="sr-only">: {file.name}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {row.text !== '' && (
                <figure className="grid gap-1">
                  <figcaption className="text-xs text-blask-graphite">Tekst od studenta</figcaption>
                  <blockquote className="blask-handed-text">{row.text}</blockquote>
                </figure>
              )}
            </>
          ) : (
            <p className="text-sm text-blask-graphite">
              Nic nie oddano
              {activity.dueAt !== null && `; termin: ${longDateTime(activity.dueAt)}`}. Ocenę możesz
              wystawić i bez oddanej pracy.
            </p>
          )}
        </section>

        <section
          aria-labelledby="blask-sub-grade"
          className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-blask-line pt-5"
        >
          <h3 id="blask-sub-grade" className="blask-label">
            Ocena
          </h3>
          {row.grade !== null && (
            <p className="text-sm text-blask-graphite">
              Teraz{' '}
              <span className="blask-num font-semibold text-blask-ink">{row.grade.points}</span>/
              {max} pkt, wystawił(a) {row.grade.gradedBy}, {longDateTime(row.grade.gradedAt)}.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <TextField
              label={`Punkty (0–${max})`}
              inputMode="numeric"
              autoComplete="off"
              data-autofocus
              className="w-32"
              value={points}
              error={errors.points ?? null}
              onChange={(event) => {
                setPoints(event.target.value)
                setErrors((current) => ({ ...current, points: undefined }))
              }}
            />
            <div
              role="group"
              aria-label="Szybki wybór punktów"
              className="flex flex-wrap gap-1 pb-1"
            >
              {quick.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={parsePoints(points) === value}
                  className="blask-pill blask-num"
                  onClick={() => {
                    setPoints(String(value))
                    setErrors((current) => ({ ...current, points: undefined }))
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <TextArea
            label="Komentarz dla studenta (opcjonalnie)"
            rows={4}
            value={feedback}
            counter={{ length: feedback.trim().length, max: FEEDBACK_MAX_LENGTH }}
            error={errors.feedback ?? null}
            onChange={(event) => setFeedback(event.target.value)}
          />
          <p className="blask-hint">
            Punkty trafią do QuestClass jako nagroda „Zadanie: {activity.title}”: student zobaczy je
            w Kronice. Podwyższenie oceny dosyła różnicę, obniżenie niczego nie odbiera.
          </p>
          {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
        </section>
      </div>
    </Dialog>
  )
}
