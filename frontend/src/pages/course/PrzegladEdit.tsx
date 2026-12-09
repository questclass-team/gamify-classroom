import { useId, useState, type FormEvent } from 'react'
import {
  ACTIVITY_FILE_EXTENSIONS,
  ACTIVITY_KINDS,
  ACTIVITY_SUMMARY_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  ANNOUNCEMENT_TITLE_MAX_LENGTH,
  COURSE_ABOUT_MAX_LENGTH,
  COURSE_BREAK_LABEL_MAX_LENGTH,
  COURSE_BREAKS_MAX,
  COURSE_CODE_MAX_LENGTH,
  MEETING_PLACE_MAX_LENGTH,
  PAGE_BODY_MAX_LENGTH,
  SECTION_SUMMARY_MAX_LENGTH,
  SECTION_TITLE_MAX_LENGTH,
  createActivity,
  createAnnouncement,
  createFileActivity,
  createSection,
  replaceActivityFile,
  updateActivity,
  updateAnnouncement,
  updateCourseDetails,
  updateSection,
  type ActivityKind,
  type Course,
  type CourseActivity,
  type CourseAnnouncement,
  type CourseSection,
} from '../../api/course'
import { ApiError } from '../../api/client'
import { apiErrorMessage, problemFieldErrors } from '../../api/errorMessage'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { Dialog } from '../../components/blask/Dialog'
import { Checkbox, SelectField, TextArea, TextField } from '../../components/blask/Field'
import { PlusIcon } from '../../components/blask/icons'
import {
  ACTIVITY_FIELDS,
  activityRequest,
  activityToDraft,
  checkAnnouncement,
  checkSection,
  emptyActivityDraft,
  formatSize,
  hasErrors,
  validateActivity,
  validateCourseDetails,
  type ActivityDraft,
  type ActivityField,
  type AnnouncementField,
  type CourseDetailsDraft,
  type CourseDetailsField,
  type Errors,
  type SectionField,
} from './courseForm'
import { AssignmentDialogFields } from './assignment/AssignmentDialogFields'
import { TrashIcon } from './courseIcons'
import { KIND_LABEL } from './courseKinds'

/**
 * The teacher's forms on Przegląd: course details, a section, an activity of any kind and an
 * announcement. Each checks the draft with the contract's rules (courseForm) before sending it and
 * hands the saved object back; the caller puts it into the course. Mount each with a new `key`
 * per opening so the form starts from what is saved.
 */

const SAVE_ERRORS = {
  400: 'Serwer odrzucił zmiany. Sprawdź pola formularza.',
  404: 'Tego elementu już nie ma w kursie. Odśwież stronę.',
}

/**
 * The Polish message of a failed save. `errors.Kind` comes only from a kind the server does not
 * handle yet: zadania and testy before Core ships SCRUM-44 and SCRUM-46.
 */
function saveError(caught: unknown): string {
  if (caught instanceof ApiError && caught.status === 400 && caught.problem?.errors?.Kind)
    return 'Ten rodzaj aktywności nie jest jeszcze obsługiwany przez serwer. Pojawi się w kolejnym sprincie.'
  return apiErrorMessage(caught, SAVE_ERRORS)
}

function DialogFooter({
  saving,
  onCancel,
  label,
}: {
  saving: boolean
  onCancel: () => void
  label: string
}) {
  return (
    <>
      <Button variant="quiet" disabled={saving} onClick={onCancel}>
        Anuluj
      </Button>
      <Button type="submit" variant="primary" busy={saving} busyLabel="Zapisywanie…">
        {label}
      </Button>
    </>
  )
}

/** Runs a save: busy while it lasts, the Polish error on failure, `onDone` with the result. */
function useSave() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /**
   * `onFields` gets the server's field messages of a 400 and returns true when the form shows
   * all of them on its fields; otherwise the general message stays.
   */
  async function run<T>(
    request: () => Promise<T>,
    onDone: (result: T) => void,
    onFields?: (fields: Record<string, string>) => boolean,
  ) {
    setSaving(true)
    setError(null)
    try {
      onDone(await request())
    } catch (caught) {
      const fields = problemFieldErrors(caught)
      const shown = onFields !== undefined && Object.keys(fields).length > 0 && onFields(fields)
      if (!shown) setError(saveError(caught))
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, run }
}

