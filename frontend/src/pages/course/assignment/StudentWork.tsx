import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react'
import { Link } from 'react-router'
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
import { Button } from '../../../components/blask/Button'
import { TextArea } from '../../../components/blask/Field'
import { CloseIcon } from '../../../components/blask/icons'
import { LoadingState, Skeleton } from '../../../components/blask/States'
import { longDateTime } from '../courseDates'
import { formatSize, hasErrors, type Errors } from '../courseForm'
import { FileUpIcon, PaperclipIcon } from '../courseIcons'
import { putActivity, useCourseOutlet } from '../courseState'
import { MoodleBox, MoodleSummary, type MoodleRow } from '../moodle/MoodleParts'
import {
  checkSubmission,
  gradeText,
  submitWindow,
  submittedText,
  timeRemaining,
  type SubmissionField,
} from './assignmentRules'
import { FileLinks } from './FileLinks'

const FILE_ACCEPT = ACTIVITY_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')

const WORK_ERRORS = {
  400: 'Serwer nie przyjął pracy. Sprawdź pliki i tekst.',
  404: 'Tego zadania już nie ma w kursie. Odśwież stronę.',
  409: 'Tej pracy nie można już zmienić: termin minął albo jest już oceniona. Odśwież stronę.',
}

/**
 * The student's side of an assignment, as Moodle's "Status przesłanego zadania": the summary
 * table, "Dodaj zadanie" / "Edytuj zadanie" opening the form in place, and once graded the
 * "Informacja zwrotna" table.
 */
