import type { KeyboardEvent, ReactNode, PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import type { CourseActivity, CourseSection } from '../../api/course'
import { ChevronIcon, EyeIcon, EyeOffIcon, PenIcon, PlusIcon } from '../../components/blask/icons'
import { formatSize } from './courseForm'
import { GripIcon, TrashIcon } from './courseIcons'
import { KindIcon } from './CourseParts'
import { activityHref } from './courseState'
import { MoodleMenu } from './moodle/MoodleMenu'
import { QuizRowStatus } from './quiz/QuizParts'
import { AssignmentRowStatus } from './assignment/AssignmentStatus'
import { planWhen } from './schedule'
import { useDragReorder } from './useDragReorder'

/** What a handle of a reorderable row needs (from useDragReorder). */
export interface HandleProps {
  'data-handle': string
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

/** The teacher's actions on the course content, all handled by the Kurs page. */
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

/** The file's extension as Moodle shows it beside the title: "PDF". */
function extensionOf(activity: CourseActivity): string | null {
  const name = activity.file?.name
  if (name === undefined || !name.includes('.')) return null
  return name.split('.').pop()!.toUpperCase()
}

/** The meta line under the description: size, when and where, the site, or the work's status. */
function metaOf(activity: CourseActivity): ReactNode {
  switch (activity.kind) {
    case 'file':
      return activity.file === null ? null : (
        <p className="blask-mdl-act__meta">{formatSize(activity.file.size)}</p>
      )
    case 'meeting':
      return activity.startsAt === null ? null : (
        <p className="blask-mdl-act__meta">{planWhen(activity)}</p>
      )
    case 'link':
      try {
        return activity.url === null ? null : (
          <p className="blask-mdl-act__meta">
            {new URL(activity.url).hostname.replace(/^www\./, '')}
          </p>
        )
      } catch {
        return null
      }
    case 'assignment':
      return (
        <div className="blask-mdl-act__meta">
          <AssignmentRowStatus activity={activity} />
        </div>
      )
    case 'quiz':
      return (
        <div className="blask-mdl-act__meta">
          <QuizRowStatus activity={activity} />
        </div>
      )
    case 'page':
      return null
  }
}

/**
 * One activity as a Moodle row: the outline kind icon, the title link with its badge, a thin
 * divider, the description and the meta line. Edit mode adds the drag handle and the ⋮ Edytuj
 * menu (settings, hide or show, delete).
 */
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
  /** Edit mode: the row can be dragged and moved with the keys. */
  handle: HandleProps | null
  position: number
  count: number
  dragging: boolean
  busy: boolean
  actions: SectionActions
}) {
  const extension = activity.kind === 'file' ? extensionOf(activity) : null
  const meta = metaOf(activity)
  const hasBody = activity.summary !== '' || meta !== null
  return (
    <li
      data-row={activity.id}
      data-dragging={dragging || undefined}
      data-hidden={activity.hidden || undefined}
      className="blask-mdl-act"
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
      <KindIcon kind={activity.kind} className="blask-mdl-act__icon" />
      <div className="blask-mdl-act__main">
        <div className="blask-mdl-act__head">
          <p className="blask-mdl-act__title">
            <Link to={activityHref(base, activity.id)} className="blask-mdl-act__link">
              {activity.title}
            </Link>
            {extension !== null && <span className="blask-mdl-act__ext">{extension}</span>}
            {activity.hidden && (
              <span className="blask-mdl-badge">
                <EyeOffIcon className="size-3" />
                Ukryte przed studentami
              </span>
            )}
          </p>
          {editing && (
            <MoodleMenu
              label={`Edytuj: ${activity.title}`}
              text="Edytuj"
              items={[
                {
                  label: 'Edytuj ustawienia',
                  icon: <PenIcon />,
                  dialog: true,
                  onSelect: () => actions.onEditActivity(activity),
                },
                {
                  label: activity.hidden ? 'Pokaż studentom' : 'Ukryj przed studentami',
                  icon: activity.hidden ? <EyeIcon /> : <EyeOffIcon />,
                  onSelect: () => {
                    if (!busy) actions.onToggleHidden(activity)
                  },
                },
                {
                  label: 'Usuń',
                  icon: <TrashIcon />,
                  dialog: true,
                  danger: true,
                  onSelect: () => actions.onDeleteActivity(activity),
                },
              ]}
            />
          )}
        </div>
        {hasBody && (
          <div className="blask-mdl-act__body">
            {activity.summary !== '' && <p className="blask-mdl-act__desc">{activity.summary}</p>}
            {meta}
          </div>
        )}
      </div>
    </li>
  )
}