// ---- course details ----

export function CourseDetailsDialog({
  open,
  course,
  onClose,
  onSaved,
}: {
  open: boolean
  course: Course
  onClose: () => void
  onSaved: (course: Course) => void
}) {
  const [draft, setDraft] = useState<CourseDetailsDraft>(() => ({
    about: course.about,
    code: course.code,
    startsOn: course.startsOn ?? '',
    endsOn: course.endsOn ?? '',
    breaks: course.breaks,
  }))
  const [errors, setErrors] = useState<Errors<CourseDetailsField>>({})
  const { saving, error, run } = useSave()
  const breaksId = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateCourseDetails(draft)
    if (!result.valid) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    void run(
      () => updateCourseDetails(course.groupId, result.request),
      (saved) => {
        onSaved(saved)
        onClose()
      },
    )
  }

  const setBreak = (index: number, change: Partial<CourseDetailsDraft['breaks'][number]>) =>
    setDraft((current) => ({
      ...current,
      breaks: current.breaks.map((item, i) => (i === index ? { ...item, ...change } : item)),
    }))

  return (
    <Dialog
      open={open}
      wide
      busy={saving}
      onClose={onClose}
      onSubmit={submit}
      title="Szczegóły kursu"
      description="Opis i kod widzą wszyscy w nagłówku kursu; daty semestru i przerwy układają Harmonogram."
      footer={<DialogFooter saving={saving} onCancel={onClose} label="Zapisz szczegóły" />}
    >
      <div className="grid gap-5">
        <TextArea
          label="Opis kursu"
          rows={5}
          value={draft.about}
          data-autofocus
          counter={{ length: draft.about.trim().length, max: COURSE_ABOUT_MAX_LENGTH }}
          error={errors.about ?? null}
          onChange={(event) => setDraft({ ...draft, about: event.target.value })}
        />
        <TextField
          label="Kod kursu"
          hint="Tak, jak podaje go wydział, na przykład 06-IO-26Z."
          value={draft.code}
          counter={{ length: draft.code.trim().length, max: COURSE_CODE_MAX_LENGTH }}
          error={errors.code ?? null}
          onChange={(event) => setDraft({ ...draft, code: event.target.value })}
        />
        <fieldset className="grid gap-3">
          <legend className="blask-label mb-2">Semestr</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Początek"
              type="date"
              value={draft.startsOn}
              onChange={(event) => setDraft({ ...draft, startsOn: event.target.value })}
            />
            <TextField
              label="Koniec"
              type="date"
              value={draft.endsOn}
              onChange={(event) => setDraft({ ...draft, endsOn: event.target.value })}
            />
          </div>
          {errors.term !== undefined && <p className="blask-field-error">{errors.term}</p>}
        </fieldset>
        <fieldset className="grid gap-3" aria-describedby={`${breaksId}-hint`}>
          <legend className="blask-label mb-1">Przerwy</legend>
          <p id={`${breaksId}-hint`} className="blask-hint -mt-1">
            Tygodnie w całości w przerwie Harmonogram pokazuje bez numeru.
          </p>
          {draft.breaks.map((item, index) => (
            <div
              key={index}
              className="grid items-end gap-3 rounded-[14px] bg-blask-mist p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]"
            >
              <TextField
                label="Od"
                type="date"
                value={item.startsOn}
                onChange={(event) => setBreak(index, { startsOn: event.target.value })}
              />
              <TextField
                label="Do"
                type="date"
                value={item.endsOn}
                onChange={(event) => setBreak(index, { endsOn: event.target.value })}
              />
              <TextField
                label="Nazwa"
                placeholder="Przerwa świąteczna"
                value={item.label}
                maxLength={COURSE_BREAK_LABEL_MAX_LENGTH}
                onChange={(event) => setBreak(index, { label: event.target.value })}
              />
              <button
                type="button"
                className="blask-icon-btn hover:text-blask-raspberry"
                aria-label={`Usuń przerwę ${index + 1}`}
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    breaks: current.breaks.filter((_, i) => i !== index),
                  }))
                }
              >
                <TrashIcon />
              </button>
            </div>
          ))}
          {errors.breaks !== undefined && <p className="blask-field-error">{errors.breaks}</p>}
          {draft.breaks.length < COURSE_BREAKS_MAX && (
            <div>
              <Button
                variant="quiet"
                size="sm"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    breaks: [...current.breaks, { startsOn: '', endsOn: '', label: '' }],
                  }))
                }
              >
                <PlusIcon />
                Dodaj przerwę
              </Button>
            </div>
          )}
        </fieldset>
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>
    </Dialog>
  )
}

