import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { AgendaItem } from '../../api/kokpit'
import type { Role } from '../../api/types'
import { Button } from '../../components/blask/Button'
import { CloseIcon, SearchIcon } from '../../components/blask/icons'
import { Skeleton } from '../../components/blask/States'
import { isoDay } from '../course/courseDates'
import { MapPinIcon } from '../course/courseIcons'
import { dayHeading, dayInline, groupBy, itemDay, itemTime, upcoming } from './agenda'
import { PinIcon } from './kokpitIcons'
import { MyStatusChip } from './CalendarParts'
import { AGENDA_KIND, activityHref, groupColors } from './kokpitParts'
import type { AgendaStatus } from './useAgenda'

type Range = '7' | '30'
type SortMode = 'date' | 'group'

const RANGES: readonly [Range, string][] = [
  ['7', '7 dni'],
  ['30', '30 dni'],
]

function ItemRow({
  item,
  role,
  today,
  showDay,
  pinned,
  onPin,
}: {
  item: AgendaItem
  role: Role
  today: string
  showDay: boolean
  pinned: boolean
  onPin: (item: AgendaItem, row: HTMLElement) => void
}) {
  const kind = AGENDA_KIND[item.kind]
  const Icon = kind.icon
  const colors = groupColors(item.groupId)
  const rowRef = useRef<HTMLLIElement>(null)
  const when = `${showDay ? `${dayInline(itemDay(item), today)}, ` : ''}${kind.when(itemTime(item))}`
  return (
    // Rows read as columns once the panel has room (title and group | when | kind | pin);
    // narrow panels and phones put when and kind under the title. Queries the panel's width.
    <li
      ref={rowRef}
      data-agenda-row={item.id}
      className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 border-t border-(--blask-divider) py-3 first:border-t-0 @min-[40rem]:grid-cols-[minmax(0,1fr)_7.5rem_7rem_2.5rem] @min-[40rem]:items-center"
    >
      <span
        aria-hidden="true"
        className="blask-ray__node top-[17.5px] @min-[40rem]:top-1/2 @min-[40rem]:-mt-[5.5px]"
        data-state={kind.node}
      />
      <div className="min-w-0">
        <p className="flex items-start gap-2 leading-snug font-semibold">
          <span style={{ color: colors.ink }} className="mt-[3px]">
            <Icon className="size-4" />
          </span>
          <Link
            to={activityHref(role, item.groupId, item.activityId)}
            className="blask-agenda-link min-w-0"
          >
            {item.title}
          </Link>
        </p>
        <p className="mt-1 flex min-w-0 items-center gap-x-2 pl-6 text-sm text-blask-graphite">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 flex-none rounded-full"
              style={{ background: colors.mark }}
            />
            <span
              style={{ color: colors.ink }}
              className="truncate font-medium"
              title={item.groupName}
            >
              {item.groupName}
            </span>
          </span>
          {item.place !== null && (
            <span className="hidden min-w-0 items-center gap-1 truncate @min-[28rem]:inline-flex">
              <MapPinIcon className="size-3.5" />
              <span className="truncate">{item.place}</span>
            </span>
          )}
        </p>
      </div>
      <div className="col-start-1 row-start-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pl-6 @min-[40rem]:contents">
        <span className="blask-num text-sm text-blask-graphite @min-[40rem]:col-start-2 @min-[40rem]:row-start-1 @min-[40rem]:leading-snug">
          {when}
        </span>
        <span className="flex flex-wrap gap-1.5 @min-[40rem]:col-start-3 @min-[40rem]:row-start-1">
          <span className="blask-chip blask-chip-line">{kind.label}</span>
          {item.hidden && <span className="blask-chip blask-chip-todo">Ukryte</span>}
          <MyStatusChip item={item} />
        </span>
      </div>
      <div className="col-start-2 row-span-2 row-start-1 flex items-center self-center @min-[40rem]:col-start-4 @min-[40rem]:row-span-1 @min-[40rem]:justify-end">
        <button
          type="button"
          data-pin-for={item.id}
          aria-disabled={pinned || undefined}
          aria-label={
            pinned ? `Przypięte do notatek: ${item.title}` : `Przypnij do notatek: ${item.title}`
          }
          title={pinned ? 'Przypięte do notatek' : 'Przypnij do notatek'}
          className={`blask-icon-btn ${pinned ? 'cursor-default text-blask-cobalt hover:bg-transparent' : ''}`}
          onClick={() => !pinned && rowRef.current !== null && onPin(item, rowRef.current)}
        >
          <PinIcon className="size-4" filled={pinned} />
        </button>
      </div>
    </li>
  )
}

function GroupHeading({ children, count }: { children: string; count: number }) {
  return (
    <h3 className="relative mt-5 flex items-baseline gap-2 text-sm font-semibold text-blask-ink before:absolute before:top-1/2 before:left-[calc(var(--blask-axis)-var(--blask-gutter)-5px)] before:h-px before:w-2.5 before:bg-blask-lavender">
      {children}
      <span className="blask-num font-normal text-blask-graphite">{count}</span>
    </h3>
  )
}

/** The line ahead of "Teraz": a dim track measured to the list's height, the point on top. */
function LineAhead({ children }: { children: ReactNode }) {
  return (
    <div className="blask-ray blask-ray--lit mt-2 pt-1">
      <span aria-hidden="true" className="blask-ray__track" />
      <div data-line-now className="blask-now">
        <span aria-hidden="true" className="blask-now__point" />
        <span className="blask-now__label">Teraz</span>
        <span aria-hidden="true" className="blask-now__rule" />
      </div>
      {children}
    </div>
  )
}

