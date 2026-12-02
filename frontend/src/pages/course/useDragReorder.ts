import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { prefersReducedMotion } from '../../lib/useReducedMotion'
import { keyTarget, moveId, sameOrder } from './reorder'

const GLIDE = { duration: 350, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }

/**
 * Reordering a list by its rows' handles (ported from the lab's section rows): drag a handle, or
 * focus it and use the arrows, Home and End. Rows carry `data-row={id}`, handles
 * `data-handle={id}`; the rows that make room glide (Web Animations, none under reduced motion).
 * `onCommit` gets the new order once the row is dropped or moved by a key.
 */
export function useDragReorder<T extends HTMLElement>({
  ids,
  enabled,
  onCommit,
}: {
  ids: readonly string[]
  enabled: boolean
  onCommit: (order: string[], movedId: string, to: number) => void
}) {
  const listRef = useRef<T>(null)
  const [dragState, setDragState] = useState<{ id: string; order: string[] } | null>(null)
  const drag = useRef<{
    id: string
    startY: number
    originTop: number
    desired: number
    order: string[]
  } | null>(null)
  const before = useRef(new Map<string, number>())
  const order = dragState?.order ?? ids
  const orderKey = order.join(' ')

  const rows = () => [
    ...(listRef.current?.querySelectorAll<HTMLElement>(':scope > [data-row]') ?? []),
  ]

  /** Remembers where the rows are, so the ones that make room glide instead of jumping. */
  const recordTops = () => {
    before.current.clear()
    for (const row of rows()) before.current.set(row.dataset.row!, row.offsetTop)
  }

  useLayoutEffect(() => {
    if (before.current.size === 0) return
    const current = drag.current
    for (const row of rows()) {
      const id = row.dataset.row!
      if (current !== null && id === current.id) {
        row.style.transform = `translateY(${current.desired - row.offsetTop}px)`
        continue
      }
      const from = before.current.get(id)
      if (from === undefined || from === row.offsetTop || prefersReducedMotion()) continue
      row.animate(
        [{ transform: `translateY(${from - row.offsetTop}px)` }, { transform: 'translateY(0)' }],
        GLIDE,
      )
    }
    before.current.clear()
  }, [orderKey])

  function onPointerDown(id: string, event: ReactPointerEvent<HTMLElement>) {
    if (!enabled || event.button !== 0) return
    const row = event.currentTarget.closest<HTMLElement>('[data-row]')
    if (row === null) return
    event.preventDefault()
    const start = [...ids]
    drag.current = {
      id,
      startY: event.clientY,
      originTop: row.offsetTop,
      desired: row.offsetTop,
      order: start,
    }
    setDragState({ id, order: start })

    // The row moves in the DOM while dragging, which drops pointer capture: listen on window.
    const move = (moved: PointerEvent) => {
      const current = drag.current
      if (current === null) return
      current.desired = current.originTop + (moved.clientY - current.startY)
      const all = rows()
      const dragged = all.find((item) => item.dataset.row === current.id)
      if (dragged === undefined) return
      const height = dragged.offsetHeight
      const index = all.indexOf(dragged)
      // Slots as if the dragged row were taken out of the list.
      const center = current.desired + height / 2
      const others = all.filter((item) => item !== dragged)
      const target = others.filter((item, i) => {
        const top = item.offsetTop - (i >= index ? height : 0)
        return top + item.offsetHeight / 2 < center
      }).length
      dragged.style.transform = `translateY(${current.desired - dragged.offsetTop}px)`
      if (target !== index) {
        current.order = moveId(
          all.map((item) => item.dataset.row!),
          current.id,
          target,
        )
        recordTops()
        setDragState({ id: current.id, order: current.order })
      }
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      const current = drag.current
      drag.current = null
      if (current === null) return
      const dragged = rows().find((item) => item.dataset.row === current.id)
      if (dragged !== undefined) {
        const offset = current.desired - dragged.offsetTop
        dragged.style.transform = ''
        if (offset !== 0 && !prefersReducedMotion())
          dragged.animate(
            [{ transform: `translateY(${offset}px)` }, { transform: 'translateY(0)' }],
            { ...GLIDE, duration: 400 },
          )
      }
      setDragState(null)
      if (!sameOrder(current.order, start))
        onCommit(current.order, current.id, current.order.indexOf(current.id))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  function onKeyDown(id: string, event: KeyboardEvent<HTMLElement>) {
    if (!enabled) return
    const from = ids.indexOf(id)
    const to = keyTarget(event.key, from, ids.length)
    if (to === null) {
      if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) event.preventDefault()
      return
    }
    event.preventDefault()
    recordTops()
    onCommit(moveId(ids, id, to), id, to)
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLElement>(`[data-handle="${CSS.escape(id)}"]`)?.focus(),
    )
  }

  return {
    listRef,
    order,
    draggingId: dragState?.id ?? null,
    handleProps: (id: string) => ({
      'data-handle': id,
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => onPointerDown(id, event),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => onKeyDown(id, event),
    }),
  }
}