// ---- sections ----

export function SectionDialog({
  open,
  groupId,
  section,
  onClose,
  onSaved,
}: {
  open: boolean
  groupId: string
  /** null adds a section at the end. */
  section: CourseSection | null
  onClose: () => void
  onSaved: (section: CourseSection, created: boolean) => void
}) {
  const [title, setTitle] = useState(section?.title ?? '')
  const [summary, setSummary] = useState(section?.summary ?? '')
  const [errors, setErrors] = useState<Errors<SectionField>>({})
  const { saving, error, run } = useSave()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = { title: title.trim(), summary: summary.trim() }
    const found = checkSection(request, false)
    setErrors(found)
    if (hasErrors(found)) return
    void run(
      () =>
        section === null
          ? createSection(groupId, request)
          : updateSection(groupId, section.id, request),
      (saved) => {
        onSaved(saved, section === null)
        onClose()
      },
    )
  }

  return (
    <Dialog
      open={open}
      busy={saving}
      onClose={onClose}
      onSubmit={submit}
      title={section === null ? 'Nowa sekcja' : 'Edytuj sekcję'}
      footer={
        <DialogFooter
          saving={saving}
          onCancel={onClose}
          label={section === null ? 'Dodaj sekcję' : 'Zapisz sekcję'}
        />
      }
    >
      <div className="grid gap-4">
        <TextField
          label="Nazwa sekcji"
          placeholder="Na przykład: Projekt zespołowy"
          value={title}
          data-autofocus
          counter={{ length: title.trim().length, max: SECTION_TITLE_MAX_LENGTH }}
          error={errors.title ?? null}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextArea
          label="Opis (opcjonalnie)"
          rows={3}
          value={summary}
          counter={{ length: summary.trim().length, max: SECTION_SUMMARY_MAX_LENGTH }}
          error={errors.summary ?? null}
          onChange={(event) => setSummary(event.target.value)}
        />
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>
    </Dialog>
  )
}

// ---- activities ----

export type ActivityTarget =
  { kind: 'new'; sectionId: string } | { kind: 'edit'; activity: CourseActivity }

const FILE_ACCEPT = ACTIVITY_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')

