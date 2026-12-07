import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  deleteActivity,
  deleteSection,
  reorderActivities,
  reorderSections,
  updateActivity,
  type Course,
  type CourseActivity,
  type CourseSection,
} from '../../api/course'
import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskConfirmDialog } from '../../components/blask/BlaskConfirmDialog'
import { Button } from '../../components/blask/Button'
import { PlusIcon } from '../../components/blask/icons'
import { EmptyState } from '../../components/blask/States'
import { plural } from '../../format'
import { useShell } from '../../layout/shellContext'
import { useScrollTo } from '../../lib/lenis'
import { BannerPicker } from './banner/BannerPicker'
import { CalendarIcon, ChevronsIcon, ForumIcon, ImageIcon, SettingsIcon } from './courseIcons'
import { meetingWhen, rangeLabel } from './courseDates'
import { CourseGate } from './CourseParts'
import {
  activityHref,
  dropActivity,
  dropSection,
  orderActivities,
  orderSections,
  putActivity,
  putSection,
  useCourseOutlet,
  type CourseOutlet,
} from './courseState'
import { toggled, useStoredSet } from './moodle/drawerState'
import { FrameActions, MoodleDates } from './moodle/MoodleParts'
import { MoodleMenu } from './moodle/MoodleMenu'
import {
  ActivityDialog,
  CourseDetailsDialog,
  SectionDialog,
  type ActivityTarget,
} from './PrzegladEdit'
import { SectionBlock, type SectionActions } from './PrzegladSections'
import { useDragReorder } from './useDragReorder'

/** `/teacher/groups/:groupId` and `/student/groups/:groupId` (index): the course page (Kurs). */
export function PrzegladPage() {
  const outlet = useCourseOutlet()
  return (
    <CourseGate outlet={outlet} label="Ładowanie kursu…">
      {(course) => <Przeglad course={course} outlet={outlet} />}
    </CourseGate>
  )
}

type Dialogs =
  | { kind: 'none' }
  | { kind: 'details' }
  | { kind: 'banner' }
  | { kind: 'section'; section: CourseSection | null }
  | { kind: 'activity'; target: ActivityTarget }

type Removal =
  { kind: 'section'; section: CourseSection } | { kind: 'activity'; activity: CourseActivity }

/**
 * Kurs, Moodle's course page: first Informacje o kursie (the about text, code, term and breaks,
 * Ogłoszenia and Harmonogram), then every section as a collapsible card of activity rows; the
 * folded sections are remembered per group. The teacher's Tryb edycji (top right of the card)
 * adds the ⋮ Edytuj menus, the drag handles (reorder by drag or with the keys on the handle),
 * "Dodaj aktywność lub zasób", "Dodaj sekcję", the course details and the banner.
 */
