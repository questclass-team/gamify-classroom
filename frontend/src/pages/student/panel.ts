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
