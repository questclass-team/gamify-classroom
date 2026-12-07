import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { AgendaItem, Note } from '../../api/kokpit'
import type { Role } from '../../api/types'
import { Button } from '../../components/blask/Button'
import { dayDate, isoDay } from '../course/courseDates'
import {
  WEEKDAYS,
  WEEKDAYS_FULL,
  dayAria,
  dayContents,
  fullDayLabel,
  keyMove,
  monthGrid,
  monthLabel,
  monthStart,
  monthsCovering,
} from './agenda'
import { CalendarFull } from './CalendarFull'
import { DayAgenda, DayMarks, GroupFilter, type CalendarState } from './CalendarParts'
import { ChevronLeftIcon, ChevronRightIcon, MaximizeIcon } from './kokpitIcons'
import type { KokpitGroup } from './kokpitParts'
import type { AgendaStatus } from './useAgenda'

/**
 * Kalendarz: the month grid with a day agenda (the groups' items and the dated notes), a group
 * filter and "Rozwiń", which opens the same calendar full screen. Arrow keys move the day.
 */
export function Calendar({
  items,
  notes,
  groups,
  role,
  now,
  ensure,
  status,
}: {
  items: readonly AgendaItem[]
  notes: readonly Note[]
  groups: readonly KokpitGroup[]
  role: Role
  now: Date
  ensure: (months: readonly string[]) => void
  status: (months: readonly string[]) => AgendaStatus
}) {
  const today = isoDay(now)
  const [month, setMonth] = useState(() => monthStart(now))
  const [selected, setSelected] = useState(today)
  const [group, setGroup] = useState('all')
  const [fullOpen, setFullOpen] = useState(false)
  const focusPending = useRef(false)
  const sectionRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const expandRef = useRef<HTMLButtonElement>(null)

  const visible = group === 'all' ? items : items.filter((item) => item.groupId === group)
  const dated = notes.filter(
    (note) => note.date !== null && (group === 'all' || note.groupId === group),
  )
  const days = monthGrid(month)
  const months = monthsCovering(days[0]!, days.at(-1)!)
  const monthsKey = months.join()
  const loading = status(months)

  useEffect(() => {
    ensure(monthsKey.split(','))
  }, [ensure, monthsKey])

  useEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus()
  }, [selected, month])

  const select = (date: Date) => {
    setSelected(isoDay(date))
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear())
      setMonth(monthStart(date))
  }

  const shiftMonth = (step: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + step, 1, 12)
    setMonth(next)
    const sameDay = new Date(next.getFullYear(), next.getMonth(), dayDate(selected).getDate(), 12)
    setSelected(isoDay(sameDay.getMonth() === next.getMonth() ? sameDay : next))
  }

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = keyMove(event.key, dayDate(selected))
    if (target === null) return
    event.preventDefault()
    focusPending.current = true
    select(target)
  }

  const state: CalendarState = { month, selected, group, setGroup, select, shiftMonth }
  const day = dayContents(selected, visible, dated)
  const inMonth = (date: Date) => date.getMonth() === month.getMonth()
  const monthEmpty =
    loading === 'ready' &&
    !days.some((date) => {
      if (!inMonth(date)) return false
      const contents = dayContents(isoDay(date), visible, dated)
      return contents.items.length + contents.notes.length > 0
    })

  return (
    <section ref={sectionRef} aria-labelledby="blask-cal-title" className="blask-panel @container">
      <div className="blask-panel-head flex-wrap">
        <h2 id="blask-cal-title" className="blask-panel-title">
          Kalendarz
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <GroupFilter groups={groups} value={group} onChange={setGroup} />
          <button
            ref={expandRef}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setFullOpen(true)}
            title="Rozwiń kalendarz"
            className="blask-btn blask-btn-sm blask-btn-quiet @max-[36rem]:size-9 @max-[36rem]:min-h-0 @max-[36rem]:p-0"
          >
            <MaximizeIcon className="size-4" />
            <span className="@max-[36rem]:sr-only">Rozwiń</span>
          </button>
        </div>
      </div>

      <div className="px-4 pt-4 pb-5 sm:px-5">
        <div className="grid gap-6 @min-[43rem]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="blask-display text-xl tracking-[-0.02em]" aria-live="polite">
                {monthLabel(month)}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Poprzedni miesiąc"
                  onClick={() => shiftMonth(-1)}
                  className="blask-icon-btn"
                >
                  <ChevronLeftIcon className="size-[18px]" />
                </button>
                <Button variant="quiet" size="sm" onClick={() => select(now)}>
                  Dziś
                </Button>
                <button
                  type="button"
                  aria-label="Następny miesiąc"
                  onClick={() => shiftMonth(1)}
                  className="blask-icon-btn"
                >
                  <ChevronRightIcon className="size-[18px]" />
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-7 text-center text-xs font-semibold text-blask-graphite">
              {WEEKDAYS.map((weekday, i) => (
                <span key={weekday} className="py-1.5">
                  <abbr title={WEEKDAYS_FULL[i]} className="no-underline">
                    {weekday}
                  </abbr>
                </span>
              ))}
            </div>
            <div
              ref={gridRef}
              role="group"
              aria-label={`Dni: ${monthLabel(month)}. Strzałki zmieniają dzień.`}
              aria-busy={loading === 'loading' || undefined}
              onKeyDown={onGridKey}
              className="grid grid-cols-7 gap-1"
            >
              {days.map((date) => {
                const key = isoDay(date)
                const contents = dayContents(key, visible, dated)
                const isToday = key === today
                return (
                  <button
                    key={key}
                    type="button"
                    data-day={key}
                    data-today={isToday || undefined}
                    data-outside={!inMonth(date) || undefined}
                    tabIndex={key === selected ? 0 : -1}
                    aria-pressed={key === selected}
                    aria-current={isToday ? 'date' : undefined}
                    aria-label={dayAria(
                      date,
                      isToday,
                      contents.items.length,
                      contents.notes.length,
                    )}
                    onClick={() => select(date)}
                    className="blask-cal-day"
                  >
                    <span className="blask-cal-num blask-num">{date.getDate()}</span>
                    <DayMarks items={contents.items} notes={contents.notes} />
                  </button>
                )
              })}
            </div>
            {loading === 'error' && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <p>Nie udało się wczytać terminów tego miesiąca.</p>
                <Button variant="outline" size="sm" onClick={() => ensure(months)}>
                  Spróbuj ponownie
                </Button>
              </div>
            )}
            {loading === 'unavailable' && (
              <p className="mt-3 text-sm text-blask-graphite">
                Terminy z grup pojawią się w kalendarzu, gdy serwer zacznie obsługiwać Kokpit.
              </p>
            )}
            {monthEmpty && (
              <p className="mt-3 text-sm text-blask-graphite">
                Brak wydarzeń w tym miesiącu{group === 'all' ? '' : ' w wybranej grupie'}.
              </p>
            )}
          </div>

          <div className="border-t border-(--blask-divider) pt-4 @min-[43rem]:border-t-0 @min-[43rem]:border-l @min-[43rem]:border-blask-line @min-[43rem]:pt-0 @min-[43rem]:pl-6">
            <h3 className="font-semibold" aria-live="polite">
              {fullDayLabel(dayDate(selected))}
              {selected === today && (
                <span className="font-normal text-blask-graphite">, dziś</span>
              )}
            </h3>
            <DayAgenda items={day.items} notes={day.notes} role={role} />
          </div>
        </div>
      </div>

      {fullOpen && (
        <CalendarFull
          state={state}
          items={visible}
          notes={dated}
          groups={groups}
          role={role}
          today={today}
          ensure={ensure}
          origin={sectionRef}
          onClose={() => {
            setFullOpen(false)
            expandRef.current?.focus()
          }}
        />
      )}
    </section>
  )
}
