import type { AdminGroup, DayActivity, ServiceName, TopGroup } from '../../api/adminStats'
import { niceCeiling } from '../student/panel'

/** The y axis of a daily chart: its top and the ticks drawn (0, the middle when round, the top). */
export interface AxisScale {
  top: number
  ticks: number[]
}

/**
 * The y axis for a chart whose highest day is `max`: a round top with some air above it, at least
 * 4, so a quiet period draws low on the axis instead of filling the whole height.
 */
export function axisScale(max: number): AxisScale {
  const top = niceCeiling(Math.max(4, max * 1.1))
  return { top, ticks: Number.isInteger(top / 2) ? [0, top / 2, top] : [0, top] }
}

/** The horizontal centre of day `index` of `count` days drawn between `left` and `right`. */
export function dayCenter(index: number, count: number, left: number, right: number): number {
  return left + ((index + 0.5) * (right - left)) / Math.max(1, count)
}

/** The days on which any of `keys` is not zero (the summary table skips the quiet ones). */
export function activeDays(
  days: readonly DayActivity[],
  keys: readonly (keyof Omit<DayActivity, 'date'>)[],
): DayActivity[] {
  return days.filter((day) => keys.some((key) => day[key] !== 0))
}

/** One row of Najaktywniejsze grupy: the game's numbers with Core's name of the group. */
export interface TopGroupRow extends TopGroup {
  /** Core's name, or a label made of the id when Core did not name the group. */
  name: string
  named: boolean
  teacherName: string | null
  archived: boolean
}

/**
 * Joins the game's most active groups (ids only) with Core's lookup, in the game's order. A group
 * the lookup left out (deleted, or the lookup failed: `groups` null) keeps a label from its id.
 */
export function topGroupRows(
  top: readonly TopGroup[],
  groups: readonly AdminGroup[] | null,
): TopGroupRow[] {
  const byId = new Map((groups ?? []).map((group) => [group.id, group]))
  return top.map((item) => {
    const group = byId.get(item.groupId)
    return {
      ...item,
      name: group?.name ?? `Grupa ${item.groupId.slice(0, 8)}`,
      named: group !== undefined,
      teacherName: group?.teacherName ?? null,
      archived: group?.archivedAt != null,
    }
  })
}

/** The services in the order the Kokpit shows them, with their Polish names. */
export const SERVICE_LABEL: Record<ServiceName, string> = {
  core: 'Serwis główny (core)',
  game: 'Serwis gry (game)',
  database: 'Baza danych',
  ldap: 'LDAP (logowanie)',
}

/** Orders the services as SERVICE_LABEL; names the frontend does not know go last. */
export function orderServices<T extends { name: string }>(services: readonly T[]): T[] {
  const order = Object.keys(SERVICE_LABEL)
  const rank = (name: string) => {
    const index = order.indexOf(name)
    return index === -1 ? order.length : index
  }
  return services.toSorted((a, b) => rank(a.name) - rank(b.name))
}
