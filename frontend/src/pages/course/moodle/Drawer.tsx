import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { CloseIcon } from '../../../components/blask/icons'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * A Moodle drawer at one edge of the course page: from 64rem up a sticky column beside the page
 * card, below that a panel over the page (a modal dialog: Esc closes it, Tab stays inside, the
 * page behind is inert, handled by the frame). Closed, it is hidden from everyone.
 */
export function Drawer({
  side,
  open,
  overlay,
  label,
  closeLabel,
  onClose,
  focusToken,
  closeRef,
  bar,
  children,
}: {
  side: 'start' | 'end'
  open: boolean
  /** Open below 64rem: covers the page. */
  overlay: boolean
  /** The dialog's name while it covers the page. */
  label: string
  closeLabel: string
  onClose: () => void
  /** Changes when the user opens the drawer: the close button takes the focus. */
  focusToken: number
  closeRef: RefObject<HTMLButtonElement | null>
  /** Controls beside the close button (the index's ⋮ menu). */
  bar?: ReactNode
  children: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (focusToken > 0) closeRef.current?.focus()
  }, [focusToken, closeRef])

  useEffect(() => {
    if (!overlay) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      // An open popover menu inside takes Esc first: it closes the menu, not the drawer.
      if (event.key === 'Escape' && rootRef.current?.querySelector(':popover-open') == null)
        onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [overlay, onClose])

  /** Covering the page, Tab and Shift+Tab wrap around inside the drawer. */
  function trap(event: KeyboardEvent<HTMLDivElement>) {
    if (!overlay || event.key !== 'Tab' || rootRef.current === null) return
    const items = [...rootRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) =>
      item.checkVisibility(),
    )
    const first = items[0]
    const last = items.at(-1)
    if (first === undefined || last === undefined) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      ref={rootRef}
      className="blask-mdl-drawer"
      data-side={side}
      data-open={open || undefined}
      data-overlay={overlay || undefined}
      role={overlay ? 'dialog' : undefined}
      aria-modal={overlay || undefined}
      aria-label={overlay ? label : undefined}
      onKeyDown={trap}
    >
      <div className="blask-mdl-drawer__bar">
        <button
          ref={closeRef}
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="blask-mdl-icon-btn"
        >
          <CloseIcon className="size-[1.125rem]" />
        </button>
        {bar}
      </div>
      <div className="blask-mdl-drawer__body" data-lenis-prevent>
        {children}
      </div>
    </div>
  )
}
