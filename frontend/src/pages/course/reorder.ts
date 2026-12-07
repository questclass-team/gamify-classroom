/**
 * Reordering sections and activities: by drag (the list hands over the new order) or by keyboard
 * on the row's handle (arrows move one place, Home and End to either end).
 */

/** `ids` with `id` moved to position `to` (clamped to the list). */
export function moveId(ids: readonly string[], id: string, to: number): string[] {
  const rest = ids.filter((item) => item !== id)
  if (rest.length === ids.length) return [...ids]
  const target = Math.max(0, Math.min(rest.length, to))
  return [...rest.slice(0, target), id, ...rest.slice(target)]
}

/** Where a key on the handle of the row at `index` moves it; null for other keys or no move. */
export function keyTarget(key: string, index: number, length: number): number | null {
  const targets: Record<string, number> = {
    ArrowUp: index - 1,
    ArrowDown: index + 1,
    Home: 0,
    End: length - 1,
  }
  const target = targets[key]
  if (target === undefined) return null
  const clamped = Math.max(0, Math.min(length - 1, target))
  return clamped === index ? null : clamped
}

/** True when both lists hold the same ids in the same order. */
export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}
