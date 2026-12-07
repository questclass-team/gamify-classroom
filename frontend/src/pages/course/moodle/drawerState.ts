import { useCallback, useState, useSyncExternalStore } from 'react'

/** From here up the drawers sit beside the page card; below they cover the page. */
const WIDE_QUERY = '(min-width: 64rem)'

function subscribeWide(listener: () => void) {
  const query = window.matchMedia(WIDE_QUERY)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/** True from 64rem up, where the drawers are side columns; below they are overlays. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  )
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage blocked (private mode): the choice lasts until the page is closed.
  }
}

/**
 * A drawer's open state. Side columns (64rem up) remember it in localStorage; overlays (below)
 * always start closed and never touch the remembered value.
 */
export function useDrawerState(key: string, defaultOpen: boolean) {
  const wide = useWide()
  const [remembered, setRemembered] = useState(() => {
    const stored = readStored(key)
    return stored === null ? defaultOpen : stored === '1'
  })
  const [overlay, setOverlay] = useState(false)
  // Crossing the breakpoint closes an open overlay, so the page is never left covered.
  const [wasWide, setWasWide] = useState(wide)
  if (wasWide !== wide) {
    setWasWide(wide)
    setOverlay(false)
  }
  const setOpen = useCallback(
    (open: boolean) => {
      if (wide) {
        setRemembered(open)
        writeStored(key, open ? '1' : '0')
      } else setOverlay(open)
    },
    [wide, key],
  )
  return { open: wide ? remembered : overlay, wide, setOpen }
}

/** A set of ids remembered under `key` (the collapsed sections of a group). */
export function useStoredSet(key: string) {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => {
    try {
      const parsed: unknown = JSON.parse(readStored(key) ?? '[]')
      return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [])
    } catch {
      return new Set()
    }
  })
  const change = useCallback(
    (next: (ids: ReadonlySet<string>) => ReadonlySet<string>) =>
      setIds((current) => {
        const changed = next(current)
        writeStored(key, JSON.stringify([...changed]))
        return changed
      }),
    [key],
  )
  return [ids, change] as const
}

/** `ids` with `id` added or removed. */
export function toggled(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}
