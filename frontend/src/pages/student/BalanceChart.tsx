import { useEffect, useId, useRef, useState } from 'react'
import type { RankRef } from '../../api/types'
import type { Currency } from '../../components/blask/CurrencyMark'
import { dateFormat } from '../../format'
import { niceCeiling, smoothPath, type BalancePoint } from './panel'
import { useInView } from './useInView'

const H = 230
const PAD = { left: 44, right: 16, top: 26, bottom: 34 }
/** Dots on every reward only while they stay apart; a long history is the line alone. */
const MAX_DOTS = 24

const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' })

/**
 * The balance over time (the lab's "Złoto w semestrze" chart, drawn from the real rewards): a
 * cobalt line from joining the group to today, a peri area fading under it, the next rank's
 * threshold as a dashed goal. The line draws once when it comes into view (not under reduced
 * motion). The drawing is decorative; a table with the same numbers is there for screen readers.
 */
export function BalanceChart({
  points,
  currency,
  nextRank,
}: {
  points: readonly BalancePoint[]
  currency: Currency
  nextRank: RankRef | null
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const rootRef = useRef<HTMLElement>(null)
  const shown = useInView(rootRef)
  const [W, setW] = useState(640)

  // The drawing follows the real width, so the labels keep their size on a phone.
  useEffect(() => {
    const element = rootRef.current
    if (element === null) return
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry?.contentRect.width ?? 640)
      if (width > 0) setW(Math.max(260, width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const first = points[0]
  const last = points[points.length - 1]
  const balance = last.balance
  // Some air above the highest value (the goal line's label sits over it).
  const top = niceCeiling(Math.max(4, balance, nextRank?.threshold ?? 0) * 1.1)
  const span = Math.max(1, last.at - first.at)
  const x = (at: number) => PAD.left + ((at - first.at) / span) * (W - PAD.left - PAD.right)
  const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom)

  // Rewards given at one moment share a point (the later sum wins).
  const coords: [number, number][] = []
  for (const point of points) {
    const xy: [number, number] = [x(point.at), y(point.balance)]
    if (coords.length > 0 && Math.abs(coords[coords.length - 1][0] - xy[0]) < 0.5) {
      coords[coords.length - 1] = xy
    } else coords.push(xy)
  }
  const line = smoothPath(coords)
  const base = H - PAD.bottom
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${base} L${coords[0][0].toFixed(1)},${base} Z`
  const rewardDots = coords.slice(1, -1)
  const ticks = Number.isInteger(top / 2) ? [0, top / 2, top] : [0, top]
  const end = coords[coords.length - 1]
  const goal = nextRank !== null ? y(nextRank.threshold) : null
  const middle = points.length > 2 ? first.at + span / 2 : null

  return (
    <figure ref={rootRef} className="blask-chart" data-shown={shown}>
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
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              style={{ stroke: 'var(--color-blask-line)' }}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
            />
            <text
              x={PAD.left - 10}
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
        {goal !== null && nextRank !== null && (
          <g>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={goal}
              y2={goal}
              style={{ stroke: 'var(--color-blask-iris)' }}
              strokeOpacity="0.55"
              strokeDasharray="6 5"
            />
            <text
              x={W - PAD.right}
              y={goal - 7}
              textAnchor="end"
              fontSize="12"
              fontWeight="600"
              style={{ fill: 'var(--color-blask-iris)' }}
            >
              {nextRank.name}
            </text>
          </g>
        )}
        <path className="blask-chart-area" d={area} fill={`url(#${id}-fill)`} />
        <path
          className="blask-chart-line"
          d={line}
          pathLength={1}
          fill="none"
          style={{ stroke: 'var(--color-blask-cobalt)' }}
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {rewardDots.length <= MAX_DOTS &&
          rewardDots.map(([px, py], i) => (
            <circle
              key={i}
              className="blask-chart-dot"
              cx={px}
              cy={py}
              r={3.5}
              style={{ fill: 'var(--color-blask-white)', stroke: 'var(--color-blask-cobalt)' }}
              strokeWidth="2"
            />
          ))}
        <circle
          className="blask-chart-dot"
          cx={end[0]}
          cy={end[1]}
          r={5.5}
          style={{ fill: 'var(--color-blask-cobalt)', stroke: 'var(--color-blask-cobalt)' }}
          strokeWidth="2"
        />
        <text
          x={end[0] - 2}
          y={end[1] - 13}
          textAnchor="end"
          fontSize="13"
          fontWeight="600"
          style={{ fill: 'var(--color-blask-ink)' }}
          className="blask-num"
        >
          {balance.toLocaleString('pl-PL')}
        </text>
        <text
          x={PAD.left}
          y={H - 10}
          textAnchor="start"
          fontSize="12"
          style={{ fill: 'var(--color-blask-graphite)' }}
        >
          {shortDate.format(first.at)}
        </text>
        {middle !== null && W >= 420 && (
          <text
            x={x(middle)}
            y={H - 10}
            textAnchor="middle"
            fontSize="12"
            style={{ fill: 'var(--color-blask-graphite)' }}
          >
            {shortDate.format(middle)}
          </text>
        )}
        <text
          x={W - PAD.right}
          y={H - 10}
          textAnchor="end"
          fontSize="12"
          style={{ fill: 'var(--color-blask-graphite)' }}
        >
          dziś
        </text>
      </svg>
      <figcaption className="mt-1 flex justify-between gap-4 text-[0.8125rem] text-blask-graphite">
        <span>Saldo, {currency.name}</span>
        <span>Od dołączenia do grupy</span>
      </figcaption>
      {/* A table ignores the sr-only box size; the wrapper keeps it from widening the page. */}
      <div className="sr-only">
        <table>
          <caption>
            Saldo po kolejnych nagrodach ({currency.name})
            {nextRank !== null
              ? `; następna ranga, ${nextRank.name}, od ${nextRank.threshold.toLocaleString('pl-PL')}`
              : ''}
          </caption>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point, i) => (
              <tr key={i}>
                <td>
                  {i === 0
                    ? `${dateFormat.format(point.at)} (dołączenie)`
                    : i === points.length - 1
                      ? 'Dziś'
                      : dateFormat.format(point.at)}
                </td>
                <td>{point.balance.toLocaleString('pl-PL')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
