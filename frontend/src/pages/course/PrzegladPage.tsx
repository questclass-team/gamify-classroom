import { useEffect, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router'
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
import { groupTone } from '../../components/blask/groupTone'
import { CloseIcon, PlusIcon, SearchIcon } from '../../components/blask/icons'
import { EmptyState } from '../../components/blask/States'
import { plural } from '../../format'
import { useShell } from '../../layout/shellContext'
import { useScrollTo } from '../../lib/lenis'
import { ChevronsIcon, EditModeIcon, SettingsIcon } from './courseIcons'
import { KIND_FILTERS } from './courseKinds'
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
import { Announcements, UpcomingCard } from './PrzegladCards'
import {
  ActivityDialog,
  CourseDetailsDialog,
  SectionDialog,
  type ActivityTarget,
} from './PrzegladEdit'
import { SectionBlock, type SectionActions } from './PrzegladSections'
import { useDragReorder } from './useDragReorder'

/** `/teacher/groups/:groupId` and `/student/groups/:groupId` (index): the course overview. */
export function PrzegladPage() {
  const outlet = useCourseOutlet()
  return (
    <CourseGate outlet={outlet} label="Ładowanie przeglądu kursu…">
      {(course) => <Przeglad course={course} outlet={outlet} />}
    </CourseGate>
  )
}

function normalize(text: string) {
  return text.toLocaleLowerCase('pl-PL')
}

type Dialogs =
  | { kind: 'none' }
  | { kind: 'details' }
  | { kind: 'section'; section: CourseSection | null }
  | { kind: 'activity'; target: ActivityTarget }

type Removal =
  { kind: 'section'; section: CourseSection } | { kind: 'activity'; activity: CourseActivity }

/**
 * Przegląd (ported from the lab): announcements and the next meetings beside the course as calm
 * collapsible sections, with filters by kind and search. The teacher gets Tryb edycji: course
 * details, sections and activities (add, edit, delete, hide, move to another section, reorder by
 * drag or with the keys on the handle).
 */
function Przeglad({ course, outlet }: { course: Course; outlet: CourseOutlet }) {
  const { notify } = useShell()
  const navigate = useNavigate()
  const { update, base, groupId } = outlet
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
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

  // "#sekcja-<id>" (the activity page's path back): go to that section once it is drawn.
  useEffect(() => {
    if (!hash.startsWith('#sekcja-')) return
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`blask-sekcja-${hash.slice('#sekcja-'.length)}`)
      if (target !== null) scrollTo(target, -96)
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, scrollTo])

  const q = normalize(query.trim())
  const kinds = KIND_FILTERS.find((item) => item.id === filter)?.kinds ?? null
  const filtered = filter !== 'all' || q !== ''
  const matches = (activity: CourseActivity) =>
    (kinds === null || kinds.includes(activity.kind)) &&
    (q === '' || normalize(`${activity.title} ${activity.summary}`).includes(q))
  const all = course.sections.flatMap((section) => section.activities)
  const counts = new Map(
    KIND_FILTERS.map((item) => [
      item.id,
      all.filter((activity) => item.kinds === null || item.kinds.includes(activity.kind)).length,
    ]),
  )
  const shown = course.sections
    .map((section) => ({ section, rows: section.activities.filter(matches) }))
    .filter(({ rows }) => !filtered || rows.length > 0)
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
    ids: shown.map(({ section }) => section.id),
    enabled: edit && !filtered,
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

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const byId = new Map(shown.map((item) => [item.section.id, item]))
  const orderedSections = sectionIds.flatMap((id) => byId.get(id) ?? [])
  const removalCount = removal?.kind === 'section' ? removal.section.activities.length : 0

  return (
    <div
      className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)] 2xl:gap-8"
      style={{ '--blask-tone': groupTone(groupId).mid } as CSSProperties}
    >
      <p id="blask-move-help" className="sr-only">
        Przeciągnij uchwyt albo użyj strzałek w górę i w dół, Home i End, aby zmienić kolejność.
      </p>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:col-start-2 xl:row-start-1 xl:grid-cols-[minmax(0,1fr)]">
        <Announcements course={course} update={update} />
        <UpcomingCard course={course} base={base} />
      </div>

      <div className="grid min-w-0 gap-6 xl:col-start-1 xl:row-start-1">
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="blask-display text-[1.5rem] leading-tight tracking-[-0.02em]">
              Zawartość kursu
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {course.sections.length > 0 && (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() =>
                    setCollapsed(
                      allCollapsed
                        ? new Set()
                        : new Set(course.sections.map((section) => section.id)),
                    )
                  }
                >
                  <ChevronsIcon open={!allCollapsed} />
                  {allCollapsed ? 'Rozwiń wszystko' : 'Zwiń wszystko'}
                </Button>
              )}
              {course.canEdit && (
                <button
                  type="button"
                  aria-pressed={editing}
                  onClick={() => {
                    setEditing((value) => !value)
                    notify(editing ? 'Tryb edycji wyłączony.' : 'Tryb edycji włączony.')
                  }}
                  className="blask-edit-toggle"
                >
                  <EditModeIcon />
                  Tryb edycji
                  <span aria-hidden="true" className="blask-edit-toggle__track">
                    <span className="blask-edit-toggle__knob" />
                  </span>
                </button>
              )}
            </div>
          </div>

          {all.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="radiogroup"
                aria-label="Rodzaj aktywności"
                className="flex flex-wrap gap-1.5"
              >
                {KIND_FILTERS.filter(
                  (item) => (counts.get(item.id) ?? 0) > 0 || item.id === filter,
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={filter === item.id}
                    onClick={() => setFilter(item.id)}
                    className="blask-pill"
                  >
                    {item.label}
                    <span className="blask-num text-[0.8125rem] opacity-75">
                      {counts.get(item.id)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="relative min-w-[min(100%,15rem)] flex-1 sm:max-w-xs">
                <label htmlFor="blask-przeglad-search" className="sr-only">
                  Szukaj w zawartości kursu
                </label>
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-blask-graphite" />
                <input
                  id="blask-przeglad-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Szukaj aktywności"
                  autoComplete="off"
                  className="blask-input h-10 rounded-full pr-10 pl-10 text-[0.9375rem] [&::-webkit-search-cancel-button]:hidden"
                />
                {query !== '' && (
                  <button
                    type="button"
                    aria-label="Wyczyść wyszukiwanie"
                    onClick={() => setQuery('')}
                    className="blask-icon-btn absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            </div>
          )}

          {edit && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-blask-mist px-4 py-3 text-sm shadow-[inset_0_0_0_1px_var(--color-blask-haze)]">
              <p className="max-w-[62ch] text-blask-ink">
                {filtered
                  ? 'Kolejność zmienisz bez filtra i wyszukiwania. Ukrywanie, edycja i dodawanie działają zawsze.'
                  : 'Przeciągnij uchwyt, aby zmienić kolejność. Oko ukrywa aktywność przed studentami. Zmiany zapisują się od razu.'}
              </p>
              <Button
                variant="outline"
                size="sm"
                aria-haspopup="dialog"
                onClick={() => open({ kind: 'details' })}
              >
                <SettingsIcon />
                Szczegóły kursu
              </Button>
            </div>
          )}
        </div>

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
        ) : shown.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-blask-peri px-6 py-10 text-center">
            <p className="font-semibold">Nic tu nie pasuje.</p>
            <p className="mt-1 text-blask-graphite">Zmień rodzaj albo wyszukiwaną frazę.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
            >
              Pokaż wszystko
            </Button>
          </div>
        ) : (
          <div ref={sectionListRef} className="relative grid gap-4">
            {orderedSections.map(({ section, rows }, index) => (
              <SectionBlock
                key={section.id}
                section={section}
                rows={rows}
                filtered={filtered}
                base={base}
                editing={edit}
                collapsed={!filtered && collapsed.has(section.id)}
                onToggle={() => toggle(section.id)}
                sectionHandle={edit && !filtered ? sectionHandleProps(section.id) : null}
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
            className="blask-add-section"
          >
            <PlusIcon />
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
    </div>
  )
}