/**
 * Najbliższe (the lab's "Do zrobienia"): what is ahead in the caller's groups on Blask's line of
 * light, by day or by group, with search. Meetings now; deadlines join as more agenda kinds.
 * "Przypnij" makes an item a note.
 */
export function Upcoming({
  items,
  status,
  onRetry,
  now,
  role,
  pinnedIds,
  onPin,
}: {
  items: readonly AgendaItem[]
  status: AgendaStatus
  onRetry: () => void
  now: Date
  role: Role
  /** Activities that already have a note. */
  pinnedIds: ReadonlySet<string>
  onPin: (item: AgendaItem, row: HTMLElement) => void
}) {
  const [range, setRange] = useState<Range>('7')
  const [sort, setSort] = useState<SortMode>('date')
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const today = isoDay(now)

  const q = query.trim().toLocaleLowerCase('pl-PL')
  const ahead = upcoming(items, now, 30)
  const shown = upcoming(ahead, now, Number(range)).filter(
    (item) =>
      q === '' ||
      item.title.toLocaleLowerCase('pl-PL').includes(q) ||
      item.groupName.toLocaleLowerCase('pl-PL').includes(q),
  )
  const groups =
    sort === 'date'
      ? groupBy(shown, itemDay).map(([day, list]) => [dayHeading(day, today), list] as const)
      : groupBy(
          shown.toSorted((a, b) => a.groupName.localeCompare(b.groupName, 'pl')),
          (item) => item.groupName,
        )
  const nearest =
    q === '' && range === '7' ? ahead.find((item) => !shown.includes(item)) : undefined

  let list: ReactNode
  if (status === 'loading')
    list = (
      <div role="status" aria-label="Ładowanie terminów…" className="mt-4 grid gap-4">
        {[0, 1, 2].map((index) => (
          <div key={index} className="grid gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        ))}
      </div>
    )
  else if (status === 'unavailable')
    list = (
      <p className="mt-4 text-sm text-blask-graphite">
        Terminy z Twoich grup pojawią się tutaj, gdy serwer zacznie obsługiwać Kokpit.
      </p>
    )
  else if (status === 'error')
    list = (
      <div className="mt-4 flex flex-col items-start gap-2 text-sm">
        <p>Nie udało się wczytać terminów z Twoich grup.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </div>
    )
  else if (groups.length === 0)
    list = (
      <div className="mt-4 rounded-[14px] border border-dashed border-blask-peri px-5 py-7 text-center">
        <p className="font-semibold">
          {q !== ''
            ? `Nic nie pasuje do „${query.trim()}”.`
            : `Nic w najbliższych ${range} dniach.`}
        </p>
        {nearest !== undefined && (
          <p className="mt-1 text-sm text-blask-graphite">
            Najbliżej: {nearest.title}, {dayInline(itemDay(nearest), today)} ({nearest.groupName}).
          </p>
        )}
        {q !== '' && (
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setQuery('')
              searchRef.current?.focus()
            }}
          >
            Wyczyść wyszukiwanie
          </Button>
        )}
      </div>
    )
  else
    list = groups.map(([heading, rows]) => (
      <div key={heading}>
        <GroupHeading count={rows.length}>{heading}</GroupHeading>
        <ul className="mt-0.5">
          {rows.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              role={role}
              today={today}
              showDay={sort === 'group'}
              pinned={pinnedIds.has(item.activityId)}
              onPin={onPin}
            />
          ))}
        </ul>
      </div>
    ))

  return (
    <section aria-labelledby="blask-upcoming-title" className="blask-panel @container">
      <div className="blask-panel-head flex-wrap">
        <h2 id="blask-upcoming-title" className="blask-panel-title flex items-baseline gap-2">
          Najbliższe
          {status === 'ready' && (
            <span className="blask-num text-sm font-medium text-blask-graphite">
              {shown.length}
            </span>
          )}
        </h2>
        <div role="radiogroup" aria-label="Zakres" className="blask-seg">
          {RANGES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={range === value}
              onClick={() => setRange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-4 pb-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-56">
            <label htmlFor="blask-upcoming-search" className="sr-only">
              Szukaj w terminach i grupach
            </label>
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-blask-graphite">
              <SearchIcon className="size-4" />
            </span>
            <input
              ref={searchRef}
              id="blask-upcoming-search"
              type="search"
              value={query}
              placeholder="Szukaj terminu lub grupy"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query !== '') {
                  event.preventDefault()
                  setQuery('')
                }
              }}
              className="blask-input h-10 rounded-full pr-10 pl-10 text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {query !== '' && (
              <button
                type="button"
                aria-label="Wyczyść wyszukiwanie"
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
                className="blask-icon-btn absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
              >
                <CloseIcon className="size-4" />
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm text-blask-graphite">
            Sortuj
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              className="blask-input h-10 w-auto cursor-pointer rounded-full pr-8 pl-3.5 text-sm text-blask-ink"
            >
              <option value="date">Według dat</option>
              <option value="group">Według grup</option>
            </select>
          </label>
        </div>
        <LineAhead>{list}</LineAhead>
      </div>
    </section>
  )
}
