import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { isNotAvailable } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import {
  fetchMyGrades,
  type GradeEntry,
  type GradeItem,
  type GradeSection,
  type MyGrades,
} from '../../../api/grades'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { ChevronIcon } from '../../../components/blask/icons'
import { EmptyState, LoadingState, Skeleton } from '../../../components/blask/States'
import { plural } from '../../../format'
import { meetingWhen, shortDate } from '../courseDates'
import { KindTile } from '../CourseParts'
import { activityHref, useCourseOutlet } from '../courseState'
import { formatPoints } from '../quiz/quizRules'
import { cellState, entriesById, percentOf, totalsOf, type CellState } from './gradesRules'

/**
 * `/student/groups/:groupId/oceny` (SCRUM-49, from the lab's Oceny report): the student's own
 * points in every assignment and quiz of the course, by section, with the course total and
 * percentage, each item's status and the teacher's feedback. Nobody else's data reaches it: the
 * member endpoint returns the caller's grades only.
 */
export function MyGradesPage() {
  const { groupId, base } = useCourseOutlet()
  const load = useCallback((signal: AbortSignal) => fetchMyGrades(groupId, signal), [groupId])
  const { state, reload } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie ocen…" className="grid gap-4">
        <Skeleton className="h-8 w-56 max-w-full" />
        <div className="blask-panel h-36" />
        <div className="blask-panel grid gap-3 p-6">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </LoadingState>
    )
  if (state.status === 'error' && isNotAvailable(state.error))
    return (
      <EmptyState title="Oceny nie są jeszcze dostępne">
        <p>Twoje oceny pojawią się tutaj, gdy serwer zacznie obsługiwać dziennik ocen.</p>
      </EmptyState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać ocen.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return <MyGradesView grades={state.data} base={base} />
}

type ItemFilter = 'all' | 'graded' | 'pending' | 'open'

const ITEM_FILTERS: readonly [ItemFilter, string][] = [
  ['all', 'Wszystko'],
  ['graded', 'Ocenione'],
  ['pending', 'Czeka na ocenę'],
  ['open', 'Do zdobycia'],
]

const SEGMENTS = [
  ['earned', 'Zdobyte'],
  ['pending', 'Czeka na ocenę'],
  ['open', 'Do zdobycia'],
  ['lost', 'Stracone'],
] as const

const CHIP: Record<Exclude<CellState, 'graded'>, string> = {
  pending: 'Czeka na ocenę',
  missing: 'Brak',
  open: 'Do zdobycia',
}

function pts(value: number) {
  return `${formatPoints(value)} pkt`
}

