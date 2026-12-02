import { useState } from 'react'
import { Link } from 'react-router'
import { deleteAnnouncement, type Course, type CourseAnnouncement } from '../../api/course'
import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { Button } from '../../components/blask/Button'
import { PenIcon, PlusIcon } from '../../components/blask/icons'
import { useShell } from '../../layout/shellContext'
import { dateTile, meetingWhen } from './courseDates'
import { TrashIcon } from './courseIcons'
import { KindTile } from './CourseParts'
import { activityHref, dropAnnouncement, putAnnouncement } from './courseState'
import { AnnouncementForm } from './PrzegladEdit'
import { planTime, upcomingDates } from './schedule'

const HEADING = 'blask-display text-[1.25rem] leading-tight tracking-[-0.02em]'

/** Ogłoszenia (from the lab): the latest two, the rest on demand; the teacher writes, edits, deletes. */
export function Announcements({
  course,
  update,
}: {
  course: Course
  update: (change: (course: Course) => Course) => void
}) {
  const { notify } = useShell()
  const [all, setAll] = useState(false)
  /** The announcement being edited by id, 'new' while writing one, null otherwise. */
  const [editing, setEditing] = useState<string | null>(null)
  const [removing, setRemoving] = useState<CourseAnnouncement | null>(null)
  const [busy, setBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const list = course.announcements
  const shown = all ? list : list.slice(0, 2)

  function saved(announcement: CourseAnnouncement | null, created: boolean) {
    setEditing(null)
    if (announcement === null) return
    update((current) => putAnnouncement(current, announcement))
    notify(created ? `Opublikowano ogłoszenie „${announcement.title}”.` : 'Zapisano ogłoszenie.')
  }

  async function remove() {
    if (removing === null) return
    setBusy(true)
    setRemoveError(null)
    try {
      await deleteAnnouncement(course.groupId, removing.id)
      update((current) => dropAnnouncement(current, removing.id))
      notify(`Usunięto ogłoszenie „${removing.title}”.`)
      setRemoving(null)
    } catch (error) {
      setRemoveError(apiErrorMessage(error, { 404: 'Tego ogłoszenia już nie ma.' }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="blask-announcements-title" className="blask-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="blask-announcements-title" className={HEADING}>
          Ogłoszenia
        </h2>
        {course.canEdit && editing !== 'new' && (
          <Button variant="outline" size="sm" onClick={() => setEditing('new')}>
            <PlusIcon className="size-3.5" />
            Nowe ogłoszenie
          </Button>
        )}
      </div>

      {editing === 'new' && (
        <AnnouncementForm
          groupId={course.groupId}
          announcement={null}
          onDone={(announcement) => saved(announcement, true)}
        />
      )}

      {list.length === 0 && editing !== 'new' && (
        <p className="mt-3 text-blask-graphite">
          {course.canEdit
            ? 'Nie ma jeszcze ogłoszeń. Napisz pierwsze.'
            : 'Prowadzący nie dodał jeszcze ogłoszeń.'}
        </p>
      )}
      <ul className="mt-2 grid grid-cols-[minmax(0,1fr)]">
        {shown.map((item) => (
          <li key={item.id} className="border-t border-blask-line py-4 first:border-t-0">
            {editing === item.id ? (
              <AnnouncementForm
                groupId={course.groupId}
                announcement={item}
                onDone={(announcement) => saved(announcement, false)}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="leading-snug font-semibold text-pretty">{item.title}</h3>
                  {course.canEdit && (
                    <span className="-my-1.5 flex flex-none">
                      <button
                        type="button"
                        className="blask-icon-btn size-8"
                        aria-label={`Edytuj ogłoszenie: ${item.title}`}
                        onClick={() => setEditing(item.id)}
                      >
                        <PenIcon />
                      </button>
                      <button
                        type="button"
                        className="blask-icon-btn size-8 hover:text-blask-raspberry"
                        aria-label={`Usuń ogłoszenie: ${item.title}`}
                        onClick={() => {
                          setRemoveError(null)
                          setRemoving(item)
                        }}
                      >
                        <TrashIcon />
                      </button>
                    </span>
                  )}
                </div>
                <p className="blask-num mt-0.5 text-[0.8125rem] text-blask-graphite">
                  {item.authorName}, {meetingWhen(item.createdAt, null)}
                  {item.updatedAt !== item.createdAt && ' (edytowane)'}
                </p>
                <p className="mt-2 max-w-[68ch] text-[0.9375rem] leading-relaxed whitespace-pre-line">
                  {item.body}
                </p>
              </>
            )}
          </li>
        ))}
      </ul>
      {list.length > 2 && (
        <Button
          variant="quiet"
          size="sm"
          aria-expanded={all}
          className="mt-1"
          onClick={() => setAll((value) => !value)}
        >
          {all ? 'Pokaż mniej' : `Pokaż starsze (${list.length - 2})`}
        </Button>
      )}

      {course.canEdit && (
        <BlaskConfirmDialog
          open={removing !== null}
          title="Usunąć ogłoszenie?"
          confirmLabel="Usuń ogłoszenie"
          busyLabel="Usuwanie…"
          busy={busy}
          error={removeError}
          onConfirm={() => void remove()}
          onClose={() => setRemoving(null)}
        >
          <p>
            „{removing?.title}” zniknie z kursu dla wszystkich studentów. Tego nie da się cofnąć.
          </p>
        </BlaskConfirmDialog>
      )}
    </section>
  )
}

/**
 * "Najbliższe terminy" (from the lab): the next meetings and deadlines, soonest first, each
 * opening its activity.
 */
export function UpcomingCard({ course, base }: { course: Course; base: string }) {
  const [now] = useState(() => new Date())
  const items = upcomingDates(course, now, 5)
  return (
    <section aria-labelledby="blask-upcoming-title" className="blask-panel p-5 sm:p-6">
      <h2 id="blask-upcoming-title" className={HEADING}>
        Najbliższe terminy
      </h2>
      {items.length === 0 ? (
        <p className="mt-3 text-blask-graphite">
          W kursie nie ma zaplanowanych spotkań ani terminów.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)]">
          {items.map(({ activity }) => {
            const [day, month] = dateTile(planTime(activity)!)
            return (
              <li key={activity.id} className="border-t border-blask-line first:border-t-0">
                <Link to={activityHref(base, activity.id)} className="blask-grade-link">
                  <span aria-hidden="true" className="blask-date-tile">
                    <span className="blask-num text-[1rem] leading-none font-bold">{day}</span>
                    <span className="text-[0.6875rem] leading-none">{month}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{activity.title}</span>
                    <span className="blask-num block truncate text-[0.8125rem] text-blask-graphite">
                      {activity.kind === 'assignment'
                        ? `Termin oddania: ${meetingWhen(activity.dueAt!, null)}`
                        : `${meetingWhen(activity.startsAt!, activity.endsAt)}${activity.place ? `, ${activity.place}` : ''}`}
                    </span>
                  </span>
                  <KindTile kind={activity.kind} size="sm" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
