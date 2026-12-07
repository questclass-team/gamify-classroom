import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  deleteActivity,
  downloadActivityFile,
  updateActivity,
  type Course,
  type CourseActivity,
  type CourseSection,
} from '../../api/course'
import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { EyeIcon, EyeOffIcon, PenIcon } from '../../components/blask/icons'
import { useShell } from '../../layout/shellContext'
import { formatSize } from './courseForm'
import { longDateTime } from './courseDates'
import { CalendarPlusIcon, ChevronSideIcon, TrashIcon } from './courseIcons'
import { KIND_ICON } from './courseKinds'
import { CourseGate, Missing } from './CourseParts'
import { saveBlob } from './saveBlob'
import {
  activityHref,
  dropActivity,
  findActivity,
  putActivity,
  useCourseOutlet,
  type CourseOutlet,
} from './courseState'
import { ActivityDialog } from './PrzegladEdit'
import { MoodleBox, MoodleCrumbs, MoodleDates, MoodleTitle } from './moodle/MoodleParts'
import { MoodleMenu } from './moodle/MoodleMenu'
import { AssignmentView } from './assignment/AssignmentView'
import { StudentQuiz } from './quiz/StudentQuiz'
import { TeacherQuiz } from './quiz/TeacherQuiz'

/** `…/groups/:groupId/aktywnosc/:activityId`: one activity of the course, any kind. */
export function ActivityPage() {
  const outlet = useCourseOutlet()
  const { activityId = '' } = useParams()
  return (
    <CourseGate outlet={outlet} label="Ładowanie aktywności…">
      {(course) => {
        const found = findActivity(course, activityId)
        return found === null ? (
          <Missing title="Nie ma takiej aktywności" to={outlet.base} label="Powrót do kursu">
            <p>
              Ta aktywność mogła zostać usunięta albo ukryta przez prowadzącego. Wszystko, co jest w
              kursie, znajdziesz na stronie kursu.
            </p>
          </Missing>
        ) : (
          <Activity
            key={found.activity.id}
            course={course}
            outlet={outlet}
            section={found.section}
            activity={found.activity}
          />
        )
      }}
    </CourseGate>
  )
}

// ---- kinds ----

/** The activity's description, above what the kind shows. */
function Intro({ text }: { text: string }) {
  return text === '' ? null : <p className="blask-mdl-intro">{text}</p>
}

/** Plain text in paragraphs: a blank line starts a new one, single breaks stay. */
function PageView({ activity }: { activity: CourseActivity }) {
  const paragraphs = (activity.body ?? '').split(/\n\s*\n/).filter((part) => part.trim() !== '')
  return (
    <>
      <Intro text={activity.summary} />
      {paragraphs.length === 0 ? (
        <p className="text-blask-graphite">Ta strona jest jeszcze pusta.</p>
      ) : (
        <div className="blask-doc blask-mdl-doc">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph.trim()}
            </p>
          ))}
        </div>
      )}
      <p className="blask-mdl-modified">Ostatnia modyfikacja: {longDateTime(activity.updatedAt)}</p>
    </>
  )
}

function LinkView({ activity }: { activity: CourseActivity }) {
  return (
    <>
      <Intro text={activity.summary} />
      <MoodleBox tone="info" className="blask-mdl-open">
        Kliknij{' '}
        <a
          href={activity.url ?? ''}
          target="_blank"
          rel="noreferrer noopener"
          className="blask-mdl-link"
        >
          {activity.title}
          <span className="sr-only"> (w nowej karcie)</span>
        </a>
        , aby otworzyć zasób.
      </MoodleBox>
    </>
  )
}

function FileView({ groupId, activity }: { groupId: string; activity: CourseActivity }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = activity.file
  if (file === null) return <Intro text={activity.summary} />

  async function download() {
    if (file === null || busy) return
    setBusy(true)
    setError(null)
    try {
      saveBlob(await downloadActivityFile(groupId, activity.id), file.name)
    } catch (caught) {
      setError(apiErrorMessage(caught, { 404: 'Tego pliku już nie ma w kursie.' }))
    } finally {
      setBusy(false)
    }
  }

  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : null
  return (
    <>
      <Intro text={activity.summary} />
      <MoodleBox tone="info" className="blask-mdl-open">
        Kliknij{' '}
        <button
          type="button"
          aria-busy={busy || undefined}
          onClick={() => void download()}
          className="blask-mdl-link blask-mdl-linkbtn"
        >
          {file.name}
        </button>
        , aby pobrać plik.
        {busy && (
          <span role="status" className="ml-2 font-normal text-blask-graphite">
            Pobieranie…
          </span>
        )}
      </MoodleBox>
      <p className="blask-mdl-modified">
        {formatSize(file.size)}
        {extension !== null && ` · ${extension}`} · Dodano {longDateTime(activity.updatedAt)}
      </p>
      {error !== null && (
        <BlaskNotice tone="error" className="mt-3">
          {error}
        </BlaskNotice>
      )}
    </>
  )
}

