import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import {
  downloadActivityFile,
  type Course,
  type CourseActivity,
  type CourseSection,
} from '../../api/course'
import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { groupTone } from '../../components/blask/groupTone'
import { EyeOffIcon, PenIcon } from '../../components/blask/icons'
import { useShell } from '../../layout/shellContext'
import { useScrollTo } from '../../lib/lenis'
import { formatSize } from './courseForm'
import { dateTile, longDateTime, meetingWhen, timeLabel } from './courseDates'
import {
  CalendarPlusIcon,
  DownloadIcon,
  ExternalIcon,
  LinkIcon,
  MapPinIcon,
  VideoIcon,
} from './courseIcons'
import { KIND_LABEL } from './courseKinds'
import { ActPanel, CourseGate, KindTile, Missing } from './CourseParts'
import { saveBlob } from './saveBlob'
import { findActivity, putActivity, useCourseOutlet, type CourseOutlet } from './courseState'
import { ActivityDialog } from './PrzegladEdit'
import { AssignmentFacts, AssignmentView } from './assignment/AssignmentView'
import { QuizSideFacts } from './quiz/QuizParts'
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
          <Missing title="Nie ma takiej aktywności" to={outlet.base} label="Przegląd kursu">
            <p>
              Ta aktywność mogła zostać usunięta albo ukryta przez prowadzącego. Wszystko, co jest w
              kursie, znajdziesz w przeglądzie.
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

/** Plain text in paragraphs: a blank line starts a new one, single breaks stay. */
function PageView({ body }: { body: string }) {
  const paragraphs = body.split(/\n\s*\n/).filter((part) => part.trim() !== '')
  return (
    <article className="blask-panel blask-page-doc">
      {paragraphs.length === 0 ? (
        <p className="text-blask-graphite">Ta strona jest jeszcze pusta.</p>
      ) : (
        <div className="blask-doc">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph.trim()}
            </p>
          ))}
        </div>
      )}
    </article>
  )
}

function LinkView({ activity }: { activity: CourseActivity }) {
  const url = activity.url ?? ''
  let site = url
  try {
    site = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    // A link saved before validation: show it as it is.
  }
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" className="blask-panel blask-link-card">
      <span className="blask-link-card__icon" aria-hidden="true">
        <LinkIcon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-blask-graphite">{site}</span>
        <span className="mt-0.5 block text-lg leading-snug font-semibold">{activity.title}</span>
        {activity.summary !== '' && (
          <span className="mt-2 block max-w-[65ch] text-[0.9375rem] text-blask-graphite">
            {activity.summary}
          </span>
        )}
        <span className="blask-link-card__open">
          Otwórz stronę
          <ExternalIcon />
          <span className="sr-only"> (w nowej karcie)</span>
        </span>
      </span>
    </a>
  )
}

