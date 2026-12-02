import type { ReactNode } from 'react'
import { formatPoints } from '../quiz/quizRules'

/** "9 / 10 pkt" (a quiz: "6,5 / 7 pkt") on a line of light (from the lab), with the percent for screen readers. */
export function ScoreLine({
  points,
  max,
  label = 'Twoja ocena',
  children,
}: {
  points: number
  max: number
  label?: string
  children?: ReactNode
}) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, points / max)) : 0
  const percent = `${ratio * 100}%`
  return (
    <div>
      <p className="text-sm font-medium text-blask-graphite">{label}</p>
      <p className="blask-score__figure">
        <span className="blask-num">{formatPoints(points)}</span>
        <span className="blask-score__max blask-num"> / {formatPoints(max)} pkt</span>
        <span className="sr-only">, {Math.round(ratio * 100)}%</span>
      </p>
      <div aria-hidden="true" className="blask-score__line">
        <span className="blask-rank-track absolute inset-x-0 top-1/2 h-px -translate-y-1/2" />
        <span
          className="blask-rank-fill absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full"
          style={{ width: percent }}
        />
        <span
          className="blask-rank-head absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: percent }}
        />
      </div>
      {children}
    </div>
  )
}
