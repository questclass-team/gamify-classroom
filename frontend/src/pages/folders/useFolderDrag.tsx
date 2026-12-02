import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { gsap } from '../../lib/gsap'
import { prefersReducedMotion } from '../../lib/useReducedMotion'
import { CourseBanner } from '../course/banner/CourseBanner'
import type { FolderGroup } from './FolderArt'

/** Drop target ids besides folder ids: out of every folder, and "make a new folder with it". */
export const DROP_ROOT = 'root'
export const DROP_NEW = 'new'

export interface DropRequest {
  group: FolderGroup
  /** A folder id, `DROP_ROOT` or `DROP_NEW`. */
  target: string
  /** The floating paper, still on screen: the drop may fly it into the folder. */
  ghost: HTMLElement
}

const SLOP = 6
const EDGE = 72

const preventTouch = (event: TouchEvent) => event.preventDefault()

/**
 * Drag a group onto a folder (ported from the lab) by the grip on its cover, with any pointer: a
 * mouse or pen after a few pixels, a finger at once. Targets are elements with
 * `data-drop-folder`; the one under the pointer is `over`. Near the top or bottom edge the page
 * scrolls; Esc cancels and the paper returns. The keyboard path is the card's folder menu.
 */
export function useFolderDrag({
  onDrop,
  canDrop,
}: {
  onDrop: (request: DropRequest) => Promise<void> | void
  canDrop: (group: FolderGroup, target: string) => boolean
}) {
  const [state, setState] = useState<{ group: FolderGroup; over: string | null } | null>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const session = useRef<(() => void) | null>(null)
  const handlers = useRef({ onDrop, canDrop })
  useLayoutEffect(() => {
    handlers.current = { onDrop, canDrop }
  })

  useEffect(() => () => session.current?.(), [])

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>, group: FolderGroup) => {
    if (event.button !== 0 || session.current !== null) return
    event.preventDefault()
    const source = event.currentTarget.closest<HTMLElement>('[data-flip-id]') ?? event.currentTarget
    const root = document.documentElement
    const pointerId = event.pointerId
    const touch = event.pointerType === 'touch'
    const start = { x: event.clientX, y: event.clientY }
    const last = { ...start }
    let active = false
    let placed = false
    let over: string | null = null
    let frame = 0

    const hitTest = () => {
      const target = document
        .elementFromPoint(last.x, last.y)
        ?.closest<HTMLElement>('[data-drop-folder]')?.dataset.dropFolder
      const next = target !== undefined && handlers.current.canDrop(group, target) ? target : null
      if (next === over) return
      over = next
      setState((current) => current && { ...current, over: next })
    }

    const place = () => {
      const ghost = ghostRef.current
      if (ghost === null) return
      gsap.set(ghost, { x: last.x - ghost.offsetWidth / 2, y: last.y - 28, autoAlpha: 1 })
      if (!placed) {
        placed = true
        if (!prefersReducedMotion())
          gsap.fromTo(
            ghost.firstElementChild,
            { scale: 0.8, rotation: 0 },
            { scale: 1, rotation: -3, duration: 0.5, ease: 'expo.out' },
          )
      }
    }

    // Each frame: follow the pointer and scroll when it rests near the top or bottom edge.
    const tick = () => {
      place()
      const height = window.innerHeight
      const push =
        last.y < EDGE
          ? -(EDGE - last.y) / EDGE
          : last.y > height - EDGE
            ? (last.y - height + EDGE) / EDGE
            : 0
      if (push !== 0) {
        window.scrollBy(0, Math.round(push * 16))
        hitTest()
      }
      frame = requestAnimationFrame(tick)
    }

    const begin = () => {
      active = true
      document.addEventListener('touchmove', preventTouch, { passive: false })
      root.classList.add('blask-dragging-page')
      window.getSelection()?.removeAllRanges()
      setState({ group, over: null })
      frame = requestAnimationFrame(tick)
    }

    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('touchmove', preventTouch)
    }

    const end = () => {
      stop()
      root.classList.remove('blask-dragging-page')
      session.current = null
      setState(null)
    }

    const finish = async (target: string | null) => {
      stop()
      const ghost = ghostRef.current
      if (ghost !== null && target !== null) {
        await handlers.current.onDrop({ group, target, ghost })
      } else if (ghost !== null && source.isConnected && !prefersReducedMotion()) {
        // Let go outside a folder: the paper slides back into its card.
        const home = source.getBoundingClientRect()
        await gsap.to(ghost, {
          x: home.left + home.width / 2 - ghost.offsetWidth / 2,
          y: home.top + 12,
          autoAlpha: 0,
          scale: 0.9,
          duration: 0.45,
          ease: 'expo.out',
        })
      }
      end()
    }

    function onMove(move: PointerEvent) {
      if (move.pointerId !== pointerId) return
      last.x = move.clientX
      last.y = move.clientY
      if (!active) {
        if (Math.hypot(last.x - start.x, last.y - start.y) < SLOP) return
        begin()
      }
      hitTest()
    }

    function onUp(up: PointerEvent) {
      if (up.pointerId !== pointerId) return
      if (active) void finish(over)
      else end()
    }

    function onCancel(cancel: PointerEvent) {
      if (cancel.pointerId !== pointerId) return
      if (active) void finish(null)
      else end()
    }

    function onKey(key: KeyboardEvent) {
      if (key.key !== 'Escape' || !active) return
      key.preventDefault()
      key.stopPropagation()
      void finish(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    if (touch) begin()
    session.current = end
  }

  const ghost = state !== null && (
    <div
      ref={ghostRef}
      aria-hidden="true"
      className="blask-drag-ghost"
      style={{ visibility: 'hidden' }}
    >
      <span className="block">
        <span className="blask-drag-ghost__paper">
          <CourseBanner
            banner={state.group.banner}
            seed={state.group.id}
            aspect={4 / 3}
            className="size-full [clip-path:inset(0_round_10px)]"
          />
        </span>
        <span className="blask-drag-ghost__title">{state.group.name}</span>
      </span>
    </div>
  )

  return { draggingId: state?.group.id ?? null, over: state?.over ?? null, onPointerDown, ghost }
}