function FileView({ groupId, activity }: { groupId: string; activity: CourseActivity }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = activity.file
  if (file === null) return null

  async function download() {
    if (file === null) return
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

  return (
    <ActPanel id="blask-file" title="Plik">
      <dl className="blask-facts">
        <div>
          <dt>Nazwa</dt>
          <dd className="break-all">{file.name}</dd>
        </div>
        <div>
          <dt>Rozmiar</dt>
          <dd className="blask-num">{formatSize(file.size)}</dd>
        </div>
        <div>
          <dt>Dodano</dt>
          <dd>{longDateTime(activity.updatedAt)}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-col items-start gap-3">
        <Button
          variant="primary"
          busy={busy}
          busyLabel="Pobieranie…"
          onClick={() => void download()}
        >
          <DownloadIcon />
          Pobierz plik
          <span className="sr-only">: {file.name}</span>
        </Button>
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>
    </ActPanel>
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
  if (activity.startsAt === null) return null
  const start = activity.startsAt
  const end = activity.endsAt
  const past = Date.parse(end ?? start) < now
  const sameDay = end !== null && new Date(end).toDateString() === new Date(start).toDateString()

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
    <ActPanel
      id="blask-meeting"
      title={past ? 'Spotkanie odbyło się' : 'Kiedy i gdzie'}
      action={
        past ? undefined : (
          <Button variant="outline" size="sm" onClick={addToCalendar}>
            <CalendarPlusIcon />
            Dodaj do kalendarza
          </Button>
        )
      }
    >
      <ul className="blask-meet-facts">
        <li>
          <CalendarPlusIcon />
          <span>
            <span className="sr-only">Kiedy: </span>
            {longDateTime(start)}
            {end !== null && (sameDay ? `–${timeLabel(end)}` : ` – ${longDateTime(end)}`)}
          </span>
        </li>
        {activity.place && (
          <li>
            <MapPinIcon />
            <span>
              <span className="sr-only">Gdzie: </span>
              {activity.place}
            </span>
          </li>
        )}
        {activity.url !== null && !past && (
          <li>
            <VideoIcon />
            <a
              href={activity.url}
              target="_blank"
              rel="noreferrer noopener"
              className="blask-doc-link"
            >
              Dołącz online
              <span className="sr-only"> (w nowej karcie)</span>
            </a>
          </li>
        )}
      </ul>
      {activity.summary !== '' && (
        <p className="mt-5 max-w-[70ch] text-[0.9375rem] whitespace-pre-line">{activity.summary}</p>
      )}
    </ActPanel>
  )
}

/** What the kind needs; a new kind adds its view here. */
function ActivityBody({ course, activity }: { course: Course; activity: CourseActivity }) {
  switch (activity.kind) {
    case 'page':
      return <PageView body={activity.body ?? ''} />
    case 'link':
      return <LinkView activity={activity} />
    case 'file':
      return <FileView groupId={course.groupId} activity={activity} />
    case 'meeting':
      return <MeetingView course={course} activity={activity} />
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
 * An activity inside the course (ported from the lab's activity page): the path back, the kind
 * and the title, the summary, what the kind needs, and on wide screens a side column with the
 * details. The teacher can edit it here too.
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
  const scrollTo = useScrollTo()
  const rootRef = useRef<HTMLElement>(null)
  const [dialog, setDialog] = useState({ open: false, key: 0 })

  // The group's tabs share one scroll position: an activity opened from far down starts at its top.
  useEffect(() => {
    const root = rootRef.current
    if (root !== null && root.getBoundingClientRect().top < 0) scrollTo(root, -96)
  }, [scrollTo])

  useEffect(() => {
    const previous = document.title
    document.title = `${activity.title}: ${course.name}`
    return () => {
      document.title = previous
    }
  }, [activity.title, course.name])

  // Links and pages describe themselves in their body; files and meetings get the summary above.
  const summary =
    activity.summary !== '' && activity.kind !== 'link' && activity.kind !== 'meeting'
      ? activity.summary
      : null
  const added = longDateTime(activity.createdAt)

  return (
    <section
      ref={rootRef}
      aria-labelledby="blask-act-title"
      className="blask-act"
      style={{ '--blask-tone': groupTone(course.groupId).mid } as CSSProperties}
    >
      <div className="blask-act-main">
        <header>
          <nav aria-label="Ścieżka w kursie" className="blask-crumbs">
            <ol>
              <li>
                <Link to={outlet.base}>Przegląd</Link>
              </li>
              <li>
                <Link to={`${outlet.base}#sekcja-${section.id}`}>{section.title}</Link>
              </li>
              <li>
                <span aria-current="page">{activity.title}</span>
              </li>
            </ol>
          </nav>
          <div className="blask-act-title-row">
            <KindTile kind={activity.kind} />
            <h2 id="blask-act-title" className="blask-act-title">
              {activity.title}
            </h2>
          </div>
          <div className="blask-act-meta">
            <span className="blask-chip blask-chip-line">{KIND_LABEL[activity.kind]}</span>
            {activity.kind === 'meeting' && activity.startsAt !== null && (
              <span className="blask-chip blask-chip-light blask-num">
                {meetingWhen(activity.startsAt, activity.endsAt)}
              </span>
            )}
            {activity.dueAt !== null && (
              <span className="blask-chip blask-chip-light blask-num">
                Termin: {meetingWhen(activity.dueAt, null)}
              </span>
            )}
            {activity.hidden && (
              <span className="blask-chip blask-chip-line">
                <EyeOffIcon className="size-3.5" />
                Ukryte przed studentami
              </span>
            )}
            {course.canEdit && (
              <Button
                variant="quiet"
                size="sm"
                aria-haspopup="dialog"
                onClick={() => setDialog((current) => ({ open: true, key: current.key + 1 }))}
              >
                <PenIcon />
                Edytuj
              </Button>
            )}
          </div>
          {summary !== null && <p className="blask-act-summary whitespace-pre-line">{summary}</p>}
        </header>

        <div className="blask-act-body">
          <ActivityBody course={course} activity={activity} />
        </div>
      </div>

      <aside aria-label="Szczegóły aktywności" className="blask-act-side">
        <ActPanel id="blask-act-details" title="Szczegóły">
          <dl className="blask-facts blask-facts--stack">
            <div>
              <dt>Rodzaj</dt>
              <dd>{KIND_LABEL[activity.kind]}</dd>
            </div>
            <div>
              <dt>Sekcja</dt>
              <dd>{section.title}</dd>
            </div>
            {activity.kind === 'meeting' && activity.startsAt !== null && (
              <div>
                <dt>Termin</dt>
                <dd className="flex items-center gap-2">
                  <span aria-hidden="true" className="blask-date-tile">
                    <span className="blask-num text-[1rem] leading-none font-bold">
                      {dateTile(activity.startsAt)[0]}
                    </span>
                    <span className="text-[0.6875rem] leading-none">
                      {dateTile(activity.startsAt)[1]}
                    </span>
                  </span>
                  {meetingWhen(activity.startsAt, activity.endsAt)}
                </dd>
              </div>
            )}
            {activity.kind === 'assignment' && <AssignmentFacts activity={activity} />}
            {activity.kind === 'quiz' && <QuizSideFacts activity={activity} />}
            {course.canEdit && (
              <div>
                <dt>Widoczność</dt>
                <dd>{activity.hidden ? 'Ukryte przed studentami' : 'Widoczne dla studentów'}</dd>
              </div>
            )}
            <div>
              <dt>Dodano</dt>
              <dd>{added}</dd>
            </div>
            {activity.updatedAt !== activity.createdAt && (
              <div>
                <dt>Zmieniono</dt>
                <dd>{longDateTime(activity.updatedAt)}</dd>
              </div>
            )}
          </dl>
        </ActPanel>
      </aside>

      {course.canEdit && (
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
      )}
    </section>
  )
}
