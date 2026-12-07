import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { Link } from 'react-router'
import { isNotAvailable } from '../../../api/client'
import { apiErrorMessage } from '../../../api/errorMessage'
import {
  downloadGradesCsv,
  fetchGradebook,
  type GradeEntry,
  type GradeItem,
  type Gradebook,
} from '../../../api/grades'
import { useApiData } from '../../../api/useApiData'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { SelectField, TextField } from '../../../components/blask/Field'
import { EmptyState, LoadingState, Skeleton } from '../../../components/blask/States'
import { plural } from '../../../format'
import { useShell } from '../../../layout/shellContext'
import { isoDay } from '../courseDates'
import { DownloadIcon } from '../courseIcons'
import { KIND_LABEL } from '../courseKinds'
import { activityHref, useCourseOutlet } from '../courseState'
import { formatPoints } from '../quiz/quizRules'
import { saveBlob } from '../saveBlob'
import {
  averageOf,
  cellState,
  gradeRows,
  gradesFileName,
  itemAverage,
  percentOf,
  sortRows,
  type CellState,
  type GradeRow,
  type RowSort,
} from './gradesRules'
import type { OpenWorkState } from './openWork'

/**
 * `/teacher/groups/:groupId/oceny` (SCRUM-49, from the lab's Oceny gradebook): every student's
 * points in every assignment and quiz, by section, with totals, percentages and the group's
 * averages. A cell opens that student's work (assignment grading, quiz attempt review); the
 * table is read again each time the tab opens, so a grade saved there shows on the way back.
 */
