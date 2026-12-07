import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Course } from '../../../api/course'
import { ChevronIcon } from '../../../components/blask/icons'
import { Skeleton } from '../../../components/blask/States'
import { CalendarIcon, ForumIcon } from '../courseIcons'
import { KIND_ICON } from '../courseKinds'
import { activityHref } from '../courseState'

/** The id of the fixed first block in the collapsed set. */
export const INFO_ID = 'info'

/** Where the reader is: an activity, one of the course's own pages, or neither (a tab). */
export type IndexCurrent =
  { kind: 'activity'; id: string } | { kind: 'ogloszenia' | 'harmonogram' } | null

interface IndexItem {
  id: string
  to: string
  label: string
  icon: ReactNode
  current: boolean
  hidden?: boolean
}

/**
 * Moodle's course index ("Spis treści kursu"): the fixed block Informacje o kursie (Ogłoszenia,
 * Harmonogram), then every section with its activities. The current item is a filled cobalt
 * pill, its section is marked with a thin line along its items; sections fold with the chevron.
 */
export function CourseIndex({
  course,
  failed,
  base,
  current,
  collapsed,
  onToggle,
}: {
  /** null while the course loads or when it failed. */
  course: Course | null
  /** Why there is no course: a failed load, or Core not serving the course API yet. */
  failed: 'error' | 'unavailable' | null
  base: string
  current: IndexCurrent
  collapsed: ReadonlySet<string>
  onToggle: (id: string) => void
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const currentKey =
    current === null ? null : current.kind === 'activity' ? current.id : current.kind

  // Bring the current item into the drawer's view (its own scroll only, never the page's).
  useEffect(() => {
    const list = listRef.current
    const scroller = list?.closest<HTMLElement>('[data-lenis-prevent]')
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (scroller == null || item == null) return
    const box = scroller.getBoundingClientRect()
    const at = item.getBoundingClientRect()
    if (at.top < box.top + 8 || at.bottom > box.bottom - 8)
      scroller.scrollTop += at.top - box.top - box.height / 3
  }, [currentKey, course])

  if (course === null)
    return failed === 'unavailable' ? (
      <p className="blask-mdl-index__note">
        Spis treści pojawi się, gdy serwer zacznie obsługiwać kursy.
      </p>
    ) : failed === 'error' ? (
      <p className="blask-mdl-index__note">Nie udało się wczytać spisu treści.</p>
    ) : (
      <div aria-hidden="true" className="grid gap-3 px-4 py-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-52" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-5 w-48" />
      </div>
    )

  const info: IndexItem[] = [
    {
      id: 'ogloszenia',
      to: `${base}/ogloszenia`,
      label: 'Ogłoszenia',
      icon: <ForumIcon />,
      current: current?.kind === 'ogloszenia',
    },
    {
      id: 'harmonogram',
      to: `${base}/harmonogram`,
      label: 'Harmonogram',
      icon: <CalendarIcon />,
      current: current?.kind === 'harmonogram',
    },
  ]

  return (
    <nav aria-label="Spis treści kursu" className="blask-mdl-index">
      <ul ref={listRef}>
        <IndexSection
          id={INFO_ID}
          title="Informacje o kursie"
          to={base}
          items={info}
          collapsed={collapsed.has(INFO_ID)}
          onToggle={onToggle}
        />
        {course.sections.map((section) => (
          <IndexSection
            key={section.id}
            id={section.id}
            title={section.title}
            to={`${base}#sekcja-${section.id}`}
            items={section.activities.map((activity) => {
              const Icon = KIND_ICON[activity.kind]
              return {
                id: activity.id,
                to: activityHref(base, activity.id),
                label: activity.title,
                icon: <Icon />,
                current: current?.kind === 'activity' && current.id === activity.id,
                hidden: activity.hidden,
              }
            })}
            collapsed={collapsed.has(section.id)}
            onToggle={onToggle}
          />
        ))}
      </ul>
    </nav>
  )
}

function IndexSection({
  id,
  title,
  to,
  items,
  collapsed,
  onToggle,
}: {
  id: string
  title: string
  to: string
  items: IndexItem[]
  collapsed: boolean
  onToggle: (id: string) => void
}) {
  const listId = `blask-mdl-index-${id}`
  return (
    <li
      className="blask-mdl-index__section"
      data-holds-current={items.some((item) => item.current) || undefined}
    >
      <div className="blask-mdl-index__head">
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={listId}
          aria-label={`Aktywności sekcji: ${title}`}
          onClick={() => onToggle(id)}
          className="blask-mdl-index__toggle"
        >
          <ChevronIcon className="size-4" />
        </button>
        <Link to={to} className="blask-mdl-index__title" title={title}>
          {title}
        </Link>
      </div>
      <ul id={listId} hidden={collapsed} className="blask-mdl-index__items">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={item.to}
              aria-current={item.current ? 'page' : undefined}
              data-hidden={item.hidden || undefined}
              title={item.label}
              className="blask-mdl-index__item"
            >
              {item.icon}
              <span className="blask-mdl-index__label">{item.label}</span>
              {item.hidden && <span className="blask-mdl-index__flag">Ukryte</span>}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  )
}