/** "20261204T091500Z" for an iCalendar UTC time. */
function icsStamp(iso: string) {
  return `${new Date(iso).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`
}

/** iCalendar text: escape backslashes, commas, semicolons and line breaks. */
function icsText(text: string) {
  return text.replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n')
}

function MeetingView({ course, activity }: { course: Course; activity: CourseActivity }) {
  const [now] = useState(() => Date.now())
  if (activity.startsAt === null) return <Intro text={activity.summary} />
  const start = activity.startsAt
  const end = activity.endsAt
  const past = Date.parse(end ?? start) < now

  function addToCalendar() {
    const finish = end ?? new Date(Date.parse(start) + 90 * 60_000).toISOString()
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//QuestClass//Kurs//PL',
      'BEGIN:VEVENT',
      `UID:${activity.id}@questclass`,
      `DTSTAMP:${icsStamp(new Date().toISOString())}`,
      `DTSTART:${icsStamp(start)}`,
      `DTEND:${icsStamp(finish)}`,
      `SUMMARY:${icsText(activity.title)}`,
      activity.place ? `LOCATION:${icsText(activity.place)}` : '',
      `DESCRIPTION:${icsText(course.name)}`,
      activity.url ? `URL:${activity.url}` : '',
      'END:VEVENT',
      'END:VCALENDAR',
    ].filter((line) => line !== '')
    saveBlob(
      new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }),
      'spotkanie.ics',
    )
  }

  return (
    <>
      <MoodleBox>
        <MoodleDates
          items={[
            { label: 'Początek', value: longDateTime(start) },
            ...(end !== null ? [{ label: 'Koniec', value: longDateTime(end) }] : []),
            ...(activity.place ? [{ label: 'Miejsce', value: activity.place }] : []),
            ...(activity.url !== null
              ? [
                  {
                    label: 'Pokój online',
                    value: (
                      <a
                        href={activity.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="blask-mdl-link"
                      >
                        Dołącz do spotkania
                        <span className="sr-only"> (w nowej karcie)</span>
                      </a>
                    ),
                  },
                ]
              : []),
          ]}
        />
        {activity.summary !== '' && (
          <p className="blask-mdl-box__text whitespace-pre-line">{activity.summary}</p>
        )}
      </MoodleBox>
      {past ? (
        <p className="blask-mdl-modified">To spotkanie już się odbyło.</p>
      ) : (
        <Button variant="outline" size="sm" className="mt-4" onClick={addToCalendar}>
          <CalendarPlusIcon />
          Dodaj do kalendarza (.ics)
        </Button>
      )}
    </>
  )
}

/** What the kind needs; a new kind adds its view here. */
function ActivityBody({ course, activity }: { course: Course; activity: CourseActivity }) {
  switch (activity.kind) {
    case 'page':
      return <PageView activity={activity} />
    case 'link':
      return <LinkView activity={activity} />
    case 'file':
      return <FileView groupId={course.groupId} activity={activity} />
    case 'meeting':
      return <MeetingView course={course} activity={activity} />
    // Assignments and quizzes show their description in their own top box.
    case 'assignment':
      return <AssignmentView course={course} activity={activity} />
    case 'quiz':
      return course.canEdit ? (
        <TeacherQuiz groupId={course.groupId} activity={activity} />
      ) : (
        <StudentQuiz activity={activity} />
      )
  }
}

// ---- the page ----

/**
 * An activity inside the course, as a Moodle activity page: the breadcrumb (group / section /
 * activity), the kind's outline icon and the title, what the kind needs, and at the bottom the
 * previous and next activity in course order. The teacher's ⋮ Edytuj menu sits at the top right
 * (settings, hide or show, delete).
 */