function Przeglad({ course, outlet }: { course: Course; outlet: CourseOutlet }) {
  const { notify } = useShell()
  const navigate = useNavigate()
  const { update, base, groupId } = outlet
  const [collapsed, setCollapsed] = useStoredSet(`qc-mdl-course-collapsed:${groupId}`)
  const [editing, setEditing] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; key: number; value: Dialogs }>({
    open: false,
    key: 0,
    value: { kind: 'none' },
  })
  const [removal, setRemoval] = useState<Removal | null>(null)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set())
  const edit = course.canEdit && editing
  const { hash } = useLocation()
  const scrollTo = useScrollTo()

  // "#sekcja-<id>" (the course index, an activity's breadcrumb): open that section and go to it.
  useEffect(() => {
    if (!hash.startsWith('#sekcja-')) return
    const id = hash.slice('#sekcja-'.length)
    setCollapsed((ids) => (ids.has(id) ? toggled(ids, id) : ids))
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`blask-sekcja-${id}`)
      if (target !== null) scrollTo(target, -96)
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, scrollTo, setCollapsed])

  const allCollapsed =
    course.sections.length > 0 && course.sections.every((section) => collapsed.has(section.id))

  const open = (value: Dialogs) =>
    setDialog((current) => ({ open: true, key: current.key + 1, value }))
  const close = () => setDialog((current) => ({ ...current, open: false }))

  /** Applies a new order at once and sends it; puts the old one back when it fails. */
  async function sendOrder(
    apply: (course: Course) => Course,
    revert: (course: Course) => Course,
    request: () => Promise<unknown>,
    said: string,
  ) {
    update(apply)
    try {
      await request()
      notify(said)
    } catch (error) {
      update(revert)
      notify(`Nie udało się zmienić kolejności. ${apiErrorMessage(error)}`)
    }
  }

  const {
    listRef: sectionListRef,
    order: sectionIds,
    draggingId: draggingSection,
    handleProps: sectionHandleProps,
  } = useDragReorder<HTMLDivElement>({
    ids: course.sections.map((section) => section.id),
    enabled: edit,
    onCommit: (order, movedId, to) => {
      const before = course.sections.map((section) => section.id)
      const moved = course.sections.find((section) => section.id === movedId)
      void sendOrder(
        (current) => orderSections(current, order),
        (current) => orderSections(current, before),
        () => reorderSections(groupId, order),
        `Sekcja ${moved?.title ?? ''}: pozycja ${to + 1} z ${order.length}.`,
      )
    },
  })

  const actions: SectionActions = {
    onEditSection: (section) => open({ kind: 'section', section }),
    onDeleteSection: (section) => {
      setRemoveError(null)
      setRemoval({ kind: 'section', section })
    },
    onAddActivity: (section) =>
      open({ kind: 'activity', target: { kind: 'new', sectionId: section.id } }),
    onEditActivity: (activity) => open({ kind: 'activity', target: { kind: 'edit', activity } }),
    onDeleteActivity: (activity) => {
      setRemoveError(null)
      setRemoval({ kind: 'activity', activity })
    },
    onToggleHidden: (activity) => {
      setBusyIds((current) => new Set(current).add(activity.id))
      updateActivity(groupId, activity.id, { hidden: !activity.hidden })
        .then((saved) => {
          update((current) => putActivity(current, saved))
          notify(
            `${saved.title}: ${saved.hidden ? 'ukryte przed studentami' : 'widoczne dla studentów'}.`,
          )
        })
        .catch((error: unknown) =>
          notify(`Nie udało się zmienić widoczności. ${apiErrorMessage(error)}`),
        )
        .finally(() =>
          setBusyIds((current) => {
            const next = new Set(current)
            next.delete(activity.id)
            return next
          }),
        )
    },
    onReorderActivities: (section, order, movedId, to) => {
      const before = section.activities.map((activity) => activity.id)
      const moved = section.activities.find((activity) => activity.id === movedId)
      void sendOrder(
        (current) => orderActivities(current, section.id, order),
        (current) => orderActivities(current, section.id, before),
        () => reorderActivities(groupId, section.id, order),
        `${moved?.title ?? ''}: pozycja ${to + 1} z ${order.length}.`,
      )
    },
  }

  async function remove() {
    if (removal === null) return
    setRemoving(true)
    setRemoveError(null)
    try {
      if (removal.kind === 'section') {
        await deleteSection(groupId, removal.section.id)
        update((current) => dropSection(current, removal.section.id))
        notify(`Usunięto sekcję „${removal.section.title}”.`)
      } else {
        await deleteActivity(groupId, removal.activity.id)
        update((current) => dropActivity(current, removal.activity.id))
        notify(`Usunięto „${removal.activity.title}”.`)
      }
      setRemoval(null)
    } catch (error) {
      setRemoveError(apiErrorMessage(error, { 404: 'Tego już nie ma w kursie. Odśwież stronę.' }))
    } finally {
      setRemoving(false)
    }
  }

  const byId = new Map(course.sections.map((section) => [section.id, section]))
  const orderedSections = sectionIds.flatMap((id) => byId.get(id) ?? [])
  const removalCount = removal?.kind === 'section' ? removal.section.activities.length : 0

  return (
    <>
      {course.canEdit && (
        <FrameActions>
          <button
            type="button"
            aria-pressed={editing}
            onClick={() => {
              setEditing((value) => !value)
              notify(editing ? 'Tryb edycji wyłączony.' : 'Tryb edycji włączony.')
            }}
            className="blask-edit-toggle"
          >
            Tryb edycji
            <span aria-hidden="true" className="blask-edit-toggle__track">
              <span className="blask-edit-toggle__knob" />
            </span>
          </button>
        </FrameActions>
      )}

      <p id="blask-move-help" className="sr-only">
        Przeciągnij uchwyt albo użyj strzałek w górę i w dół, Home i End, aby zmienić kolejność.
      </p>
      <h2 className="sr-only">Zawartość kursu</h2>

      {course.sections.length > 0 && (
        <div className="blask-mdl-course-bar">
          <button
            type="button"
            className="blask-mdl-textbtn"
            onClick={() =>
              setCollapsed(() =>
                allCollapsed ? new Set() : new Set(course.sections.map((section) => section.id)),
              )
            }
          >
            <ChevronsIcon open={!allCollapsed} />
            {allCollapsed ? 'Rozwiń wszystko' : 'Zwiń wszystko'}
          </button>
        </div>
      )}

      <div className="blask-mdl-sections">
        <CourseInfo
          course={course}
          base={base}
          editing={edit}
          onDetails={() => open({ kind: 'details' })}
          onBanner={() => open({ kind: 'banner' })}
        />

        {course.sections.length === 0 ? (
          <EmptyState
            title="Kurs jest jeszcze pusty"
            action={
              course.canEdit ? (
                <Button
                  variant="primary"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setEditing(true)
                    open({ kind: 'section', section: null })
                  }}
                >
                  <PlusIcon />
                  Dodaj pierwszą sekcję
                </Button>
              ) : undefined
            }
          >
            <p>
              {course.canEdit
                ? 'Podziel kurs na sekcje (tematy albo tygodnie) i dodaj do nich strony, pliki, odnośniki i spotkania. Opis, kod i daty semestru ustawisz w Trybie edycji.'
                : 'Prowadzący nie dodał jeszcze materiałów. Gdy to zrobi, zobaczysz je tutaj.'}
            </p>
          </EmptyState>
        ) : (
          <div ref={sectionListRef} className="blask-mdl-sections">
            {orderedSections.map((section, index) => (
              <SectionBlock
                key={section.id}
                section={section}
                base={base}
                editing={edit}
                collapsed={collapsed.has(section.id)}
                onToggle={() => setCollapsed((ids) => toggled(ids, section.id))}
                sectionHandle={edit ? sectionHandleProps(section.id) : null}
                sectionPosition={index + 1}
                sectionCount={orderedSections.length}
                dragging={draggingSection === section.id}
                busyIds={busyIds}
                actions={actions}
              />
            ))}
          </div>
        )}

        {edit && course.sections.length > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => open({ kind: 'section', section: null })}
            className="blask-mdl-add blask-mdl-add--section"
          >
            <PlusIcon className="size-4" />
            Dodaj sekcję
          </button>
        )}
      </div>

      {course.canEdit && (
        <>
          {dialog.value.kind === 'details' && (
            <CourseDetailsDialog
              key={dialog.key}
              open={dialog.open}
              course={course}
              onClose={close}
              onSaved={(saved) => {
                update(() => saved)
                notify('Zapisano szczegóły kursu.')
              }}
            />
          )}
          {dialog.value.kind === 'banner' && (
            <BannerPicker
              key={dialog.key}
              open={dialog.open}
              groupId={groupId}
              name={course.name}
              banner={course.banner}
              onClose={close}
              onSaved={(saved) => {
                update((current) => ({ ...current, banner: saved }))
                notify(saved === null ? 'Usunięto baner kursu.' : 'Zapisano baner kursu.')
              }}
            />
          )}
          {dialog.value.kind === 'section' && (
            <SectionDialog
              key={dialog.key}
              open={dialog.open}
              groupId={groupId}
              section={dialog.value.section}
              onClose={close}
              onSaved={(saved, created) => {
                update((current) => putSection(current, saved))
                notify(created ? `Dodano sekcję „${saved.title}”.` : 'Zapisano sekcję.')
              }}
            />
          )}
          {dialog.value.kind === 'activity' && (
            <ActivityDialog
              key={dialog.key}
              open={dialog.open}
              groupId={groupId}
              target={dialog.value.target}
              sections={course.sections}
              onClose={close}
              onSaved={(saved, created) => {
                update((current) => putActivity(current, saved))
                notify(created ? `Dodano „${saved.title}”.` : `Zapisano „${saved.title}”.`)
                // A new quiz has no questions yet: its editor is the next step.
                if (created && saved.kind === 'quiz')
                  navigate(activityHref(base, saved.id), { state: { quizEditor: true } })
              }}
            />
          )}
          <BlaskConfirmDialog
            open={removal !== null}
            title={removal?.kind === 'section' ? 'Usunąć sekcję?' : 'Usunąć aktywność?'}
            confirmLabel={removal?.kind === 'section' ? 'Usuń sekcję' : 'Usuń aktywność'}
            busyLabel="Usuwanie…"
            busy={removing}
            error={removeError}
            onConfirm={() => void remove()}
            onClose={() => setRemoval(null)}
          >
            {removal?.kind === 'section' ? (
              <p>
                Sekcja „{removal.section.title}” zniknie z kursu
                {removalCount > 0
                  ? ` razem z ${removalCount} ${plural(removalCount, 'aktywnością', 'aktywnościami', 'aktywnościami')} i ich plikami`
                  : ''}
                . Tego nie da się cofnąć.
              </p>
            ) : (
              <p>
                „{removal?.activity.title}” zniknie z kursu
                {removal?.activity.kind === 'file' ? ' razem z plikiem' : ''}
                {removal?.activity.kind === 'assignment'
                  ? ' razem z oddanymi pracami i ocenami'
                  : removal?.activity.kind === 'quiz'
                    ? ' razem z podejściami studentów'
                    : ''}
                . Tego nie da się cofnąć.
              </p>
            )}
          </BlaskConfirmDialog>
        </>
      )}
    </>
  )
}