function MyGradesView({ grades, base }: { grades: MyGrades; base: string }) {
  const [filter, setFilter] = useState<ItemFilter>('all')
  const [now] = useState(() => Date.now())
  const entries = useMemo(() => entriesById(grades.entries), [grades])
  const items = grades.sections.flatMap((section) => section.items)
  const totals = totalsOf(items, entries)

  const title = (
    <h2
      id="blask-grades-title"
      className="blask-display text-[clamp(1.5rem,2.4vw,2rem)] leading-tight tracking-[-0.02em]"
    >
      Twoje oceny
    </h2>
  )
  if (items.length === 0)
    return (
      <section aria-labelledby="blask-grades-title" className="grid gap-5">
        {title}
        <p className="blask-panel px-6 py-10 text-center text-blask-graphite">
          W tym kursie nie ma jeszcze ocenianych aktywności.
        </p>
      </section>
    )

  // What is due soonest among what can still be earned.
  let next: GradeItem | null = null
  for (const item of items)
    if (
      cellState(entries.get(item.activityId)) === 'open' &&
      item.dueAt !== null &&
      Date.parse(item.dueAt) > now &&
      (next === null || item.dueAt < next.dueAt!)
    )
      next = item

  const graded = items.filter((item) => cellState(entries.get(item.activityId)) === 'graded')
  const gradedMax = graded.reduce((sum, item) => sum + item.maxPoints, 0)

  return (
    <section aria-labelledby="blask-grades-title" className="blask-grades">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        {title}
        <p className="text-sm text-blask-graphite">Stan na {shortDate(new Date(now))}</p>
      </div>

      <div className="blask-grades-layout">
        <div className="blask-gr-rail">
          <div className="blask-panel blask-gr-summary">
            <div>
              <p className="text-sm text-blask-graphite">Suma w kursie</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="blask-display blask-num text-[clamp(2.75rem,5vw,4rem)] leading-[0.9] tracking-[-0.03em] text-blask-ink">
                  {formatPoints(totals.earned)}
                </span>
                <span className="blask-num text-lg text-blask-graphite">/ {pts(totals.max)}</span>
              </p>
              <p className="mt-2 text-sm text-blask-graphite">
                <span className="blask-num font-semibold text-blask-ink">
                  {formatPoints(totals.percent ?? 0)}%
                </span>{' '}
                całego kursu
                {gradedMax > 0 && (
                  <>
                    , z ocenionych{' '}
                    <span className="blask-num font-semibold text-blask-ink">
                      {formatPoints(percentOf(totals.earned, gradedMax) ?? 0)}%
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="grid min-w-0 gap-3">
              <div
                role="img"
                aria-label={`Z ${pts(totals.max)}: ${SEGMENTS.map(([id, label]) => `${label.toLowerCase()} ${formatPoints(totals[id])}`).join(', ')}.`}
                className="blask-gr-meter"
              >
                {SEGMENTS.filter(([id]) => totals[id] > 0).map(([id]) => (
                  <span
                    key={id}
                    data-seg={id}
                    style={{ '--blask-share': totals[id] } as CSSProperties}
                  />
                ))}
              </div>
              <ul className="blask-gr-legend">
                {SEGMENTS.map(([id, label]) => (
                  <li key={id}>
                    <span aria-hidden="true" className="blask-gr-swatch" data-seg={id} />
                    <span>{label}</span>
                    <span className="blask-num font-semibold text-blask-ink">
                      {formatPoints(totals[id])}
                    </span>
                  </li>
                ))}
              </ul>
              {totals.open > 0 && (
                <p className="text-sm leading-relaxed">
                  Do zdobycia jeszcze <strong className="blask-num">{pts(totals.open)}</strong>
                  {next !== null && (
                    <>
                      ; najbliżej{' '}
                      <Link
                        to={activityHref(base, next.activityId)}
                        className="font-semibold text-blask-cobalt-deep underline decoration-blask-peri hover:decoration-current"
                      >
                        {next.title}
                      </Link>{' '}
                      do {meetingWhen(next.dueAt!, null)}
                    </>
                  )}
                  .
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="blask-grades-main">
          <div role="radiogroup" aria-label="Pokaż oceny" className="flex flex-wrap gap-1">
            {ITEM_FILTERS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={filter === id}
                onClick={() => setFilter(id)}
                className="blask-pill"
              >
                {label}
              </button>
            ))}
          </div>
          {grades.sections.map((section) => (
            <SectionBlock
              key={section.sectionId}
              section={section}
              entries={entries}
              filter={filter}
              base={base}
            />
          ))}
          {filter !== 'all' &&
            items.every((item) => cellState(entries.get(item.activityId)) !== filter) && (
              <p className="blask-panel px-6 py-8 text-center text-blask-graphite">
                Nic w tym widoku.
              </p>
            )}
        </div>
      </div>
    </section>
  )
}

function SectionBlock({
  section,
  entries,
  filter,
  base,
}: {
  section: GradeSection
  entries: Map<string, GradeEntry>
  filter: ItemFilter
  base: string
}) {
  const totals = totalsOf(section.items, entries)
  const shown = section.items.filter(
    (item) => filter === 'all' || cellState(entries.get(item.activityId)) === filter,
  )
  if (shown.length === 0) return null
  const count = section.items.length

  return (
    <details open className="blask-gr-cat blask-panel overflow-hidden">
      <summary className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 focus-visible:outline-offset-[-3px] @min-[36rem]:grid-cols-[minmax(0,1fr)_minmax(8rem,14rem)_auto_auto] @min-[36rem]:px-5">
        <h3 className="blask-panel-title min-w-0 truncate">
          {section.title}
          <span className="ml-2 text-sm font-normal text-blask-graphite">
            {count} {plural(count, 'element', 'elementy', 'elementów')}
          </span>
        </h3>
        <span
          role="progressbar"
          aria-label={`${section.title}: zdobyte punkty`}
          aria-valuemin={0}
          aria-valuemax={totals.max}
          aria-valuenow={totals.earned}
          className="blask-gr-bar col-span-full row-start-2 @min-[36rem]:col-auto @min-[36rem]:row-auto"
          style={{ '--blask-bar': `${totals.percent ?? 0}%` } as CSSProperties}
        >
          <span className="blask-gr-bar__fill" />
        </span>
        <span className="blask-num text-right font-semibold">
          {formatPoints(totals.earned)}
          <span className="font-normal text-blask-graphite"> / {formatPoints(totals.max)}</span>
        </span>
        <ChevronIcon className="blask-gr-caret hidden size-5 text-blask-graphite @min-[36rem]:block" />
      </summary>
      <ul>
        {shown.map((item) => (
          <ItemRow
            key={item.activityId}
            item={item}
            entry={entries.get(item.activityId)}
            base={base}
          />
        ))}
      </ul>
    </details>
  )
}

function ItemRow({
  item,
  entry,
  base,
}: {
  item: GradeItem
  entry: GradeEntry | undefined
  base: string
}) {
  const state = cellState(entry)
  const href = activityHref(base, item.activityId)
  const late = entry?.late ? ', po terminie' : ''

  let line: string
  if (state === 'graded')
    line =
      item.kind === 'quiz'
        ? `rozwiązane ${entry!.gradedAt ? shortDate(new Date(entry!.gradedAt)) : ''}`
        : `oceniono ${entry!.gradedAt ? shortDate(new Date(entry!.gradedAt)) : ''}${entry!.gradedBy ? `, ${entry!.gradedBy}` : ''}${late}`
  else if (state === 'pending') line = `oddane ${meetingWhen(entry!.submittedAt!, null)}${late}`
  else if (state === 'missing')
    line = `nie oddano, termin minął ${shortDate(new Date(item.dueAt!))}`
  else line = item.dueAt !== null ? `do ${meetingWhen(item.dueAt, null)}` : 'bez terminu'

  const ratio = state === 'graded' && item.maxPoints ? (entry!.points ?? 0) / item.maxPoints : 0

  return (
    <li className="blask-gr-item">
      <span className="blask-gr-item__tile">
        <KindTile kind={item.kind} size="sm" />
      </span>
      <Link
        to={href}
        className="blask-gr-item__title block truncate font-semibold text-blask-ink no-underline hover:text-blask-cobalt-deep hover:underline"
      >
        {item.title}
      </Link>
      <p className="blask-gr-item__meta text-sm text-blask-graphite">{line}</p>
      <span
        aria-hidden="true"
        className="blask-gr-bar blask-gr-item__bar"
        style={{ '--blask-bar': `${ratio * 100}%` } as CSSProperties}
      >
        <span className="blask-gr-bar__fill" />
      </span>
      <span className="blask-gr-item__score flex justify-end text-right">
        {state === 'graded' ? (
          <span className="blask-num">
            <span className="text-lg font-semibold text-blask-ink">
              {formatPoints(entry!.points ?? 0)}
            </span>
            <span className="text-blask-graphite"> / {formatPoints(item.maxPoints)}</span>
          </span>
        ) : (
          <span className="grid justify-items-end gap-1">
            <span className="blask-gr-chip" data-tone={state}>
              {CHIP[state]}
            </span>
            <span className="blask-num text-xs text-blask-graphite">{pts(item.maxPoints)}</span>
          </span>
        )}
      </span>
      {entry !== undefined && entry.feedback !== '' && (
        <figure className="blask-gr-note blask-gr-item__note text-sm">
          <blockquote className="leading-relaxed whitespace-pre-line">
            „{entry.feedback}”
          </blockquote>
          <figcaption className="mt-1 flex flex-wrap gap-x-3 text-xs text-blask-graphite">
            {entry.gradedBy !== null && <span>Komentarz: {entry.gradedBy}</span>}
            <Link to={href} className="font-semibold text-blask-cobalt-deep">
              Zobacz pracę i ocenę
            </Link>
          </figcaption>
        </figure>
      )}
    </li>
  )
}