export function StudentWork({ course, activity }: { course: Course; activity: CourseActivity }) {
  const load = useCallback(
    (signal: AbortSignal) => fetchMySubmission(course.groupId, activity.id, signal),
    [course.groupId, activity.id],
  )
  const { state, reload, update } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie Twojej pracy…" className="grid gap-3">
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-40 w-full" />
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
  const actionsRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const [editing, setEditing] = useState(false)
  const [flash, setFlash] = useState('')
  const [withdraw, setWithdraw] = useState({
    open: false,
    busy: false,
    error: null as string | null,
  })

  const handed = submission.submittedAt !== null
  const graded = submission.grade !== null
  const can = submitWindow(activity, submission.status, now)

  /** The new state here and in the course (Kurs shows the status too); focus goes to the table. */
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
    requestAnimationFrame(() => statusRef.current?.focus())
  }

  function cancelEditing() {
    setEditing(false)
    requestAnimationFrame(() => actionsRef.current?.querySelector('button')?.focus())
  }

  async function confirmWithdraw() {
    setWithdraw((current) => ({ ...current, busy: true, error: null }))
    try {
      await withdrawWork(course.groupId, activity.id)
      setWithdraw({ open: false, busy: false, error: null })
      changed(
        { ...submission, status: 'none', submittedAt: null, late: false, text: '', files: [] },
        'Przesłane zadanie zostało usunięte.',
      )
    } catch (caught) {
      setWithdraw({ open: true, busy: false, error: apiErrorMessage(caught, WORK_ERRORS) })
    }
  }

  const remaining =
    activity.dueAt === null ? null : timeRemaining(activity.dueAt, submission.submittedAt, now)
  const rows: MoodleRow[] = [
    {
      label: 'Status przesłanego zadania',
      value: (
        <span
          className="blask-asg-cell"
          data-tone={handed ? (submission.late ? 'late' : 'ok') : undefined}
        >
          {submittedText(submission)}
        </span>
      ),
    },
    {
      label: 'Stan oceniania',
      value: (
        <span className="blask-asg-cell" data-tone={graded ? 'ok' : undefined}>
          {graded ? 'Ocenione' : 'Nie ocenione'}
        </span>
      ),
    },
  ]
  if (remaining !== null)
    rows.push({
      label: 'Pozostały czas',
      value: (
        <span className="blask-asg-cell" data-tone={remaining.late && !graded ? 'late' : undefined}>
          {remaining.text}
        </span>
      ),
    })
  rows.push({
    label: 'Ostatnio modyfikowane',
    value: handed ? longDateTime(submission.submittedAt!) : '–',
  })
  if (submission.files.length > 0)
    rows.push({
      label: 'Przesłane pliki',
      value: (
        <FileLinks
          files={submission.files}
          fetchFile={(file) => downloadMyFile(course.groupId, activity.id, file.id)}
        />
      ),
    })
  if (submission.text !== '')
    rows.push({ label: 'Tekst', value: <p className="blask-asg-text">{submission.text}</p> })

  let note: string | null = null
  if (!can.open)
    note =
      can.reason === 'graded'
        ? 'Zadanie jest ocenione, więc nie można go już zmienić.'
        : handed
          ? 'Termin minął; przesłanego zadania nie można już zmienić.'
          : 'Termin minął; oddawanie zadań jest zamknięte.'
  else if (can.late)
    note = handed
      ? 'Termin minął: zmienione zadanie zostanie oznaczone jako przesłane po terminie.'
      : 'Termin minął: zadanie zostanie oznaczone jako przesłane po terminie.'
  else if (handed) note = 'Możesz jeszcze wprowadzać zmiany w przesłanym zadaniu.'

  return (
    <>
      <section aria-labelledby="blask-asg-status-title" className="blask-asg-part">
        <h2 id="blask-asg-status-title" className="blask-mdl-h2">
          Status przesłanego zadania
        </h2>
        {editing ? (
          <SubmissionForm
            groupId={course.groupId}
            activityId={activity.id}
            current={handed ? submission : null}
            late={can.open && can.late}
            onCancel={cancelEditing}
            onSaved={(next) =>
              changed(
                next,
                `${handed ? 'Zapisano zmiany' : 'Przesłano zadanie'}: ${longDateTime(next.submittedAt!)}${next.late ? ', po terminie' : ''}.`,
              )
            }
          />
        ) : (
          <>
            <div ref={statusRef} tabIndex={-1} className="blask-asg-status">
              <MoodleSummary rows={rows} />
            </div>
            <p role="status" className="blask-asg-flash empty:hidden">
              {flash}
            </p>
            {can.open && (
              <div ref={actionsRef} className="blask-asg-actions">
                <Button
                  variant="primary"
                  onClick={() => {
                    setFlash('')
                    setEditing(true)
                  }}
                >
                  {handed ? 'Edytuj zadanie' : 'Dodaj zadanie'}
                </Button>
                {handed && (
                  <Button
                    variant="outline"
                    aria-haspopup="dialog"
                    onClick={() => setWithdraw({ open: true, busy: false, error: null })}
                  >
                    Usuń przesłane zadanie
                  </Button>
                )}
              </div>
            )}
            {note !== null && <p className="blask-asg-note">{note}</p>}
          </>
        )}
      </section>

      {submission.grade !== null && (
        <section aria-labelledby="blask-asg-feedback-title" className="blask-asg-part">
          <h2 id="blask-asg-feedback-title" className="blask-mdl-h2">
            Informacja zwrotna
          </h2>
          <MoodleSummary
            rows={[
              {
                label: 'Ocena',
                value: (
                  <span className="blask-num">
                    {gradeText(submission.grade.points, activity.maxPoints ?? 0)}
                  </span>
                ),
              },
              { label: 'Ocenione dnia', value: longDateTime(submission.grade.gradedAt) },
              { label: 'Ocenione przez', value: submission.grade.gradedBy },
              ...(submission.grade.feedback !== ''
                ? [
                    {
                      label: 'Komentarz',
                      value: (
                        <MoodleBox tone="feedback" className="blask-asg-comment">
                          {submission.grade.feedback}
                        </MoodleBox>
                      ),
                    },
                  ]
                : []),
              ...(submission.grade.rewardedPoints > 0
                ? [
                    {
                      label: 'QuestClass',
                      value: (
                        <>
                          +<span className="blask-num">{submission.grade.rewardedPoints}</span> pkt:
                          punkty za tę ocenę są w Twojej Kronice.{' '}
                          <Link to={`${outlet.base}/stan`} className="blask-mdl-link">
                            Mój stan
                          </Link>
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </section>
      )}

      <BlaskConfirmDialog
        open={withdraw.open}
        title="Usunąć przesłane zadanie?"
        confirmLabel="Usuń przesłane zadanie"
        busyLabel="Usuwanie…"
        busy={withdraw.busy}
        error={withdraw.error}
        onConfirm={() => void confirmWithdraw()}
        onClose={() => setWithdraw((current) => ({ ...current, open: false }))}
      >
        <p>
          Pliki i tekst znikną, a zadanie wróci do stanu „Nie przesłano jeszcze żadnej pracy”. Do
          terminu możesz przesłać je jeszcze raz.
        </p>
      </BlaskConfirmDialog>
    </>
  )
}

/**
 * Adding or editing the submission in place, as Moodle's form: "Przesyłanie plików" (picked or
 * dropped; earlier files can stay) and "Tekst online", checked with the contract's rules.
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
  onCancel: () => void
  onSaved: (submission: Submission) => void
}) {
  const id = useId()
  const headRef = useRef<HTMLHeadingElement>(null)
  const [kept, setKept] = useState<SubmissionFile[]>(current?.files ?? [])
  const [added, setAdded] = useState<File[]>([])
  const [text, setText] = useState(current?.text ?? '')
  const [over, setOver] = useState(false)
  const [errors, setErrors] = useState<Errors<SubmissionField>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The form replaces the button that opened it; focus follows.
  useEffect(() => {
    headRef.current?.focus()
  }, [])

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
      aria-labelledby={`${id}-title`}
      className="blask-asg-form"
      onSubmit={(event) => void submit(event)}
    >
      <h3 id={`${id}-title`} ref={headRef} tabIndex={-1} className="blask-asg-h3">
        {current === null ? 'Dodaj zadanie' : 'Edytuj zadanie'}
      </h3>
      {late && (
        <MoodleBox tone="info" className="text-[0.9375rem]">
          Termin minął: zadanie zostanie oznaczone jako przesłane po terminie.
        </MoodleBox>
      )}

      <div className="blask-asg-field">
        <p id={`${id}-files`} className="blask-asg-label">
          Przesyłanie plików
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p id={`${id}-hint`} className="text-sm text-blask-graphite">
            Maksymalna liczba plików: {SUBMISSION_FILES_MAX}, do 20 MB każdy. PDF, dokumenty,
            arkusze, prezentacje, TXT, CSV, ZIP albo obrazy.
          </p>
          <div
            className="blask-asg-picker"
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
            {files.length > 0 && (
              <ul className="blask-asg-picked" aria-label="Pliki do przesłania">
                {files.map((file) => (
                  <li key={file.key}>
                    <PaperclipIcon className="size-4 flex-none text-blask-graphite" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="blask-num text-sm text-blask-graphite">
                      {formatSize(file.size)}
                    </span>
                    <button
                      type="button"
                      className="blask-icon-btn size-8"
                      aria-label={`Usuń ${file.name}`}
                      onClick={file.drop}
                    >
                      <CloseIcon className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className="blask-asg-drop">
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
              <span id={`${id}-pick`} className="font-semibold text-blask-cobalt">
                Wybierz pliki
              </span>
              <span className="text-blask-graphite">
                albo przeciągnij i upuść je tutaj, aby je dodać.
              </span>
            </label>
          </div>
          {errors.files !== undefined && <p className="blask-field-error">{errors.files}</p>}
        </div>
      </div>

      <TextArea
        label="Tekst online"
        rows={8}
        className="blask-asg-field"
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

      <div className="blask-asg-actions">
        <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
          Zapisz zmiany
        </Button>
        <Button variant="outline" disabled={saving} onClick={onCancel}>
          Anuluj
        </Button>
      </div>
    </form>
  )
}