/**
 * The first section, Moodle's "Informacje organizacyjne": the about text, the code, the term and
 * its breaks, and the course's own pages (Ogłoszenia with the newest title, Harmonogram). Not
 * collapsible; in edit mode its ⋮ menu opens the course details and the banner.
 */
function CourseInfo({
  course,
  base,
  editing,
  onDetails,
  onBanner,
}: {
  course: Course
  base: string
  editing: boolean
  onDetails: () => void
  onBanner: () => void
}) {
  const newest = course.announcements[0]
  const facts = [
    ...(course.code !== '' ? [{ label: 'Kod kursu', value: course.code }] : []),
    ...(course.startsOn !== null && course.endsOn !== null
      ? [{ label: 'Semestr', value: rangeLabel(course.startsOn, course.endsOn) }]
      : []),
    ...(course.breaks.length > 0
      ? [
          {
            label: course.breaks.length === 1 ? 'Przerwa' : 'Przerwy',
            value: course.breaks
              .map(
                (item) => `${item.label || 'Przerwa'} (${rangeLabel(item.startsOn, item.endsOn)})`,
              )
              .join(', '),
          },
        ]
      : []),
  ]
  return (
    <section aria-labelledby="blask-mdl-info-title" className="blask-mdl-section">
      <div className="blask-mdl-section__head">
        <h3
          id="blask-mdl-info-title"
          className="blask-mdl-section__title blask-mdl-section__title--fixed"
        >
          Informacje o kursie
        </h3>
        {editing && (
          <MoodleMenu
            label="Edytuj informacje o kursie"
            text="Edytuj"
            items={[
              {
                label: 'Szczegóły kursu',
                icon: <SettingsIcon />,
                dialog: true,
                onSelect: onDetails,
              },
              { label: 'Zmień baner', icon: <ImageIcon />, dialog: true, onSelect: onBanner },
            ]}
          />
        )}
      </div>
      <div className="blask-mdl-section__body">
        {course.about !== '' && <p className="blask-mdl-info__about">{course.about}</p>}
        {facts.length > 0 && <MoodleDates items={facts} />}
        {course.about === '' && facts.length === 0 && course.canEdit && (
          <p className="blask-mdl-section__summary">
            Opis kursu, kod i daty semestru dodasz w Trybie edycji (Edytuj, Szczegóły kursu).
          </p>
        )}
        <ul className="blask-mdl-acts">
          <li className="blask-mdl-act">
            <span aria-hidden="true" className="blask-mdl-kind blask-mdl-act__icon">
              <ForumIcon className="size-full" />
            </span>
            <div className="blask-mdl-act__main">
              <p className="blask-mdl-act__title">
                <Link to={`${base}/ogloszenia`} className="blask-mdl-act__link">
                  Ogłoszenia
                </Link>
              </p>
              <div className="blask-mdl-act__body">
                <p className="blask-mdl-act__desc">
                  {newest === undefined ? (
                    '(Nie zamieszczono jeszcze żadnych ogłoszeń.)'
                  ) : (
                    <>
                      Najnowsze: „{newest.title}”,{' '}
                      <span className="blask-num">{meetingWhen(newest.createdAt, null)}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
          </li>
          <li className="blask-mdl-act">
            <span aria-hidden="true" className="blask-mdl-kind blask-mdl-act__icon">
              <CalendarIcon className="size-full" />
            </span>
            <div className="blask-mdl-act__main">
              <p className="blask-mdl-act__title">
                <Link to={`${base}/harmonogram`} className="blask-mdl-act__link">
                  Harmonogram
                </Link>
              </p>
              <div className="blask-mdl-act__body">
                <p className="blask-mdl-act__desc">
                  Tygodnie semestru ze spotkaniami, terminami i przerwami.
                </p>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </section>
  )
}
