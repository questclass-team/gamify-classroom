import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Link } from 'react-router'
import type { AgendaItem, Note } from '../../api/kokpit'
import type { Role } from '../../api/types'
import { Button } from '../../components/blask/Button'
import { CloseIcon } from '../../components/blask/icons'
import { gsap } from '../../lib/gsap'
import { useLenis } from '../../lib/lenis'
import { prefersReducedMotion } from '../../lib/useReducedMotion'
import { dayDate, isoDay } from '../course/courseDates'
import {
  WEEKDAYS,
  WEEKDAYS_FULL,
  addDays,
  clock,
  dayAria,
  dayContents,
  fullDayLabel,
  keyMove,
  monthGrid,
  monthLabel,
  monthsCovering,
  weekLabel,
  weekOf,
} from './agenda'
import { DayAgenda, DayMarks, GroupFilter, type CalendarState } from './CalendarParts'
import { ChevronLeftIcon, ChevronRightIcon } from './kokpitIcons'
import { AGENDA_KIND, activityHref, groupColors, type KokpitGroup } from './kokpitParts'

type View = 'month' | 'week'

const NARROW = '(max-width: 639px)'

function subscribeNarrow(listener: () => void) {
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/** The card's box as a clip-path over the viewport: where the full view grows from and returns to. */
function cardInset(box: DOMRect) {
  const top = Math.max(0, box.top)
  const right = Math.max(0, innerWidth - box.right)
  const bottom = Math.max(0, innerHeight - box.bottom)
  return `inset(${top}px ${right}px ${bottom}px ${Math.max(0, box.left)}px round 24px)`
}

/** One line in a month cell: the group's light, the title. */
function CellItem({ item }: { item: AgendaItem }) {
  const { mark } = groupColors(item.groupId)
  return (
    <span
      className="blask-calfull__item"
      style={{ background: `color-mix(in srgb, ${mark} 15%, transparent)` }}
    >
      <span
        aria-hidden="true"
        data-due={AGENDA_KIND[item.kind].node === 'due' || undefined}
        className="blask-calfull__dot"
        style={{ background: mark }}
      />
      <span className="truncate">{item.title}</span>
    </span>
  )
}

/** A week column's whole entry: nothing is cut, the column grows. */
function WeekItem({ item, role }: { item: AgendaItem; role: Role }) {
  const { mark, ink } = groupColors(item.groupId)
  const time = clock(item.at)
  return (
    <li
      className="rounded-[10px] px-2.5 py-2 text-[0.8125rem] leading-snug"
      style={{
        background: `color-mix(in srgb, ${mark} 13%, transparent)`,
        order: Number(time.replace(':', '')),
      }}
    >
      <span className="blask-num block font-semibold">{time}</span>
      <Link
        to={activityHref(role, item.groupId, item.activityId)}
        className="blask-agenda-link mt-0.5 block font-semibold text-blask-ink"
      >
        {item.title}
      </Link>
      <span
        className="mt-0.5 block truncate font-medium"
        style={{ color: ink }}
        title={item.groupName}
      >
        {item.groupName}
      </span>
    </li>
  )
}

/**
 * Kalendarz, full screen (ported from the lab): a modal dialog that grows out of the card
 * (clip-path from the card's box to the viewport). A big month grid with titles, or a week of
 * whole entries, beside the day agenda; phones get a sheet with a week strip and the agenda.
 */
export function CalendarFull({
  state,
  items,
  notes,
  groups,
  role,
  today,
  ensure,
  origin,
  onClose,
}: {
  state: CalendarState
  /** Already filtered by the group. */
  items: readonly AgendaItem[]
  notes: readonly Note[]
  groups: readonly KokpitGroup[]
  role: Role
  today: string
  ensure: (months: readonly string[]) => void
  origin: RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const { month, selected, group, setGroup, select, shiftMonth } = state
  const narrow = useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW).matches,
    () => false,
  )
  const lenis = useLenis()
  const [view, setView] = useState<View>('month')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const focusPending = useRef(false)
  const closing = useRef(false)
  const titleId = useId()

  const week = narrow || view === 'week'
  const selectedDate = dayDate(selected)
  const days = week ? weekOf(selectedDate) : monthGrid(month)
  const period = week ? weekLabel(days) : monthLabel(month)
  const monthsKey = monthsCovering(days[0]!, days.at(-1)!).join()

  // A week may reach into a month the card has not loaded.
  useEffect(() => {
    ensure(monthsKey.split(','))
  }, [ensure, monthsKey])

  // Open: modal, page scroll held, the panel grows from the card (or rises as a sheet).
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const panel = panelRef.current
    if (dialog === null || panel === null) return
    if (!dialog.open) dialog.showModal()
    lenis?.stop()
    panel.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus({ preventScroll: true })
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) return
      const box = origin.current?.getBoundingClientRect()
      if (narrow || box === undefined) {
        gsap.fromTo(panel, { yPercent: 100 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' })
        return
      }
      gsap.fromTo(
        panel,
        { clipPath: cardInset(box) },
        {
          clipPath: 'inset(0px 0px 0px 0px round 0px)',
          duration: 0.8,
          ease: 'expo.out',
          clearProps: 'clipPath',
        },
      )
      gsap.fromTo(
        panel.querySelectorAll('[data-full-part]'),
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.8, stagger: 0.05, delay: 0.12, ease: 'expo.out' },
      )
    }, panel)
    return () => {
      ctx.revert()
      lenis?.start()
      if (dialog.open) dialog.close()
    }
    // Runs once per opening; `narrow`, `lenis` and `origin` are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    panelRef.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus()
  }, [selected, month, view, narrow])

  const close = () => {
    if (closing.current) return
    closing.current = true
    const panel = panelRef.current
    const box = origin.current?.getBoundingClientRect()
    if (panel === null || prefersReducedMotion()) return onClose()
    if (narrow || box === undefined) {
      gsap.to(panel, { yPercent: 100, duration: 0.45, ease: 'power3.in', onComplete: onClose })
      return
    }
    gsap.to(panel, {
      clipPath: cardInset(box),
      opacity: 0,
      duration: 0.5,
      ease: 'power3.inOut',
      onComplete: onClose,
    })
  }

  const onDaysKey = (event: KeyboardEvent<HTMLElement>) => {
    const target = keyMove(event.key, selectedDate)
    if (target === null) return
    event.preventDefault()
    focusPending.current = true
    select(target)
  }

  const shift = (step: number) => {
    if (week) select(addDays(selectedDate, step * 7))
    else shiftMonth(step)
  }

  const agenda = dayContents(selected, items, notes)

  const dayButton = (date: Date, className: string, children: ReactNode) => {
    const key = isoDay(date)
    const contents = dayContents(key, items, notes)
    const isToday = key === today
    return (
      <button
        type="button"
        data-day={key}
        tabIndex={key === selected ? 0 : -1}
        aria-pressed={key === selected}
        aria-current={isToday ? 'date' : undefined}
        aria-label={dayAria(date, isToday, contents.items.length, contents.notes.length)}
        onClick={() => select(date)}
        data-today={isToday || undefined}
        data-outside={(!week && date.getMonth() !== month.getMonth()) || undefined}
        className={className}
      >
        {children}
      </button>
    )
  }

  const nav = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={week ? 'Poprzedni tydzień' : 'Poprzedni miesiąc'}
        onClick={() => shift(-1)}
        className="blask-icon-btn"
      >
        <ChevronLeftIcon className="size-[18px]" />
      </button>
      <Button variant="quiet" size="sm" onClick={() => select(dayDate(today))}>
        Dziś
      </Button>
      <button
        type="button"
        aria-label={week ? 'Następny tydzień' : 'Następny miesiąc'}
        onClick={() => shift(1)}
        className="blask-icon-btn"
      >
        <ChevronRightIcon className="size-[18px]" />
      </button>
    </div>
  )

  const agendaPanel = (
    <section aria-labelledby={`${titleId}-day`} data-full-part className="blask-calfull__agenda">
      <h3 id={`${titleId}-day`} className="font-semibold" aria-live="polite">
        {fullDayLabel(selectedDate)}
        {selected === today && <span className="font-normal text-blask-graphite">, dziś</span>}
      </h3>
      <DayAgenda items={agenda.items} notes={agenda.notes} role={role} />
    </section>
  )

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-lenis-prevent
      className="blask-calfull"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClose={() => {
        // Closed by the browser itself (a second Esc): follow it.
        if (!closing.current && dialogRef.current?.open !== true) onClose()
      }}
    >
      <div ref={panelRef} className="blask-calfull__panel" data-narrow={narrow || undefined}>
        <header data-full-part className="blask-calfull__bar">
          <div className="flex min-w-0 items-baseline gap-3">
            <h2
              id={titleId}
              className="blask-display text-[1.625rem] leading-tight tracking-[-0.02em]"
            >
              Kalendarz
            </h2>
            {!narrow && (
              <p
                aria-live="polite"
                className="blask-display truncate text-[1.375rem] tracking-[-0.01em] text-blask-graphite"
              >
                {period}
              </p>
            )}
          </div>
          {!narrow && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
              {nav}
              <div role="radiogroup" aria-label="Widok" className="blask-seg">
                {(
                  [
                    ['month', 'Miesiąc'],
                    ['week', 'Tydzień'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={view === value}
                    onClick={() => setView(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <GroupFilter groups={groups} value={group} onChange={setGroup} />
            </div>
          )}
          <button
            type="button"
            aria-label="Zamknij kalendarz"
            onClick={close}
            className="blask-icon-btn size-10 max-sm:-mr-1.5"
          >
            <CloseIcon className="size-5" />
          </button>
        </header>

        {narrow ? (
          <div className="flex flex-col gap-4 px-4 pt-3 pb-10">
            <div data-full-part className="flex items-center justify-between gap-2">
              <p aria-live="polite" className="min-w-0 truncate text-sm font-semibold">
                {period}
              </p>
              {nav}
            </div>
            <div
              data-full-part
              role="group"
              aria-label={`Tydzień: ${period}. Strzałki zmieniają dzień.`}
              onKeyDown={onDaysKey}
              className="grid grid-cols-7 gap-1"
            >
              {days.map((date, i) => {
                const contents = dayContents(isoDay(date), items, notes)
                return (
                  <div key={isoDay(date)} className="contents">
                    {dayButton(
                      date,
                      'blask-calfull__strip-day',
                      <>
                        <abbr title={WEEKDAYS_FULL[i]} className="text-xs no-underline">
                          {WEEKDAYS[i]}
                        </abbr>
                        <span className="blask-calfull__num blask-num">{date.getDate()}</span>
                        <DayMarks items={contents.items} notes={contents.notes} />
                      </>,
                    )}
                  </div>
                )
              })}
            </div>
            <div data-full-part className="flex flex-wrap items-center gap-2">
              <GroupFilter groups={groups} value={group} onChange={setGroup} />
            </div>
            {agendaPanel}
          </div>
        ) : (
          <div className="blask-calfull__body">
            <div data-full-part className="flex min-w-0 flex-col">
              {view === 'month' && (
                <div className="grid grid-cols-7 pb-1.5 text-xs font-semibold text-blask-graphite">
                  {WEEKDAYS.map((weekday, i) => (
                    <span key={weekday} className="px-2">
                      <abbr title={WEEKDAYS_FULL[i]} className="no-underline">
                        {weekday}
                      </abbr>
                    </span>
                  ))}
                </div>
              )}
              <div
                role="group"
                aria-label={`${view === 'month' ? 'Dni' : 'Tydzień'}: ${period}. Strzałki zmieniają dzień.`}
                onKeyDown={onDaysKey}
                className={view === 'month' ? 'blask-calfull__month' : 'blask-calfull__week'}
                style={
                  view === 'month'
                    ? { gridTemplateRows: `repeat(${days.length / 7}, minmax(auto, 1fr))` }
                    : undefined
                }
              >
                {days.map((date, i) => {
                  const contents = dayContents(isoDay(date), items, notes)
                  if (view === 'week')
                    return (
                      <div key={isoDay(date)} className="blask-calfull__col">
                        {dayButton(
                          date,
                          'blask-calfull__col-head',
                          <>
                            <span className="text-xs font-semibold">{WEEKDAYS[i]}</span>
                            <span className="blask-calfull__num blask-num">{date.getDate()}</span>
                          </>,
                        )}
                        <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1.5">
                          {contents.items.map((item) => (
                            <WeekItem key={item.id} item={item} role={role} />
                          ))}
                          {contents.notes.map((note) => (
                            // Grid order by time, so notes sit among the items.
                            <li
                              key={note.id}
                              style={{ order: Number(note.time?.replace(':', '') ?? 0) }}
                            >
                              <span
                                data-color={note.color}
                                className="blask-note blask-calfull__note blask-calfull__note--week"
                              >
                                {note.time !== null && (
                                  <span className="blask-num block text-[0.75rem] font-semibold">
                                    {note.time}
                                  </span>
                                )}
                                <span className="blask-hand block text-[1.125rem] leading-[1.1]">
                                  {note.text}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  const count = contents.items.length + contents.notes.length
                  const shown = count > 3 ? 2 : 3
                  return (
                    <div key={isoDay(date)} className="contents">
                      {dayButton(
                        date,
                        'blask-calfull__cell',
                        <>
                          <span className="blask-calfull__num blask-num">{date.getDate()}</span>
                          <span aria-hidden="true" className="grid min-w-0 gap-1">
                            {contents.items.slice(0, shown).map((item) => (
                              <CellItem key={item.id} item={item} />
                            ))}
                            {contents.notes
                              .slice(0, Math.max(0, shown - contents.items.length))
                              .map((note) => (
                                <span
                                  key={note.id}
                                  data-color={note.color}
                                  className="blask-note blask-calfull__note"
                                >
                                  <span className="blask-hand truncate">{note.text}</span>
                                </span>
                              ))}
                            {count > shown && (
                              <span className="blask-calfull__more">+{count - shown} więcej</span>
                            )}
                          </span>
                        </>,
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
            {agendaPanel}
          </div>
        )}
      </div>
    </dialog>
  )
}