export function ActivityDialog({
  open,
  groupId,
  target,
  sections,
  onClose,
  onSaved,
}: {
  open: boolean
  groupId: string
  target: ActivityTarget
  sections: CourseSection[]
  onClose: () => void
  onSaved: (activity: CourseActivity, created: boolean) => void
}) {
  const editing = target.kind === 'edit' ? target.activity : null
  const [draft, setDraft] = useState<ActivityDraft>(() =>
    editing !== null ? activityToDraft(editing) : emptyActivityDraft('page'),
  )
  const [sectionId, setSectionId] = useState(
    editing !== null ? editing.sectionId : target.kind === 'new' ? target.sectionId : '',
  )
  const [errors, setErrors] = useState<Errors<ActivityField>>({})
  const { saving, error, run } = useSave()
  const set = (change: Partial<ActivityDraft>) => setDraft((current) => ({ ...current, ...change }))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateActivity(draft, editing === null)
    if (!result.valid) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    const { values } = result
    const { kind, hidden, file } = draft
    void run(
      async () => {
        if (editing === null) {
          return kind === 'file'
            ? createFileActivity(groupId, sectionId, {
                file: file!,
                title: values.title!,
                summary: values.summary ?? '',
                hidden,
              })
            : createActivity(groupId, sectionId, activityRequest(kind, values, hidden))
        }
        const saved = await updateActivity(groupId, editing.id, {
          ...values,
          hidden,
          ...(sectionId !== editing.sectionId && { sectionId }),
        })
        return file !== null ? replaceActivityFile(groupId, editing.id, file) : saved
      },
      (saved) => {
        onSaved(saved, editing === null)
        onClose()
      },
      (fields) => {
        setErrors(fields)
        return Object.keys(fields).every((key) =>
          (ACTIVITY_FIELDS as readonly string[]).includes(key),
        )
      },
    )
  }

  const kind = draft.kind
  return (
    <Dialog
      open={open}
      wide
      busy={saving}
      onClose={onClose}
      onSubmit={submit}
      title={editing === null ? 'Nowa aktywność' : `Edytuj: ${KIND_LABEL[kind].toLowerCase()}`}
      footer={
        <DialogFooter
          saving={saving}
          onCancel={onClose}
          label={editing === null ? 'Dodaj aktywność' : 'Zapisz aktywność'}
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {editing === null && (
          <SelectField
            label="Rodzaj"
            value={kind}
            onChange={(event) => {
              set({ kind: event.target.value as ActivityKind })
              setErrors({})
            }}
          >
            {ACTIVITY_KINDS.map((item) => (
              <option key={item} value={item}>
                {KIND_LABEL[item]}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          label="Sekcja"
          hint={editing !== null ? 'Inna sekcja przenosi aktywność na jej koniec.' : undefined}
          value={sectionId}
          className={editing !== null ? 'sm:col-span-2' : ''}
          onChange={(event) => setSectionId(event.target.value)}
        >
          {sections.map((section) => (
            <option key={section.id} value={section.id}>
              {section.title}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Tytuł"
          className="sm:col-span-2"
          value={draft.title}
          data-autofocus
          counter={{ length: draft.title.trim().length, max: ACTIVITY_TITLE_MAX_LENGTH }}
          error={errors.title ?? null}
          onChange={(event) => set({ title: event.target.value })}
        />
        <TextArea
          label="Krótki opis (opcjonalnie)"
          hint="Widać go pod tytułem na liście aktywności."
          rows={2}
          className="sm:col-span-2"
          value={draft.summary}
          counter={{ length: draft.summary.trim().length, max: ACTIVITY_SUMMARY_MAX_LENGTH }}
          error={errors.summary ?? null}
          onChange={(event) => set({ summary: event.target.value })}
        />

        {kind === 'page' && (
          <TextArea
            label="Treść strony"
            hint="Zwykły tekst; pusta linia zaczyna nowy akapit."
            rows={10}
            className="sm:col-span-2"
            value={draft.body}
            counter={{ length: draft.body.trim().length, max: PAGE_BODY_MAX_LENGTH }}
            error={errors.body ?? null}
            onChange={(event) => set({ body: event.target.value })}
          />
        )}
        {kind === 'link' && (
          <TextField
            label="Adres strony"
            type="url"
            inputMode="url"
            placeholder="https://"
            className="sm:col-span-2"
            value={draft.url}
            error={errors.url ?? null}
            onChange={(event) => set({ url: event.target.value })}
          />
        )}
        {kind === 'file' && (
          <FileField
            current={editing?.file ?? null}
            file={draft.file}
            error={errors.file ?? null}
            onChange={(file) => set({ file })}
          />
        )}
        {kind === 'meeting' && (
          <>
            <TextField
              label="Początek"
              type="datetime-local"
              value={draft.startsAt}
              error={errors.startsAt ?? null}
              onChange={(event) => set({ startsAt: event.target.value })}
            />
            <TextField
              label="Koniec (opcjonalnie)"
              type="datetime-local"
              value={draft.endsAt}
              error={errors.endsAt ?? null}
              onChange={(event) => set({ endsAt: event.target.value })}
            />
            <TextField
              label="Miejsce"
              placeholder="Sala 2.41"
              value={draft.place}
              counter={{ length: draft.place.trim().length, max: MEETING_PLACE_MAX_LENGTH }}
              error={errors.place ?? null}
              onChange={(event) => set({ place: event.target.value })}
            />
            <TextField
              label="Link do spotkania online (opcjonalnie)"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={draft.url}
              error={errors.url ?? null}
              onChange={(event) => set({ url: event.target.value })}
            />
          </>
        )}
        {kind === 'assignment' && (
          <AssignmentDialogFields draft={draft} errors={errors} set={set} />
        )}

        {kind === 'quiz' && (
          <p className="blask-hint sm:col-span-2">
            {editing === null
              ? 'Pytania, terminy i limity ustawisz na stronie testu: otworzy się po dodaniu.'
              : 'Pytania, terminy i limity zmienisz na stronie testu, przyciskiem Edytuj test.'}
          </p>
        )}

        <Checkbox
          className="sm:col-span-2"
          label="Ukryj przed studentami"
          description="Ukrytą aktywność widzisz tylko Ty; studenci nie dostają jej wcale."
          checked={draft.hidden}
          onChange={(event) => set({ hidden: event.target.checked })}
        />
        {error !== null && (
          <div className="sm:col-span-2">
            <BlaskNotice tone="error">{error}</BlaskNotice>
          </div>
        )}
      </div>
    </Dialog>
  )
}

function FileField({
  current,
  file,
  error,
  onChange,
}: {
  current: CourseActivity['file']
  file: File | null
  error: string | null
  onChange: (file: File | null) => void
}) {
  const id = useId()
  return (
    <div className="blask-field sm:col-span-2">
      <label htmlFor={id} className="blask-label">
        {current === null ? 'Plik' : 'Zamień plik (opcjonalnie)'}
      </label>
      {current !== null && (
        <p className="blask-hint">
          Teraz: <span className="font-medium text-blask-ink">{current.name}</span>,{' '}
          <span className="blask-num">{formatSize(current.size)}</span>
        </p>
      )}
      <input
        id={id}
        type="file"
        accept={FILE_ACCEPT}
        className="blask-file-input"
        aria-invalid={error !== null || undefined}
        aria-describedby={`${id}-hint${error !== null ? ` ${id}-error` : ''}`}
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      <p id={`${id}-hint`} className="blask-hint">
        {file !== null
          ? `Wybrano: ${file.name}, ${formatSize(file.size)}.`
          : 'PDF, dokumenty, arkusze, prezentacje (także OpenDocument), TXT, CSV, ZIP albo obraz, do 20 MB.'}
      </p>
      {error !== null && (
        <p id={`${id}-error`} className="blask-field-error">
          {error}
        </p>
      )}
    </div>
  )
}

// ---- announcements ----

/** Writing or editing an announcement in place, inside the Ogłoszenia card. */
export function AnnouncementForm({
  groupId,
  announcement,
  onDone,
}: {
  groupId: string
  /** null writes a new one. */
  announcement: CourseAnnouncement | null
  onDone: (saved: CourseAnnouncement | null) => void
}) {
  const [title, setTitle] = useState(announcement?.title ?? '')
  const [body, setBody] = useState(announcement?.body ?? '')
  const [errors, setErrors] = useState<Errors<AnnouncementField>>({})
  const { saving, error, run } = useSave()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = { title: title.trim(), body: body.trim() }
    const found = checkAnnouncement(request, false)
    setErrors(found)
    if (hasErrors(found)) {
      event.currentTarget
        .querySelector<HTMLElement>(found.title !== undefined ? 'input' : 'textarea')
        ?.focus()
      return
    }
    void run(
      () =>
        announcement === null
          ? createAnnouncement(groupId, request)
          : updateAnnouncement(groupId, announcement.id, request),
      onDone,
    )
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={announcement === null ? 'Nowe ogłoszenie' : 'Edycja ogłoszenia'}
      className="blask-edit-form mt-4 grid gap-3 rounded-[16px] p-4"
    >
      <TextField
        label="Tytuł"
        value={title}
        autoFocus
        counter={{ length: title.trim().length, max: ANNOUNCEMENT_TITLE_MAX_LENGTH }}
        error={errors.title ?? null}
        onChange={(event) => setTitle(event.target.value)}
      />
      <TextArea
        label="Treść"
        rows={4}
        value={body}
        counter={{ length: body.trim().length, max: ANNOUNCEMENT_BODY_MAX_LENGTH }}
        error={errors.body ?? null}
        onChange={(event) => setBody(event.target.value)}
      />
      {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" busy={saving} busyLabel="Zapisywanie…">
          {announcement === null ? 'Opublikuj' : 'Zapisz'}
        </Button>
        <Button variant="quiet" size="sm" disabled={saving} onClick={() => onDone(null)}>
          Anuluj
        </Button>
      </div>
    </form>
  )
}