/**
 * A course section as Moodle draws it: a bordered card whose header is the round chevron and
 * the title (h3, the disclosure button), the summary under it, then the activity rows. Edit mode
 * adds the section's handle and ⋮ menu and "Dodaj aktywność lub zasób" at the bottom.
 */
export function SectionBlock({
  section,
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
  base: string
  editing: boolean
  collapsed: boolean
  onToggle: () => void
  /** The section's own handle in edit mode. */
  sectionHandle: HandleProps | null
  sectionPosition: number
  sectionCount: number
  dragging: boolean
  busyIds: ReadonlySet<string>
  actions: SectionActions
}) {
  const rows = section.activities
  const { listRef, order, draggingId, handleProps } = useDragReorder<HTMLUListElement>({
    ids: rows.map((activity) => activity.id),
    enabled: editing,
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
      className="blask-mdl-section"
    >
      <div className="blask-mdl-section__head">
        {sectionHandle !== null && (
          <button
            type="button"
            {...sectionHandle}
            aria-label={`Przesuń sekcję: ${section.title}, pozycja ${sectionPosition} z ${sectionCount}`}
            aria-describedby="blask-move-help"
            className="blask-act-handle"
          >
            <GripIcon />
          </button>
        )}
        <h3 id={`blask-sekcja-title-${section.id}`} className="blask-mdl-section__title">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={onToggle}
            className="blask-mdl-section__toggle"
          >
            <span aria-hidden="true" className="blask-mdl-chevron">
              <ChevronIcon className="size-4" />
            </span>
            <span className="min-w-0">{section.title}</span>
          </button>
        </h3>
        {editing && (
          <MoodleMenu
            label={`Edytuj sekcję: ${section.title}`}
            text="Edytuj"
            items={[
              {
                label: 'Edytuj sekcję',
                icon: <PenIcon />,
                dialog: true,
                onSelect: () => actions.onEditSection(section),
              },
              {
                label: 'Usuń sekcję',
                icon: <TrashIcon />,
                dialog: true,
                danger: true,
                onSelect: () => actions.onDeleteSection(section),
              },
            ]}
          />
        )}
      </div>
      <div id={bodyId} hidden={collapsed} className="blask-mdl-section__body">
        {section.summary !== '' && <p className="blask-mdl-section__summary">{section.summary}</p>}
        {ordered.length > 0 ? (
          <ul ref={listRef} data-editing={editing || undefined} className="blask-mdl-acts">
            {ordered.map((activity, index) => (
              <ActivityRow
                key={activity.id}
                activity={activity}
                base={base}
                editing={editing}
                handle={editing ? handleProps(activity.id) : null}
                position={index + 1}
                count={ordered.length}
                dragging={draggingId === activity.id}
                busy={busyIds.has(activity.id)}
                actions={actions}
              />
            ))}
          </ul>
        ) : (
          <p className="blask-mdl-section__empty">
            {editing
              ? 'Sekcja jest pusta. Dodaj pierwszą aktywność.'
              : 'W tej sekcji nie ma jeszcze aktywności.'}
          </p>
        )}
        {editing && (
          <button
            type="button"
            aria-haspopup="dialog"
            className="blask-mdl-add"
            onClick={() => actions.onAddActivity(section)}
          >
            <PlusIcon className="size-4" />
            Dodaj aktywność lub zasób
          </button>
        )}
      </div>
    </section>
  )
}
