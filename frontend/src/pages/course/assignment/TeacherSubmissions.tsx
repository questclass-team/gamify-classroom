import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  FEEDBACK_MAX_LENGTH,
  downloadSubmissionFile,
  fetchSubmissions,
  gradeSubmission,
  type SubmissionRow,
} from '../../../api/assignments'
import type { Course, CourseActivity } from '../../../api/course'
import { ApiError } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { Dialog } from '../../../components/blask/Dialog'
import { SelectField, TextArea, TextField } from '../../../components/blask/Field'
import { LoadingState, Skeleton } from '../../../components/blask/States'
import { useShell } from '../../../layout/shellContext'
import { longDateTime } from '../courseDates'
import { hasErrors, type Errors } from '../courseForm'
import { putActivity, useCourseOutlet } from '../courseState'
import type { OpenWorkState } from '../grades/openWork'
import { MoodleSummary, type MoodleRow } from '../moodle/MoodleParts'
import {
  checkGrade,
  gradeText,
  parsePoints,
  rowDate,
  spanText,
  tally,
  submittedText,
  timeRemaining,
  type GradeField,
} from './assignmentRules'
import { FileLinks } from './FileLinks'

type Filter = 'all' | 'pending' | 'graded' | 'missing'

const FILTERS: readonly [Filter, string][] = [
  ['all', 'Wszystkie'],
  ['pending', 'Wymaga oceny'],
  ['graded', 'Ocenione'],
  ['missing', 'Nieprzesłane'],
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

/**
 * The teacher's side of an assignment in the Moodle look: "Podsumowanie ocen", the grading
 * table of every student and the grading dialog (read the work, download its files, grade it).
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
      <LoadingState label="Ładowanie przesłanych zadań…" className="grid gap-3">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </LoadingState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać przesłanych zadań.">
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
  const tableRef = useRef<HTMLElement>(null)
  const [now] = useState(() => Date.now())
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

  let left = '–'
  if (activity.dueAt !== null) {
    const ms = Date.parse(activity.dueAt) - now
    left = ms >= 0 ? spanText(ms) : `Termin minął ${spanText(ms)} temu`
  }
  const summary: MoodleRow[] = [
    { label: 'Ukryte przed studentami', value: activity.hidden ? 'Tak' : 'Nie' },
    { label: 'Uczestnicy', value: <span className="blask-num">{counts.students}</span> },
    {
      label: 'Przesłane',
      value: (
        <>
          <span className="blask-num">{counts.submitted}</span>
          {counts.late > 0 && (
            <span className="text-blask-graphite">
              {' '}
              (po terminie: <span className="blask-num">{counts.late}</span>)
            </span>
          )}
        </>
      ),
    },
    { label: 'Wymaga oceny', value: <span className="blask-num">{counts.pending}</span> },
    {
      label: 'Termin oddania',
      value: activity.dueAt === null ? '–' : longDateTime(activity.dueAt),
    },
    { label: 'Pozostały czas', value: left },
  ]
  if (average !== null)
    summary.push({
      label: 'Średnia ocen',
      value: <span className="blask-num">{gradeText(Math.round(average * 100) / 100, max)}</span>,
    })

  return (
    <>
      <section aria-labelledby="blask-asg-summary-title" className="blask-asg-part">
        <h2 id="blask-asg-summary-title" className="blask-mdl-h2">
          Podsumowanie ocen
        </h2>
        <MoodleSummary rows={summary} />
        <div className="blask-asg-actions blask-asg-actions--center">
          <Button
            variant="outline"
            onClick={() => {
              const table = tableRef.current
              if (table === null) return
              table.scrollIntoView({ behavior: 'smooth', block: 'start' })
              table.focus({ preventScroll: true })
            }}
          >
            Wyświetl wszystkie przesłane zadania
          </Button>
          {oldestPending !== undefined && (
            <Button
              variant="primary"
              aria-haspopup="dialog"
              onClick={() => openRow(oldestPending.studentId)}
            >
              Oceń
            </Button>
          )}
        </div>
      </section>

      <section
        ref={tableRef}
        tabIndex={-1}
        aria-labelledby="blask-asg-table-title"
        className="blask-asg-part blask-asg-grading"
      >
        <h2 id="blask-asg-table-title" className="blask-mdl-h2">
          Przesłane zadania
        </h2>
        <div className="blask-asg-toolbar">
          <SelectField
            label="Filtr"
            className="blask-asg-toolbar__filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
          >
            {FILTERS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Szukaj"
            type="search"
            placeholder="Imię, nazwisko lub login"
            autoComplete="off"
            className="blask-asg-toolbar__search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {shown.length > 0 ? (
          <div className="blask-asg-table-wrap">
            <table className="blask-asg-table" aria-labelledby="blask-asg-table-title">
              <thead>
                <tr>
                  <th scope="col">Imię i nazwisko</th>
                  <th scope="col">Status</th>
                  <th scope="col">Ocena</th>
                  <th scope="col">Ostatnio modyfikowane</th>
                  <th scope="col">Pliki</th>
                  <th scope="col">Komentarz</th>
                  <th scope="col">
                    <span className="sr-only">Akcje</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <GradingRow
                    key={row.studentId}
                    course={course}
                    activity={activity}
                    row={row}
                    onGrade={() => openRow(row.studentId)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="blask-asg-empty">
            {query.trim() !== ''
              ? `Nikt nie pasuje do „${query.trim()}”.`
              : rows.length === 0
                ? 'W grupie nie ma jeszcze studentów.'
                : 'Brak zadań w tym filtrze.'}
          </p>
        )}
      </section>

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
    </>
  )
}

/** One student in the grading table; the cells carry their column name for the phone layout. */
function GradingRow({
  course,
  activity,
  row,
  onGrade,
}: {
  course: Course
  activity: CourseActivity
  row: SubmissionRow
  onGrade: () => void
}) {
  const late =
    row.submittedAt !== null && row.late && activity.dueAt !== null
      ? timeRemaining(activity.dueAt, row.submittedAt, 0).text
      : null
  return (
    <tr>
      <th scope="row">
        <span className="block font-semibold text-blask-ink">{row.studentName}</span>
        <span className="block text-xs font-normal text-blask-graphite">{row.studentLogin}</span>
      </th>
      <td data-label="Status">
        <span
          className="blask-asg-cell"
          data-tone={row.submittedAt === null ? undefined : row.late ? 'late' : 'ok'}
        >
          {row.submittedAt === null ? 'Nie przesłano' : submittedText(row)}
        </span>
        {row.status === 'graded' && (
          <span className="blask-asg-cell" data-tone="ok">
            Ocenione
          </span>
        )}
        {late !== null && <span className="block text-xs text-blask-raspberry">{late}</span>}
      </td>
      <td data-label="Ocena" className="blask-num whitespace-nowrap">
        {row.grade === null ? '–' : gradeText(row.grade.points, activity.maxPoints ?? 0)}
      </td>
      <td data-label="Ostatnio modyfikowane">
        {row.submittedAt === null ? '–' : rowDate(row.submittedAt)}
      </td>
      <td data-label="Pliki">
        {row.files.length === 0 ? (
          '–'
        ) : (
          <FileLinks
            files={row.files}
            fetchFile={(file) =>
              downloadSubmissionFile(course.groupId, activity.id, row.studentId, file.id)
            }
          />
        )}
      </td>
      <td data-label="Komentarz">
        {row.grade === null || row.grade.feedback === '' ? (
          '–'
        ) : (
          <span className="blask-asg-clip">{row.grade.feedback}</span>
        )}
      </td>
      <td className="blask-asg-table__action">
        <Button variant="primary" size="sm" aria-haspopup="dialog" onClick={onGrade}>
          Oceń
          <span className="sr-only">: {row.studentName}</span>
        </Button>
      </td>
    </tr>
  )
}

/** One student's work and the grade form, in the kit's dialog, worded like Moodle's. */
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
  const quick =
    max <= 10 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max]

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

  const work: MoodleRow[] = [
    {
      label: 'Status',
      value: (
        <span
          className="blask-asg-cell"
          data-tone={row.submittedAt === null ? undefined : row.late ? 'late' : 'ok'}
        >
          {submittedText(row)}
        </span>
      ),
    },
  ]
  if (row.submittedAt !== null) {
    work.push({ label: 'Ostatnio modyfikowane', value: longDateTime(row.submittedAt) })
    if (row.late && activity.dueAt !== null)
      work.push({
        label: 'Pozostały czas',
        value: (
          <span className="blask-asg-cell" data-tone="late">
            {timeRemaining(activity.dueAt, row.submittedAt, 0).text}
          </span>
        ),
      })
  } else if (activity.dueAt !== null)
    work.push({ label: 'Termin oddania', value: longDateTime(activity.dueAt) })
  if (row.files.length > 0)
    work.push({
      label: 'Przesłane pliki',
      value: (
        <FileLinks
          files={row.files}
          fetchFile={(file) =>
            downloadSubmissionFile(course.groupId, activity.id, row.studentId, file.id)
          }
        />
      ),
    })
  if (row.text !== '')
    work.push({ label: 'Tekst online', value: <p className="blask-asg-text">{row.text}</p> })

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
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
            Zapisz zmiany
          </Button>
        </>
      }
    >
      <div className="blask-asg-dialog">
        <section aria-labelledby="blask-asg-work" className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <h3 id="blask-asg-work" className="blask-asg-h3">
            Przesłane zadanie
          </h3>
          <MoodleSummary rows={work} />
          {row.submittedAt === null && (
            <p className="text-sm text-blask-graphite">
              Ocenę możesz wystawić i bez przesłanego zadania.
            </p>
          )}
        </section>

        <section aria-labelledby="blask-asg-grade" className="blask-asg-dialog__grade">
          <h3 id="blask-asg-grade" className="blask-asg-h3">
            Ocena
          </h3>
          {row.grade !== null && (
            <p className="text-sm text-blask-graphite">
              Bieżąca ocena w dzienniku ocen:{' '}
              <span className="blask-num font-semibold text-blask-ink">
                {gradeText(row.grade.points, max)}
              </span>{' '}
              ({row.grade.gradedBy}, {longDateTime(row.grade.gradedAt)})
            </p>
          )}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <TextField
              label={`Ocena (z ${max})`}
              inputMode="numeric"
              autoComplete="off"
              data-autofocus
              className="w-36"
              value={points}
              error={errors.points ?? null}
              onChange={(event) => {
                setPoints(event.target.value)
                setErrors((current) => ({ ...current, points: undefined }))
              }}
            />
            <div role="group" aria-label="Szybki wybór oceny" className="blask-asg-quick">
              {quick.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={parsePoints(points) === value}
                  className="blask-num"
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
            label="Komentarz zwrotny"
            rows={5}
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
