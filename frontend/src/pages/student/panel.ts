import type { RewardHistoryItem } from '../../api/types'

const DAY_MS = 24 * 60 * 60 * 1000

/** One point of the balance over time: the balance right after `at` (ms since the epoch). */
export interface BalancePoint {
  at: number
  balance: number
}

/**
 * The balance over time from the point rewards (any order): 0 when the student joined the group,
 * the running sum after each reward, and the balance today at `now`. A revoked reward goes up when
 * it was given and down again when the teacher took it back. Rewards before `joinedAt` (a student
 * removed and added again) start the line at the first reward instead. The last point is the
 * balance the service reports, so the line always ends at the figure in the hero.
 */
export function balanceSeries(
  rewards: readonly Pick<RewardHistoryItem, 'points' | 'createdAt' | 'id' | 'revokedAt'>[],
  balance: number,
  joinedAt: string,
  now: number,
): BalancePoint[] {
  const changes = rewards
    .flatMap((reward) => {
      const given = { at: Date.parse(reward.createdAt), id: reward.id, points: reward.points }
      return reward.revokedAt === null
        ? [given]
        : [given, { at: Date.parse(reward.revokedAt), id: reward.id, points: -reward.points }]
    })
    .sort((a, b) => a.at - b.at || a.id - b.id)
  const first = changes.length > 0 ? changes[0].at : now
  const start = Math.min(Date.parse(joinedAt), first, now)
  const points: BalancePoint[] = [{ at: start, balance: 0 }]
  let sum = 0
  for (const change of changes) {
    sum += change.points
    points.push({ at: change.at, balance: sum })
  }
  const lastAt = points[points.length - 1].at
  points.push({ at: Math.max(now, lastAt), balance })
  return points
}

/**
 * Points gained in the seven days up to `now`; spending (purchases, negative entries) and rewards
 * the teacher took back are left out.
 */
export function weekGain(
  rewards: readonly Pick<RewardHistoryItem, 'points' | 'createdAt' | 'revokedAt'>[],
  now: number,
): number {
  return rewards
    .filter((reward) => {
      const at = Date.parse(reward.createdAt)
      return reward.points > 0 && reward.revokedAt === null && at <= now && now - at < 7 * DAY_MS
    })
    .reduce((sum, reward) => sum + reward.points, 0)
}

/**
 * A round top for a chart's axis at or above `value`: 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a
 * power of ten, so the drawing fills most of the height and the middle tick stays round.
 */
export function niceCeiling(value: number): number {
  if (value <= 0) return 10
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((factor) => factor * power >= value) ?? 10
  return step * power
}

/**
 * Monotone cubic interpolation (Fritsch–Carlson) as cubic Béziers, as in the lab's chart: smooth,
 * through every point, never overshooting, so a balance that only grows never seems to dip and a
 * day without activity never dips below zero. Points are SVG [x, y], left to right.
 */
export function smoothPath(points: readonly [number, number][]): string {
  const n = points.length
  if (n === 1) return `M${points[0][0]},${points[0][1]}`
  const slopes: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    slopes.push((y1 - y0) / (x1 - x0))
  }
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]
    if (i === n - 1) return slopes[n - 2]
    const a = slopes[i - 1]
    const b = slopes[i]
    return a * b <= 0 ? 0 : (a + b) / 2
  })
  for (let i = 0; i < n - 1; i++) {
    const s = slopes[i]
    if (s === 0) {
      tangents[i] = 0
      tangents[i + 1] = 0
      continue
    }
    const alpha = tangents[i] / s
    const beta = tangents[i + 1] / s
    const h = Math.hypot(alpha, beta)
    if (h > 3) {
      tangents[i] = (3 / h) * alpha * s
      tangents[i + 1] = (3 / h) * beta * s
    }
  }
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const dx = (x1 - x0) / 3
    d += ` C${(x0 + dx).toFixed(1)},${(y0 + tangents[i] * dx).toFixed(1)} ${(x1 - dx).toFixed(1)},${(y1 - tangents[i + 1] * dx).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
  }
  return d
}