function Activity({
  course,
  outlet,
  section,
  activity,
}: {
  course: Course
  outlet: CourseOutlet
  section: CourseSection
  activity: CourseActivity
}) {
  const { notify } = useShell()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState({ open: false, key: 0 })
  const [removing, setRemoving] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [hiding, setHiding] = useState(false)
  const { base } = outlet
  const Icon = KIND_ICON[activity.kind]

  useEffect(() => {
    const previous = document.title
    document.title = `${activity.title}: ${course.name}`
    return () => {
      document.title = previous
    }
  }, [activity.title, course.name])

  const order = course.sections.flatMap((item) => item.activities)
  const at = order.findIndex((item) => item.id === activity.id)
  const previous = order[at - 1]
  const next = order[at + 1]

  function toggleHidden() {
    if (hiding) return
    setHiding(true)
    updateActivity(course.groupId, activity.id, { hidden: !activity.hidden })
      .then((saved) => {
        outlet.update((current) => putActivity(current, saved))
        notify(
          `${saved.title}: ${saved.hidden ? 'ukryte przed studentami' : 'widoczne dla studentów'}.`,
        )
      })
      .catch((error: unknown) =>
        notify(`Nie udało się zmienić widoczności. ${apiErrorMessage(error)}`),
      )
      .finally(() => setHiding(false))
  }

  async function remove() {
    setRemoveBusy(true)
    setRemoveError(null)
    try {
      await deleteActivity(course.groupId, activity.id)
      navigate(`${base}#sekcja-${section.id}`)
      outlet.update((current) => dropActivity(current, activity.id))
      notify(`Usunięto „${activity.title}”.`)
    } catch (error) {
      setRemoveError(apiErrorMessage(error, { 404: 'Tego już nie ma w kursie. Odśwież stronę.' }))
      setRemoveBusy(false)
    }
  }

  return (
    <section aria-labelledby="blask-act-title" className="blask-act">
      <div className="blask-act-main">
        <MoodleCrumbs
          items={[
            { label: course.name, to: base },
            { label: section.title, to: `${base}#sekcja-${section.id}` },
            { label: activity.title },
          ]}
        />
        <MoodleTitle
          id="blask-act-title"
          icon={<Icon className="size-full" />}
          actions={
            course.canEdit ? (
              <MoodleMenu
                label={`Edytuj: ${activity.title}`}
                text="Edytuj"
                items={[
                  {
                    label: 'Edytuj ustawienia',
                    icon: <PenIcon />,
                    dialog: true,
                    onSelect: () => setDialog((current) => ({ open: true, key: current.key + 1 })),
                  },
                  {
                    label: activity.hidden ? 'Pokaż studentom' : 'Ukryj przed studentami',
                    icon: activity.hidden ? <EyeIcon /> : <EyeOffIcon />,
                    onSelect: toggleHidden,
                  },
                  {
                    label: 'Usuń',
                    icon: <TrashIcon />,
                    dialog: true,
                    danger: true,
                    onSelect: () => {
                      setRemoveError(null)
                      setRemoving(true)
                    },
                  },
                ]}
              />
            ) : undefined
          }
        >
          {activity.title}
        </MoodleTitle>
        {activity.hidden && (
          <p className="mb-4">
            <span className="blask-mdl-badge">
              <EyeOffIcon className="size-3" />
              Ukryte przed studentami
            </span>
          </p>
        )}

        <div className="blask-mdl-act-body">
          <ActivityBody course={course} activity={activity} />
        </div>

        {(previous !== undefined || next !== undefined) && (
          <nav aria-label="Poprzednia i następna aktywność" className="blask-mdl-actnav">
            {previous !== undefined ? (
              <Link
                to={activityHref(base, previous.id)}
                rel="prev"
                className="blask-mdl-actnav__link"
              >
                <ChevronSideIcon side="left" className="size-4" />
                <span>
                  <span className="sr-only">Poprzednia aktywność: </span>
                  {previous.title}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next !== undefined && (
              <Link
                to={activityHref(base, next.id)}
                rel="next"
                className="blask-mdl-actnav__link blask-mdl-actnav__link--next"
              >
                <span>
                  <span className="sr-only">Następna aktywność: </span>
                  {next.title}
                </span>
                <ChevronSideIcon side="right" className="size-4" />
              </Link>
            )}
          </nav>
        )}
      </div>

      {course.canEdit && (
        <>
          <ActivityDialog
            key={dialog.key}
            open={dialog.open}
            groupId={course.groupId}
            target={{ kind: 'edit', activity }}
            sections={course.sections}
            onClose={() => setDialog((current) => ({ ...current, open: false }))}
            onSaved={(saved) => {
              outlet.update((current) => putActivity(current, saved))
              notify(`Zapisano „${saved.title}”.`)
            }}
          />
          <BlaskConfirmDialog
            open={removing}
            title="Usunąć aktywność?"
            confirmLabel="Usuń aktywność"
            busyLabel="Usuwanie…"
            busy={removeBusy}
            error={removeError}
            onConfirm={() => void remove()}
            onClose={() => setRemoving(false)}
          >
            <p>
              „{activity.title}” zniknie z kursu
              {activity.kind === 'file' ? ' razem z plikiem' : ''}
              {activity.kind === 'assignment'
                ? ' razem z oddanymi pracami i ocenami'
                : activity.kind === 'quiz'
                  ? ' razem z podejściami studentów'
                  : ''}
              . Tego nie da się cofnąć.
            </p>
          </BlaskConfirmDialog>
        </>
      )}
    </section>
  )
}
