import { useCallback, useMemo, useState } from 'react'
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
import { EmptyState, LoadingState, Skeleton } from '../../../components/blask/States'
import { meetingWhen, shortDate } from '../courseDates'
import { KIND_ICON, KIND_LABEL } from '../courseKinds'
import { activityHref, useCourseOutlet } from '../courseState'
import { formatPoints } from '../quiz/quizRules'
import {
  cellState,
  entriesById,
  percentOf,
  totalsOf,
  type CellState,
  type Totals,
} from './gradesRules'

/**
 * `/student/groups/:groupId/oceny` (SCRUM-49) as Moodle's "Raport ocen użytkownika": a short
 * line with the course total, then one table of every assignment and quiz grouped by section,
 * with the range, the percentage and the teacher's feedback, and the course total at the bottom.
 * Nobody else's data reaches it: the member endpoint returns the caller's grades only.
 */
export function MyGradesPage() {
  const { groupId, base } = useCourseOutlet()
  const load = useCallback((signal: AbortSignal) => fetchMyGrades(groupId, signal), [groupId])
  const { state, reload } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie ocen…" className="grid gap-3">
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
        <Skeleton className="h-64 w-full" />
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

/** "8,00": grades and percentages with two decimals, as Moodle prints them. */
function two(value: number): string {
  return value.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const STATE_TEXT: Record<Exclude<CellState, 'graded'>, string> = {
  pending: 'Czeka na ocenę',
  missing: 'Brak oddania',
  open: 'Do zdobycia',
}

function MyGradesView({ grades, base }: { grades: MyGrades; base: string }) {
  const [now] = useState(() => Date.now())
  const entries = useMemo(() => entriesById(grades.entries), [grades])
  const items = grades.sections.flatMap((section) => section.items)
  const totals = totalsOf(items, entries)

  const title = (
    <h2 id="blask-grades-title" className="blask-mdl-h2">
      Raport ocen użytkownika
    </h2>
  )
  if (items.length === 0)
    return (
      <section aria-labelledby="blask-grades-title" className="blask-grades">
        {title}
        <p className="blask-grades-empty">W tym kursie nie ma jeszcze ocenianych aktywności.</p>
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

  const graded = items.filter(
    (item) => !item.hidden && cellState(entries.get(item.activityId)) === 'graded',
  )
  const gradedMax = graded.reduce((sum, item) => sum + item.maxPoints, 0)

  return (
    <section aria-labelledby="blask-grades-title" className="blask-grades">
      {title}
      <p className="blask-grades-line">
        Suma w kursie:{' '}
        <strong className="blask-num">
          {formatPoints(totals.earned)} / {formatPoints(totals.max)} pkt
        </strong>{' '}
        (<span className="blask-num">{formatPoints(totals.percent ?? 0)}%</span>)
        {gradedMax > 0 && (
          <>
            {' '}
            · z ocenionych{' '}
            <span className="blask-num">
              {formatPoints(percentOf(totals.earned, gradedMax) ?? 0)}%
            </span>
          </>
        )}
        {totals.pending > 0 && (
          <>
            {' '}
            · czeka na ocenę <span className="blask-num">{formatPoints(totals.pending)} pkt</span>
          </>
        )}
        {totals.open > 0 && (
          <>
            {' '}
            · do zdobycia <span className="blask-num">{formatPoints(totals.open)} pkt</span>
            {next !== null && (
              <>
                , najbliżej{' '}
                <Link to={activityHref(base, next.activityId)} className="blask-mdl-link">
                  {next.title}
                </Link>{' '}
                do {meetingWhen(next.dueAt!, null)}
              </>
            )}
          </>
        )}
        {totals.lost > 0 && (
          <>
            {' '}
            · stracone <span className="blask-num">{formatPoints(totals.lost)} pkt</span>
          </>
        )}
        . <span className="text-blask-graphite">Stan na {shortDate(new Date(now))}.</span>
      </p>

      <div
        className="blask-ur-wrap"
        role="region"
        aria-labelledby="blask-grades-title"
        tabIndex={0}
        data-lenis-prevent
      >
        <table className="blask-ur">
          <thead>
            <tr>
              <th scope="col">Pozycja oceny</th>
              <th scope="col">Ocena</th>
              <th scope="col">Zakres</th>
              <th scope="col">Procent</th>
              <th scope="col">Informacja zwrotna</th>
            </tr>
          </thead>
          {grades.sections.map((section) => (
            <SectionRows key={section.sectionId} section={section} entries={entries} base={base} />
          ))}
          <tfoot>
            <TotalRow label="Suma kursu" totals={totals} />
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function SectionRows({
  section,
  entries,
  base,
}: {
  section: GradeSection
  entries: Map<string, GradeEntry>
  base: string
}) {
  if (section.items.length === 0) return null
  return (
    <tbody>
      <tr className="blask-ur-section">
        <th scope="rowgroup" colSpan={5}>
          {section.title}
        </th>
      </tr>
      {section.items.map((item) => (
        <ItemRow
          key={item.activityId}
          item={item}
          entry={entries.get(item.activityId)}
          base={base}
        />
      ))}
      <TotalRow
        label={`Suma kategorii: ${section.title}`}
        totals={totalsOf(section.items, entries)}
      />
    </tbody>
  )
}

function TotalRow({ label, totals }: { label: string; totals: Totals }) {
  return (
    <tr className="blask-ur-total">
      <th scope="row">{label}</th>
      <td data-label="Ocena" className="blask-num">
        {two(totals.earned)}
      </td>
      <td data-label="Zakres" className="blask-num">
        0–{formatPoints(totals.max)}
      </td>
      <td data-label="Procent" className="blask-num">
        {totals.percent === null ? '–' : `${two(totals.percent)} %`}
      </td>
      <td className="blask-ur-blank" />
    </tr>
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
  const Icon = KIND_ICON[item.kind]
  const points = state === 'graded' ? (entry!.points ?? 0) : null

  let detail: string
  if (state === 'graded')
    detail = `${item.kind === 'quiz' ? 'Rozwiązane' : 'Ocenione'} ${entry!.gradedAt ? shortDate(new Date(entry!.gradedAt)) : ''}${entry!.late ? ', po terminie' : ''}`
  else if (state === 'pending')
    detail = `${STATE_TEXT.pending}, oddane ${meetingWhen(entry!.submittedAt!, null)}${entry!.late ? ', po terminie' : ''}`
  else if (state === 'missing')
    detail = `${STATE_TEXT.missing}, termin minął ${shortDate(new Date(item.dueAt!))}`
  else
    detail =
      item.dueAt !== null
        ? `${STATE_TEXT.open} do ${meetingWhen(item.dueAt, null)}`
        : STATE_TEXT.open

  return (
    <tr data-hidden={item.hidden || undefined}>
      <th scope="row" className="blask-ur-item">
        <Icon className="size-5 flex-none text-blask-graphite" />
        <span className="min-w-0">
          <Link to={href} className="blask-mdl-link">
            <span className="sr-only">{KIND_LABEL[item.kind]}: </span>
            {item.title}
          </Link>
          <span className="blask-ur-detail" data-state={state}>
            {detail}
          </span>
        </span>
      </th>
      <td data-label="Ocena" className="blask-num">
        {points === null ? '–' : two(points)}
      </td>
      <td data-label="Zakres" className="blask-num">
        0–{formatPoints(item.maxPoints)}
      </td>
      <td data-label="Procent" className="blask-num">
        {points === null ? '–' : `${two(percentOf(points, item.maxPoints) ?? 0)} %`}
      </td>
      <td data-label="Informacja zwrotna" className="blask-ur-feedback">
        {entry !== undefined && entry.feedback !== '' ? (
          <>
            <span className="whitespace-pre-line">{entry.feedback}</span>
            {entry.gradedBy !== null && <span className="blask-ur-detail">{entry.gradedBy}</span>}
          </>
        ) : (
          <span aria-hidden="true">&nbsp;</span>
        )}
      </td>
    </tr>
  )
}
