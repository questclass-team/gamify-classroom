import { useEffect, useId, useRef, useState } from 'react'
import type { DayActivity } from '../../api/adminStats'
import { dayDate } from '../course/courseDates'
import { dateFormat } from '../../format'
import { smoothPath } from '../student/panel'
import { useInView } from '../student/useInView'
import { activeDays, axisScale, dayCenter } from './cockpit'

const H = 200
const PAD = { left: 40, right: 12, top: 16, bottom: 30 }

const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' })

export type Measure = keyof Omit<DayActivity, 'date'>

/** One measure drawn on the chart: its label (legend, table column) and its colour (a CSS value). */
export interface ChartSeries {
  key: Measure
  label: string
  color: string
}

/**
 * Activity per day of a period, drawn the way the student's balance chart is (same scale rules,
 * same smooth line, drawn once in view): `area` as a line over a fading area, `bars` as grouped
 * bars, `marks` as a dot on the base line of each day where it is not zero (e.g. rewards taken
 * back). The drawing is decorative; a table of the days with any activity (with the `extra`
 * measures too) is there for screen readers, `title` names both.
 */
export function ActivityChart({
  title,
  days,
  area,
  bars = [],
  marks,
  extra = [],
}: {
  title: string
  days: readonly DayActivity[]
  area?: ChartSeries
  bars?: readonly ChartSeries[]
  marks?: ChartSeries
  /** Measures only the table lists. */
  extra?: readonly Omit<ChartSeries, 'color'>[]
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const rootRef = useRef<HTMLElement>(null)
  const shown = useInView(rootRef)
  const [W, setW] = useState(520)

  // The drawing follows the real width, so the labels keep their size on a phone.
  useEffect(() => {
    const element = rootRef.current
    if (element === null) return
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry?.contentRect.width ?? 520)
      if (width > 0) setW(Math.max(260, width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const scaled = [...(area !== undefined ? [area] : []), ...bars]
  const { top, ticks } = axisScale(
    Math.max(0, ...days.flatMap((day) => scaled.map((series) => day[series.key]))),
  )
  const right = W - PAD.right
  const base = H - PAD.bottom
  const x = (index: number) => dayCenter(index, days.length, PAD.left, right)
  const y = (value: number) => PAD.top + (1 - value / top) * (base - PAD.top)

  const line =
    area !== undefined ? smoothPath(days.map((day, i) => [x(i), y(day[area.key])])) : null
  const fill =
    line !== null
      ? `${line} L${x(days.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`
      : null

  // Bars of one day stand side by side in 70% of its slot, at least a pixel wide.
  const slot = (right - PAD.left) / Math.max(1, days.length)
  const barWidth = Math.max(1, (slot * 0.7) / Math.max(1, bars.length))
  const middle = days.length > 2 && W >= 420 ? Math.floor((days.length - 1) / 2) : null
  const columns = [...scaled, ...(marks !== undefined ? [marks] : []), ...extra]
  const listed = activeDays(
    days,
    columns.map((series) => series.key),
  )

  return (
    <figure ref={rootRef} className="blask-chart flex flex-col gap-2" data-shown={shown}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--blask-chart-area)' }} stopOpacity="0.7" />
            <stop offset="1" style={{ stopColor: 'var(--blask-chart-area)' }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={right}
              y1={y(tick)}
              y2={y(tick)}
              style={{ stroke: 'var(--color-blask-line)' }}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
            />
            <text
              x={PAD.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="12"
              style={{ fill: 'var(--color-blask-graphite)' }}
              className="blask-num"
            >
              {tick.toLocaleString('pl-PL')}
            </text>
          </g>
        ))}
        {bars.map((series, j) =>
          days.map((day, i) => {
            const value = day[series.key]
            if (value === 0) return null
            return (
              <rect
                key={`${series.key}-${day.date}`}
                className="blask-chart-bar"
                x={x(i) - (barWidth * bars.length) / 2 + j * barWidth}
                y={y(value)}
                width={Math.max(1, barWidth - (bars.length > 1 ? 1 : 0))}
                height={base - y(value)}
                rx={Math.min(2, barWidth / 3)}
                style={{ fill: series.color }}
              />
            )
          }),
        )}
        {fill !== null && line !== null && area !== undefined && (
          <>
            <path className="blask-chart-area" d={fill} fill={`url(#${id}-fill)`} />
            <path
              className="blask-chart-line"
              d={line}
              pathLength={1}
              fill="none"
              style={{ stroke: area.color }}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {marks !== undefined &&
          days.map((day, i) =>
            day[marks.key] === 0 ? null : (
              <circle
                key={day.date}
                className="blask-chart-dot"
                cx={x(i)}
                cy={base}
                r={4}
                style={{ fill: marks.color, stroke: 'var(--color-blask-white)' }}
                strokeWidth="1.5"
              />
            ),
          )}
        {days.length > 0 && (
          <>
            <text
              x={PAD.left}
              y={H - 8}
              textAnchor="start"
              fontSize="12"
              style={{ fill: 'var(--color-blask-graphite)' }}
            >
              {shortDate.format(dayDate(days[0].date))}
            </text>
            {middle !== null && (
              <text
                x={x(middle)}
                y={H - 8}
                textAnchor="middle"
                fontSize="12"
                style={{ fill: 'var(--color-blask-graphite)' }}
              >
                {shortDate.format(dayDate(days[middle].date))}
              </text>
            )}
            <text
              x={right}
              y={H - 8}
              textAnchor="end"
              fontSize="12"
              style={{ fill: 'var(--color-blask-graphite)' }}
            >
              dziś
            </text>
          </>
        )}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-blask-graphite">
        {area !== undefined && (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-[3px] w-4 rounded-full"
              style={{ background: area.color }}
            />
            {area.label}
          </span>
        )}
        {bars.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px]"
              style={{ background: series.color }}
            />
            {series.label}
          </span>
        ))}
        {marks !== undefined && (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ background: marks.color }}
            />
            {marks.label}
          </span>
        )}
      </figcaption>
      {/* A table ignores the sr-only box size; the wrapper keeps it from widening the page. */}
      <div className="sr-only">
        {listed.length === 0 ? (
          <p>{title}: w tym okresie nie było aktywności.</p>
        ) : (
          <table>
            <caption>{title}, dni z aktywnością</caption>
            <thead>
              <tr>
                <th scope="col">Dzień</th>
                {columns.map((series) => (
                  <th key={series.key} scope="col">
                    {series.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listed.map((day) => (
                <tr key={day.date}>
                  <td>{dateFormat.format(dayDate(day.date))}</td>
                  {columns.map((series) => (
                    <td key={series.key}>{day[series.key].toLocaleString('pl-PL')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </figure>
  )
}
