import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { deleteAnnouncement, type Course, type CourseAnnouncement } from '../../../api/course'
import { apiErrorMessage } from '../../../api/errorMessage'
import { BlaskConfirmDialog } from '../../../components/blask/BlaskConfirmDialog'
import { Button } from '../../../components/blask/Button'
import { PlusIcon, SearchIcon } from '../../../components/blask/icons'
import { useShell } from '../../../layout/shellContext'
import { useScrollTo } from '../../../lib/lenis'
import { longDateTime } from '../courseDates'
import { ForumIcon } from '../courseIcons'
import { CourseGate } from '../CourseParts'
import {
  dropAnnouncement,
  putAnnouncement,
  useCourseOutlet,
  type CourseOutlet,
} from '../courseState'
import { AnnouncementForm } from '../PrzegladEdit'
import { MoodleBox, MoodleCrumbs, MoodleTitle } from './MoodleParts'

/** `…/groups/:groupId/ogloszenia`: the course's announcements forum (both roles). */
export function AnnouncementsPage() {
  const outlet = useCourseOutlet()
  return (
    <CourseGate outlet={outlet} label="Ładowanie ogłoszeń…">
      {(course) => <Announcements course={course} outlet={outlet} />}
    </CourseGate>
  )
}

function normalize(text: string) {
  return text.toLocaleLowerCase('pl-PL')
}

/**
 * Ogłoszenia as Moodle's news forum: a search over the posts, newest first, each a bordered
 * post with its title, author and date and the text. The teacher writes, edits and deletes them
 * in place; "#ogloszenie-<id>" (from the blocks drawer) scrolls to one post.
 */
function Announcements({ course, outlet }: { course: Course; outlet: CourseOutlet }) {
  const { notify } = useShell()
  const scrollTo = useScrollTo()
  const { hash } = useLocation()
  const [query, setQuery] = useState('')
  /** The announcement being edited by id, 'new' while writing one, null otherwise. */
  const [editing, setEditing] = useState<string | null>(null)
  const [removing, setRemoving] = useState<CourseAnnouncement | null>(null)
  const [busy, setBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const list = course.announcements
  const q = normalize(query.trim())
  const shown =
    q === '' ? list : list.filter((item) => normalize(`${item.title} ${item.body}`).includes(q))

  useEffect(() => {
    const previous = document.title
    document.title = `Ogłoszenia: ${course.name}`
    return () => {
      document.title = previous
    }
  }, [course.name])

  useEffect(() => {
    if (!hash.startsWith('#ogloszenie-')) return
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1))
      if (target !== null) scrollTo(target, -96)
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, scrollTo])

  function saved(announcement: CourseAnnouncement | null, created: boolean) {
    setEditing(null)
    if (announcement === null) return
    outlet.update((current) => putAnnouncement(current, announcement))
    notify(created ? `Opublikowano ogłoszenie „${announcement.title}”.` : 'Zapisano ogłoszenie.')
  }

  async function remove() {
    if (removing === null) return
    setBusy(true)
    setRemoveError(null)
    try {
      await deleteAnnouncement(course.groupId, removing.id)
      outlet.update((current) => dropAnnouncement(current, removing.id))
      notify(`Usunięto ogłoszenie „${removing.title}”.`)
      setRemoving(null)
    } catch (error) {
      setRemoveError(apiErrorMessage(error, { 404: 'Tego ogłoszenia już nie ma.' }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MoodleCrumbs items={[{ label: course.name, to: outlet.base }, { label: 'Ogłoszenia' }]} />
      <MoodleTitle icon={<ForumIcon className="size-full" />}>Ogłoszenia</MoodleTitle>

      <div className="blask-mdl-forum-tools">
        {list.length > 0 && (
          <div role="search" className="blask-mdl-search">
            <label htmlFor="blask-mdl-forum-search" className="sr-only">
              Szukaj w ogłoszeniach
            </label>
            <input
              id="blask-mdl-forum-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Szukaj w ogłoszeniach"
              autoComplete="off"
            />
            <SearchIcon className="blask-mdl-search__icon" />
          </div>
        )}
        {course.canEdit && editing !== 'new' && (
          <Button variant="primary" size="sm" onClick={() => setEditing('new')}>
            <PlusIcon className="size-3.5" />
            Dodaj ogłoszenie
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

      {list.length === 0 ? (
        editing !== 'new' && (
          <MoodleBox tone="info" className="mt-6">
            (Nie zamieszczono jeszcze żadnych ogłoszeń.)
          </MoodleBox>
        )
      ) : shown.length === 0 ? (
        <p role="status" className="mt-6 text-blask-graphite">
          Żadne ogłoszenie nie zawiera „{query.trim()}”.
        </p>
      ) : (
        <div className="blask-mdl-posts">
          {q !== '' && (
            <p role="status" className="text-sm text-blask-graphite">
              Znaleziono: {shown.length} z {list.length}
            </p>
          )}
          {shown.map((item) =>
            editing === item.id ? (
              <AnnouncementForm
                key={item.id}
                groupId={course.groupId}
                announcement={item}
                onDone={(announcement) => saved(announcement, false)}
              />
            ) : (
              <article
                key={item.id}
                id={`ogloszenie-${item.id}`}
                aria-labelledby={`ogloszenie-${item.id}-title`}
                className="blask-mdl-post"
              >
                <h2 id={`ogloszenie-${item.id}-title`} className="blask-mdl-post__title">
                  {item.title}
                </h2>
                <p className="blask-mdl-post__by">
                  Autor: <span className="font-semibold text-blask-ink">{item.authorName}</span>,{' '}
                  {longDateTime(item.createdAt)}
                  {item.updatedAt !== item.createdAt && ' (edytowane)'}
                </p>
                <p className="blask-mdl-post__body">{item.body}</p>
                {course.canEdit && (
                  <p className="blask-mdl-post__actions">
                    <button
                      type="button"
                      className="blask-mdl-textbtn"
                      onClick={() => setEditing(item.id)}
                    >
                      Edytuj<span className="sr-only">: {item.title}</span>
                    </button>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="blask-mdl-textbtn"
                      onClick={() => {
                        setRemoveError(null)
                        setRemoving(item)
                      }}
                    >
                      Usuń<span className="sr-only">: {item.title}</span>
                    </button>
                  </p>
                )}
              </article>
            ),
          )}
        </div>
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
    </>
  )
}
