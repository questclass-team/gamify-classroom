import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isNotAvailable } from '../../api/client'
import { fetchAgenda, type AgendaItem } from '../../api/kokpit'
import { mergeAgenda, monthRange } from './agenda'

type MonthState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unavailable' }
  | { status: 'ready'; items: AgendaItem[] }

/** `unavailable`: Core does not serve GET /me/agenda yet (before SCRUM-50), so nothing to retry. */
export type AgendaStatus = 'loading' | 'error' | 'unavailable' | 'ready'

/**
 * The agenda, loaded a month at a time (GET /me/agenda per month) and kept for the page's life,
 * so the list, the calendar and its full view share one copy. Views ask for the months they show
 * with `ensure`; `status` tells how those months stand.
 */
export function useAgenda() {
  const [months, setMonths] = useState<Record<string, MonthState>>({})
  const requested = useRef(new Set<string>())
  const controller = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      controller.current?.abort()
      controller.current = null
      requested.current.clear()
    },
    [],
  )

  const ensure = useCallback((keys: readonly string[]) => {
    controller.current ??= new AbortController()
    const { signal } = controller.current
    for (const key of keys) {
      if (requested.current.has(key)) continue
      requested.current.add(key)
      setMonths((current) => ({ ...current, [key]: { status: 'loading' } }))
      const { from, to } = monthRange(key)
      fetchAgenda(from, to, signal).then(
        (items) => setMonths((current) => ({ ...current, [key]: { status: 'ready', items } })),
        (error: unknown) => {
          if (signal.aborted) return
          const unavailable = isNotAvailable(error)
          if (!unavailable) requested.current.delete(key)
          setMonths((current) => ({
            ...current,
            [key]: { status: unavailable ? 'unavailable' : 'error' },
          }))
        },
      )
    }
  }, [])

  const items = useMemo(
    () =>
      mergeAgenda(
        Object.values(months).flatMap((month) => (month.status === 'ready' ? [month.items] : [])),
      ),
    [months],
  )

  const status = useCallback(
    (keys: readonly string[]): AgendaStatus => {
      const states = keys.map((key) => months[key]?.status ?? 'loading')
      if (states.includes('unavailable')) return 'unavailable'
      if (states.includes('error')) return 'error'
      return states.every((state) => state === 'ready') ? 'ready' : 'loading'
    },
    [months],
  )

  return { items, ensure, status }
}
