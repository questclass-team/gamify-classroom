import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import type { CourseActivity, CourseSection } from '../../api/course'
import { ChevronIcon, EyeIcon, EyeOffIcon, PenIcon, PlusIcon } from '../../components/blask/icons'
import { Button } from '../../components/blask/Button'
import { formatSize } from './courseForm'
import { meetingWhen } from './courseDates'
import { GripIcon, TrashIcon } from './courseIcons'
import { KindTile } from './CourseParts'
import { activityHref } from './courseState'
import { QuizRowStatus } from './quiz/QuizParts'
import { AssignmentRowStatus } from './assignment/AssignmentStatus'
import { useDragReorder } from './useDragReorder'

/** What a handle of a reorderable row needs (from useDragReorder). */
export interface HandleProps {
  'data-handle': string
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

/** The teacher's actions on the course content, all handled by Przegląd. */
export interface SectionActions {
  onEditSection: (section: CourseSection) => void
  onDeleteSection: (section: CourseSection) => void
  onAddActivity: (section: CourseSection) => void
  onEditActivity: (activity: CourseActivity) => void
  onDeleteActivity: (activity: CourseActivity) => void
  onToggleHidden: (activity: CourseActivity) => void
  onReorderActivities: (
    section: CourseSection,
    order: string[],
    movedId: string,
    to: number,
  ) => void
}

/** The one line under a title: when a meeting is, a deadline, the file, the site, or the summary. */
function detailOf(activity: CourseActivity): string | null {
  switch (activity.kind) {
    case 'meeting':
      return activity.startsAt === null ? null : meetingWhen(activity.startsAt, activity.endsAt)
    case 'file':
      return activity.file === null
        ? null
        : `${activity.file.name.split('.').pop()?.toUpperCase() ?? 'Plik'}, ${formatSize(activity.file.size)}`
    case 'link':
      try {
        return activity.url === null ? null : new URL(activity.url).hostname.replace(/^www\./, '')
      } catch {
        return null
      }
    case 'assignment':
    case 'quiz':
      return activity.dueAt === null ? null : `Termin: ${meetingWhen(activity.dueAt, null)}`
    case 'page':
      return null
  }
}

function ActivityRow({
  activity,
  base,
  editing,
  handle,
  position,
  count,
  dragging,
  busy,
  actions,
}: {
  activity: CourseActivity
  base: string
  editing: boolean
  /** Edit mode without a filter: the row can be dragged and moved with the keys. */
  handle: HandleProps | null
  position: number
  count: number
  dragging: boolean
  busy: boolean
  actions: SectionActions
}) {
  const detail = detailOf(activity)
  const dated = (activity.kind === 'meeting' || activity.dueAt !== null) && detail !== null
  return (
    <li
      data-row={activity.id}
      data-dragging={dragging || undefined}
      data-hidden={activity.hidden || undefined}
      className="blask-act-row"
    >
      {handle !== null && (
        <button
          type="button"
          {...handle}
          aria-label={`Przesuń: ${activity.title}, pozycja ${position} z ${count}`}
          aria-describedby="blask-move-help"
          className="blask-act-handle"
        >
          <GripIcon />
        </button>
      )}
      <KindTile kind={activity.kind} />
      <div className="min-w-0">
        <p className="leading-snug font-semibold text-pretty">
          <Link to={activityHref(base, activity.id)} className="blask-act-link">
            {activity.title}
          </Link>
        </p>
        {(detail !== null || activity.summary !== '' || activity.hidden) && (
          <p className="blask-act-meta mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-blask-graphite">
            {detail !== null && (
              <span className={`blask-num ${dated ? 'blask-act-due--inline' : ''}`}>{detail}</span>
            )}
            {activity.summary !== '' && (
              <span className="line-clamp-2 max-w-[64ch]">{activity.summary}</span>
            )}
            {activity.hidden && (
              <span className="blask-chip blask-chip-line min-h-6 px-2 text-xs">
                <EyeOffIcon className="size-3" />
                Ukryte dla studentów
              </span>
            )}
          </p>
        )}
      </div>
      {dated && <span className="blask-act-due--col blask-num">{detail}</span>}
      <div className="blask-act-status">
        {!editing && activity.kind === 'assignment' && <AssignmentRowStatus activity={activity} />}
        {!editing && activity.kind === 'quiz' && <QuizRowStatus activity={activity} />}
        {editing && (
          <span className="flex items-center">
            <button
              type="button"
              aria-pressed={!activity.hidden}
              aria-label={`${activity.hidden ? 'Pokaż' : 'Ukryj'} dla studentów: ${activity.title}`}
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) actions.onToggleHidden(activity)
              }}
              className="blask-icon-btn size-9"
            >
              {activity.hidden ? <EyeOffIcon /> : <EyeIcon />}
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Edytuj: ${activity.title}`}
              onClick={() => actions.onEditActivity(activity)}
              className="blask-icon-btn size-9"
            >
              <PenIcon />
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Usuń: ${activity.title}`}
              onClick={() => actions.onDeleteActivity(activity)}
              className="blask-icon-btn size-9 hover:text-blask-raspberry"
            >
              <TrashIcon />
            </button>
          </span>
        )}
      </div>
    </li>
  )
}