export function GradebookPage() {
  const { groupId, base } = useCourseOutlet()
  const load = useCallback((signal: AbortSignal) => fetchGradebook(groupId, signal), [groupId])
  const { state, reload } = useApiData(load)

  if (state.status === 'loading')
    return (
      <LoadingState label="Ładowanie dziennika ocen…" className="grid gap-4">
        <Skeleton className="h-8 w-64 max-w-full" />
        <div className="blask-panel h-24" />
        <div className="blask-panel grid gap-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </LoadingState>
    )
  if (state.status === 'error' && isNotAvailable(state.error))
    return (
      <EmptyState title="Dziennik ocen nie jest jeszcze dostępny">
        <p>Oceny pojawią się tutaj, gdy serwer zacznie obsługiwać dziennik ocen.</p>
      </EmptyState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać dziennika ocen.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return <GradebookView book={state.data} base={base} />
}

type RowFilter = 'all' | 'missing' | 'pending'

const ROW_FILTERS: readonly [RowFilter, string][] = [
  ['all', 'Wszyscy'],
  ['missing', 'Z brakami'],
  ['pending', 'Do oceny'],
]

const SORTS: readonly [RowSort, string][] = [
  ['name', 'Alfabetycznie'],
  ['totalDesc', 'Najwyższa suma'],
  ['totalAsc', 'Najniższa suma'],
]

const CELL_TEXT: Record<Exclude<CellState, 'graded'>, string> = {
  pending: 'do oceny',
  missing: 'brak',
  open: '–',
}

const CELL_SPOKEN: Record<Exclude<CellState, 'graded'>, string> = {
  pending: 'czeka na ocenę',
  missing: 'brak oddania po terminie',
  open: 'bez oceny',
}

function points(value: number | null) {
  return value === null ? '–' : formatPoints(value)
}

function percent(value: number | null) {
  return value === null ? '–' : `${formatPoints(value)}%`
}

/** Where a cell leads: the assignment's grading dialog or the quiz attempt's review. */
function workState(item: GradeItem, studentId: string, entry: GradeEntry | undefined) {
  if (item.kind === 'assignment') return { gradeStudentId: studentId } satisfies OpenWorkState
  return entry?.attemptId ? ({ quizAttemptId: entry.attemptId } satisfies OpenWorkState) : null
}

function GradebookView({ book, base }: { book: Gradebook; base: string }) {
  const { notify } = useShell()
  const tableRef = useRef<HTMLTableElement>(null)
  const [query, setQuery] = useState('')
  const [rowFilter, setRowFilter] = useState<RowFilter>('all')
  const [sectionId, setSectionId] = useState('')
  const [sort, setSort] = useState<RowSort>('name')
  const [pos, setPos] = useState({ row: 0, col: 0 })
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const rows = useMemo(() => gradeRows(book), [book])
  const allItems = useMemo(() => book.sections.flatMap((section) => section.items), [book])
  const sections = sectionId
    ? book.sections.filter((section) => section.sectionId === sectionId)
    : book.sections
  const items = sections.flatMap((section) => section.items)
  const courseMax = rows[0]?.totals.max ?? 0

  const stats = useMemo(() => {
    const pendingByItem = new Map<string, number>()
    let pending = 0
    let missing = 0
    for (const row of rows)
      for (const item of allItems) {
        const state = cellState(row.entries.get(item.activityId))
        if (state === 'pending') {
          pending++
          pendingByItem.set(item.activityId, (pendingByItem.get(item.activityId) ?? 0) + 1)
        } else if (state === 'missing') missing++
      }
    return {
      pending,
      missing,
      pendingByItem,
      average: averageOf(rows.map((row) => row.totals.earned)),
    }
  }, [rows, allItems])

  const needle = query.trim().toLocaleLowerCase('pl')
  const shown = sortRows(
    rows.filter((row) => {
      if (
        needle !== '' &&
        !row.student.displayName.toLocaleLowerCase('pl').includes(needle) &&
        !row.student.login.toLocaleLowerCase('pl').includes(needle)
      )
        return false
      if (rowFilter === 'all') return true
      const wanted = rowFilter === 'missing' ? 'missing' : 'pending'
      return items.some((item) => cellState(row.entries.get(item.activityId)) === wanted)
    }),
    sort,
  )

  const focusRow = Math.min(pos.row, Math.max(0, shown.length - 1))
  const focusCol = Math.min(pos.col, Math.max(0, items.length - 1))

  const moveTo = (row: number, col: number) => {
    const next = {
      row: Math.max(0, Math.min(shown.length - 1, row)),
      col: Math.max(0, Math.min(items.length - 1, col)),
    }
    setPos(next)
    tableRef.current?.querySelector<HTMLElement>(`[data-cell="${next.row}:${next.col}"]`)?.focus()
  }

  const onCellKey = (event: KeyboardEvent<HTMLAnchorElement>, row: number, col: number) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [row - 1, col],
      ArrowDown: [row + 1, col],
      ArrowLeft: [row, col - 1],
      ArrowRight: [row, col + 1],
      Home: [row, 0],
      End: [row, items.length - 1],
    }
    const move = moves[event.key]
    if (move === undefined) return
    event.preventDefault()
    moveTo(...move)
  }

  async function exportCsv() {
    setExporting(true)
    setExportError(null)
    try {
      const name = gradesFileName(book.groupName, isoDay(new Date()))
      saveBlob(await downloadGradesCsv(book.groupId), name)
      notify(`Pobrano plik ${name}.`)
    } catch (caught) {
      setExportError(apiErrorMessage(caught))
    } finally {
      setExporting(false)
    }
  }

  const pendingItems = allItems
    .filter((item) => (stats.pendingByItem.get(item.activityId) ?? 0) > 0)
    .slice(0, 6)
  const clearFilters = () => {
    setQuery('')
    setRowFilter('all')
    setSectionId('')
  }

  return (
    <section
      aria-labelledby="blask-gradebook-title"
      className="blask-gradebook grid grid-cols-[minmax(0,1fr)] gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2
            id="blask-gradebook-title"
            className="blask-display text-[clamp(1.5rem,2.4vw,2rem)] leading-tight tracking-[-0.02em]"
          >
            Dziennik ocen
          </h2>
          <p className="mt-1 text-sm text-blask-graphite">
            <span className="blask-num">{rows.length}</span>{' '}
            {plural(rows.length, 'student', 'studentów', 'studentów')},{' '}
            <span className="blask-num">{allItems.length}</span>{' '}
            {plural(
              allItems.length,
              'oceniana aktywność',
              'oceniane aktywności',
              'ocenianych aktywności',
            )}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          busy={exporting}
          busyLabel="Pobieranie…"
          disabled={allItems.length === 0 || rows.length === 0}
          onClick={() => void exportCsv()}
        >
          <DownloadIcon className="size-4" />
          Pobierz CSV
        </Button>
      </div>
      {exportError !== null && (
        <BlaskNotice tone="error" title="Nie udało się pobrać pliku CSV.">
          <p className="text-sm">{exportError}</p>
        </BlaskNotice>
      )}

      {allItems.length === 0 ? (
        <p className="blask-panel px-6 py-10 text-center text-blask-graphite">
          W tym kursie nie ma jeszcze ocenianych aktywności. Zadania i testy z punktami pojawią się
          tutaj.
        </p>
      ) : (
        <>
          <div className="blask-panel blask-gb-stats">
            <button
              type="button"
              aria-pressed={rowFilter === 'pending'}
              disabled={stats.pending === 0}
              onClick={() => setRowFilter((current) => (current === 'pending' ? 'all' : 'pending'))}
              className="blask-gb-stat"
            >
              <span className="text-sm text-blask-graphite">Do oceny</span>
              <span className="blask-display blask-num text-2xl leading-none text-blask-iris">
                {stats.pending}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={rowFilter === 'missing'}
              disabled={stats.missing === 0}
              onClick={() => setRowFilter((current) => (current === 'missing' ? 'all' : 'missing'))}
              className="blask-gb-stat"
            >
              <span className="text-sm text-blask-graphite">
                <span className="@min-[36rem]:hidden">Braki</span>
                <span className="hidden @min-[36rem]:inline">Brak oddania po terminie</span>
              </span>
              <span className="blask-display blask-num text-2xl leading-none text-blask-raspberry">
                {stats.missing}
              </span>
            </button>
            <div className="blask-gb-stat">
              <span className="text-sm text-blask-graphite">
                Średnia<span className="hidden @min-[36rem]:inline"> grupy</span>
              </span>
              <span className="blask-num text-blask-graphite">
                <span className="blask-display text-2xl leading-none text-blask-ink">
                  {points(stats.average)}
                </span>{' '}
                / {formatPoints(courseMax)}
              </span>
            </div>
            {pendingItems.length > 0 && (
              <p className="blask-gb-pending text-sm text-blask-graphite">
                Do oceny:
                {pendingItems.map((item) => (
                  <Link
                    key={item.activityId}
                    to={activityHref(base, item.activityId)}
                    className="blask-gr-chip no-underline hover:underline"
                    data-tone="pending"
                  >
                    <span className="max-w-[12rem] truncate">{item.title}</span>
                    <span className="blask-gr-count blask-num">
                      <span className="sr-only">, do oceny: </span>
                      {stats.pendingByItem.get(item.activityId)}
                    </span>
                  </Link>
                ))}
              </p>
            )}
          </div>

          <div className="blask-panel">
            <div className="flex flex-wrap items-end gap-2 px-4 py-3.5 @min-[40rem]:px-5">
              <TextField
                label="Szukaj studenta"
                labelHidden
                type="search"
                placeholder="Imię, nazwisko lub login"
                autoComplete="off"
                className="w-full @min-[40rem]:w-72"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div role="radiogroup" aria-label="Pokaż studentów" className="blask-seg">
                {ROW_FILTERS.map(([id, text]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={rowFilter === id}
                    onClick={() => setRowFilter(id)}
                  >
                    {text}
                  </button>
                ))}
              </div>
              {book.sections.length > 1 && (
                <SelectField
                  label="Sekcja"
                  labelHidden
                  className="w-full @min-[40rem]:w-56"
                  value={sectionId}
                  onChange={(event) => {
                    setSectionId(event.target.value)
                    setPos({ row: 0, col: 0 })
                  }}
                >
                  <option value="">Wszystkie sekcje</option>
                  {book.sections.map((section) => (
                    <option key={section.sectionId} value={section.sectionId}>
                      {section.title}
                    </option>
                  ))}
                </SelectField>
              )}
              <SelectField
                label="Kolejność"
                labelHidden
                className="w-full @min-[40rem]:w-48"
                value={sort}
                onChange={(event) => setSort(event.target.value as RowSort)}
              >
                {SORTS.map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </SelectField>
            </div>

            <p
              id="blask-gradebook-help"
              className="border-t border-(--blask-divider) px-4 py-2.5 text-sm text-blask-graphite @min-[40rem]:px-5"
            >
              Kliknij komórkę, żeby otworzyć pracę studenta: zadanie do oceny albo przegląd
              podejścia do testu. Strzałki przenoszą między komórkami.
            </p>

            {shown.length === 0 ? (
              <div className="border-t border-(--blask-divider) px-6 py-12 text-center">
                <p className="font-semibold">
                  {rows.length === 0
                    ? 'W grupie nie ma jeszcze studentów.'
                    : 'Nikt nie pasuje do tych filtrów.'}
                </p>
                {rows.length > 0 && (
                  <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                    Wyczyść filtry
                  </Button>
                )}
              </div>
            ) : (
              <div data-lenis-prevent className="blask-gb-scroll">
                <table
                  ref={tableRef}
                  aria-label={`Dziennik ocen: ${book.groupName}`}
                  aria-describedby="blask-gradebook-help"
                  className="blask-gb"
                >
                  <thead>
                    <tr>
                      <th scope="col" rowSpan={2} className="blask-gb-name">
                        Student{' '}
                        <span className="blask-num font-normal text-blask-graphite">
                          {shown.length}
                        </span>
                      </th>
                      {sections.map((section) => (
                        <th
                          key={section.sectionId}
                          scope="colgroup"
                          colSpan={section.items.length + 1}
                          className="blask-gb-start"
                        >
                          <span className="block max-w-[24rem] truncate">{section.title}</span>
                        </th>
                      ))}
                      <th scope="col" rowSpan={2} className="blask-gb-total">
                        Razem
                        <span className="blask-num block text-xs font-normal text-blask-graphite">
                          / {formatPoints(courseMax)}
                        </span>
                      </th>
                    </tr>
                    <tr>
                      {sections.flatMap((section) => [
                        ...section.items.map((item, index) => (
                          <th
                            key={item.activityId}
                            scope="col"
                            className={index === 0 ? 'blask-gb-start' : undefined}
                          >
                            <Link
                              to={activityHref(base, item.activityId)}
                              title={`${KIND_LABEL[item.kind]}: ${item.title}${item.hidden ? ' (ukryte, nie liczy się do sumy)' : ''}`}
                              className="blask-gb-head-link"
                              data-hidden={item.hidden || undefined}
                            >
                              <span className="blask-gb-head-title">
                                <span className="sr-only">{KIND_LABEL[item.kind]}: </span>
                                {item.title}
                                {item.hidden && (
                                  <span className="sr-only">, ukryte, nie liczy się do sumy</span>
                                )}
                              </span>
                              <span className="blask-num text-xs font-normal text-blask-graphite">
                                / {formatPoints(item.maxPoints)}
                                {(stats.pendingByItem.get(item.activityId) ?? 0) > 0 && (
                                  <span className="ml-1 font-semibold text-blask-iris">
                                    <span className="sr-only">, do oceny: </span>
                                    {stats.pendingByItem.get(item.activityId)}
                                  </span>
                                )}
                              </span>
                            </Link>
                          </th>
                        )),
                        <th
                          key={`sum-${section.sectionId}`}
                          scope="col"
                          className="blask-gb-sum text-xs"
                        >
                          Suma
                          <span className="blask-num block font-normal text-blask-graphite">
                            / {formatPoints(rows[0]?.sections.get(section.sectionId)?.max ?? 0)}
                          </span>
                        </th>,
                      ])}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row, r) => (
                      <GradebookRow
                        key={row.student.studentId}
                        row={row}
                        rowIndex={r}
                        sections={sections}
                        base={base}
                        focus={r === focusRow ? focusCol : -1}
                        onFocusCell={(col) => setPos({ row: r, col })}
                        onCellKey={onCellKey}
                      />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" className="blask-gb-name">
                        Średnia grupy
                      </th>
                      {sections.flatMap((section) => [
                        ...section.items.map((item, index) => (
                          <td
                            key={item.activityId}
                            className={`blask-num ${index === 0 ? 'blask-gb-start' : ''}`}
                          >
                            {points(itemAverage(rows, item.activityId))}
                          </td>
                        )),
                        <td key={`sum-${section.sectionId}`} className="blask-gb-sum blask-num">
                          {points(
                            averageOf(
                              rows.map((row) => row.sections.get(section.sectionId)?.earned ?? 0),
                            ),
                          )}
                        </td>,
                      ])}
                      <td className="blask-gb-total blask-num text-right">
                        {points(stats.average)}
                        <span className="block text-xs font-normal text-blask-graphite">
                          {percent(
                            stats.average === null ? null : percentOf(stats.average, courseMax),
                          )}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 text-sm text-blask-graphite @min-[40rem]:px-5">
              <li className="flex items-center gap-2">
                <span className="blask-gr-chip" data-tone="pending">
                  do oceny
                </span>
                oddane, czeka na ocenę
              </li>
              <li className="flex items-center gap-2">
                <span className="blask-gr-chip" data-tone="missing">
                  brak
                </span>
                nie oddano, termin minął
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="blask-gb-late-dot" />
                oddane po terminie
              </li>
              <li className="flex items-center gap-2">
                <span className="blask-gr-chip">–</span>
                jeszcze przed terminem
              </li>
            </ul>
          </div>
        </>
      )}
    </section>
  )
}

function GradebookRow({
  row,
  rowIndex,
  sections,
  base,
  focus,
  onFocusCell,
  onCellKey,
}: {
  row: GradeRow
  rowIndex: number
  sections: Gradebook['sections']
  base: string
  /** The column whose cell is in the tab order, -1 for none in this row. */
  focus: number
  onFocusCell: (col: number) => void
  onCellKey: (event: KeyboardEvent<HTMLAnchorElement>, row: number, col: number) => void
}) {
  const { student, entries, totals } = row
  // The first column index of each section among the item cells (sums are not cells).
  const starts = sections.map((_, at) =>
    sections.slice(0, at).reduce((count, section) => count + section.items.length, 0),
  )
  return (
    <tr>
      <th scope="row" className="blask-gb-name font-normal">
        <span className="block truncate font-semibold text-blask-ink">{student.displayName}</span>
        <span className="block truncate text-xs text-blask-graphite">{student.login}</span>
      </th>
      {sections.flatMap((section, sectionIndex) => [
        ...section.items.map((item, index) => {
          const cell = starts[sectionIndex]! + index
          const entry = entries.get(item.activityId)
          const state = cellState(entry)
          const text = state === 'graded' ? formatPoints(entry!.points ?? 0) : CELL_TEXT[state]
          const spoken =
            state === 'graded'
              ? `${text} z ${formatPoints(item.maxPoints)} pkt`
              : CELL_SPOKEN[state]
          const ratio =
            state === 'graded' && item.maxPoints ? (entry!.points ?? 0) / item.maxPoints : 0
          return (
            <td key={item.activityId} className={index === 0 ? 'blask-gb-start' : undefined}>
              <Link
                to={activityHref(base, item.activityId)}
                state={workState(item, student.studentId, entry)}
                data-cell={`${rowIndex}:${cell}`}
                data-state={state}
                data-hidden={item.hidden || undefined}
                tabIndex={cell === focus ? 0 : -1}
                aria-label={`${student.displayName}, ${item.title}: ${spoken}${entry?.late ? ', oddane po terminie' : ''}`}
                style={{ '--ratio': ratio } as CSSProperties}
                onFocus={() => onFocusCell(cell)}
                onKeyDown={(event) => onCellKey(event, rowIndex, cell)}
                className="blask-gb-cell"
              >
                {text}
                {entry?.late && <span aria-hidden="true" className="blask-gb-late-dot" />}
              </Link>
            </td>
          )
        }),
        <td key={`sum-${section.sectionId}`} className="blask-gb-sum blask-num">
          {formatPoints(row.sections.get(section.sectionId)?.earned ?? 0)}
        </td>,
      ])}
      <td className="blask-gb-total">
        <span className="flex items-baseline justify-end gap-2">
          <span className="blask-num font-semibold text-blask-ink">
            {formatPoints(totals.earned)}
          </span>
          <span className="blask-num text-xs text-blask-graphite">{percent(totals.percent)}</span>
        </span>
        <span
          aria-hidden="true"
          className="blask-gr-bar mt-1"
          style={
            {
              '--blask-bar': `${totals.percent ?? 0}%`,
              '--blask-bar-h': '3px',
            } as CSSProperties
          }
        >
          <span className="blask-gr-bar__fill" />
        </span>
      </td>
    </tr>
  )
}