/** A course section (from the lab): a calm collapsible panel with its activity rows. */
export function SectionBlock({
  section,
  rows,
  filtered,
  base,
  editing,
  collapsed,
  onToggle,
  sectionHandle,
  sectionPosition,
  sectionCount,
  dragging,
  busyIds,
  actions,
}: {
  section: CourseSection
  /** The rows to show (filtered); the full list stays in `section.activities`. */
  rows: CourseActivity[]
  filtered: boolean
  base: string
  editing: boolean
  collapsed: boolean
  onToggle: () => void
  /** The section's own handle in edit mode without a filter. */
  sectionHandle: HandleProps | null
  sectionPosition: number
  sectionCount: number
  dragging: boolean
  busyIds: ReadonlySet<string>
  actions: SectionActions
}) {
  const canReorder = editing && !filtered
  const { listRef, order, draggingId, handleProps } = useDragReorder<HTMLUListElement>({
    ids: rows.map((activity) => activity.id),
    enabled: canReorder,
    onCommit: (order, movedId, to) => actions.onReorderActivities(section, order, movedId, to),
  })
  const byId = new Map(rows.map((activity) => [activity.id, activity]))
  const ordered = order.flatMap((id) => byId.get(id) ?? [])
  const bodyId = `blask-sekcja-body-${section.id}`

  return (
    <section
      id={`blask-sekcja-${section.id}`}
      data-row={section.id}
      data-dragging={dragging || undefined}
      aria-labelledby={`blask-sekcja-title-${section.id}`}
      className="blask-section blask-panel"
    >
      <div className="flex items-start gap-2 p-4 sm:px-6 sm:py-5">
        {sectionHandle !== null && (
          <button
            type="button"
            {...sectionHandle}
            aria-label={`Przesuń sekcję: ${section.title}, pozycja ${sectionPosition} z ${sectionCount}`}
            aria-describedby="blask-move-help"
            className="blask-act-handle -ml-1"
          >
            <GripIcon />
          </button>
        )}
        <h2 id={`blask-sekcja-title-${section.id}`} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={onToggle}
            className="blask-section-toggle"
          >
            <ChevronIcon className="blask-section-chevron" />
            <span className="min-w-0 text-left">{section.title}</span>
          </button>
        </h2>
        {editing && (
          <span className="flex flex-none items-center">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Edytuj sekcję: ${section.title}`}
              onClick={() => actions.onEditSection(section)}
              className="blask-icon-btn size-9"
            >
              <PenIcon />
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Usuń sekcję: ${section.title}`}
              onClick={() => actions.onDeleteSection(section)}
              className="blask-icon-btn size-9 hover:text-blask-raspberry"
            >
              <TrashIcon />
            </button>
          </span>
        )}
      </div>
      <div id={bodyId} hidden={collapsed} className="px-4 pb-4 sm:px-6 sm:pb-5">
        {section.summary !== '' && (
          <p className="-mt-1 mb-3 max-w-[70ch] text-[0.9375rem] leading-relaxed whitespace-pre-line text-blask-graphite sm:pl-7">
            {section.summary}
          </p>
        )}
        {ordered.length > 0 ? (
          <ul ref={listRef} data-editing={editing || undefined} className="blask-act-list relative">
            {ordered.map((activity, index) => (
              <ActivityRow
                key={activity.id}
                activity={activity}
                base={base}
                editing={editing}
                handle={canReorder ? handleProps(activity.id) : null}
                position={index + 1}
                count={ordered.length}
                dragging={draggingId === activity.id}
                busy={busyIds.has(activity.id)}
                actions={actions}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-[14px] border border-dashed border-blask-peri px-4 py-5 text-center text-sm text-blask-graphite">
            {editing
              ? 'Sekcja jest pusta. Dodaj pierwszą aktywność.'
              : 'W tej sekcji nie ma jeszcze aktywności.'}
          </p>
        )}
        {editing && (
          <Button
            variant="quiet"
            size="sm"
            aria-haspopup="dialog"
            className="mt-3"
            onClick={() => actions.onAddActivity(section)}
          >
            <PlusIcon className="size-3.5" />
            Dodaj aktywność
          </Button>
        )}
      </div>
    </section>
  )
}
