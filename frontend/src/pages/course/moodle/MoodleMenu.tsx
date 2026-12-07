import { useEffect, useId, useRef, type ReactNode } from 'react'
import { MoreIcon } from '../courseIcons'

export interface MoodleMenuItem {
  label: string
  onSelect: () => void
  icon?: ReactNode
  /** Opens a dialog (said to assistive tech). */
  dialog?: boolean
  danger?: boolean
}

// Feature checks, once: invoker commands open the popover natively (popovertarget before them),
// native focusgroup infers the menu roles and arrow keys (script and explicit roles before it).
const INVOKERS =
  typeof HTMLButtonElement !== 'undefined' && 'command' in HTMLButtonElement.prototype
const FOCUSGROUP = typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype
const ANCHORED = typeof CSS !== 'undefined' && CSS.supports('position-area: block-end')

/**
 * Moodle's ⋮ actions menu ("Edytuj"): a button that opens a popover menu of commands. The browser
 * opens and closes it (click, Enter, Space, Esc, a click outside); a keyboard open moves into it,
 * the arrows, Home and End walk the items, Tab leaves and closes it.
 */
export function MoodleMenu({
  label,
  items,
  text,
  className = '',
}: {
  /** The button's accessible name: "Edytuj: Sylabus kursu". */
  label: string
  items: MoodleMenuItem[]
  /** Visible text beside the ⋮ ("Edytuj"); icon only when omitted. */
  text?: string
  className?: string
}) {
  const id = useId()
  const triggerId = `${id}-trigger`
  const menuId = `${id}-menu`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const byPointer = useRef(false)

  useEffect(() => {
    const trigger = triggerRef.current
    const menu = menuRef.current
    if (trigger === null || menu === null) return
    const enabled = () => [...menu.querySelectorAll<HTMLButtonElement>('button:not([disabled])')]

    const onToggle = (event: Event) => {
      const open = (event as ToggleEvent).newState === 'open'
      trigger.setAttribute('aria-expanded', String(open))
      if (open && !ANCHORED) {
        // No anchor positioning: below the trigger, right edges aligned, kept on screen.
        const rect = trigger.getBoundingClientRect()
        const width = menu.offsetWidth
        const height = menu.offsetHeight
        const below = rect.bottom + 4 + height <= window.innerHeight
        menu.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`
        menu.style.top = `${below ? rect.bottom + 4 : Math.max(8, rect.top - height - 4)}px`
      }
      if (open && !byPointer.current) enabled()[0]?.focus()
      byPointer.current = false
    }

    const onMenuKey = (event: KeyboardEvent) => {
      const list = enabled()
      const current = list.indexOf(document.activeElement as HTMLButtonElement)
      if (current < 0) return
      let next: number | null = null
      if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = list.length - 1
      else if (!FOCUSGROUP && event.key === 'ArrowDown') next = (current + 1) % list.length
      else if (!FOCUSGROUP && event.key === 'ArrowUp')
        next = (current - 1 + list.length) % list.length
      if (next === null) return
      event.preventDefault()
      list[next]?.focus({ preventScroll: true })
    }

    const onTriggerKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowDown') return
      event.preventDefault()
      if (menu.matches(':popover-open')) enabled()[0]?.focus()
      else trigger.click()
    }

    // Tab out of the menu closes it, so focus never stays in hidden content.
    const onFocusOut = (event: FocusEvent) => {
      const to = event.relatedTarget as Node | null
      if (to !== null && !menu.contains(to) && to !== trigger && menu.matches(':popover-open'))
        menu.hidePopover()
    }

    const onPointer = () => {
      byPointer.current = true
    }

    menu.addEventListener('toggle', onToggle)
    menu.addEventListener('keydown', onMenuKey)
    menu.addEventListener('focusout', onFocusOut)
    trigger.addEventListener('keydown', onTriggerKey)
    trigger.addEventListener('pointerdown', onPointer)
    return () => {
      menu.removeEventListener('toggle', onToggle)
      menu.removeEventListener('keydown', onMenuKey)
      menu.removeEventListener('focusout', onFocusOut)
      trigger.removeEventListener('keydown', onTriggerKey)
      trigger.removeEventListener('pointerdown', onPointer)
    }
  }, [])

  function select(item: MoodleMenuItem) {
    triggerRef.current?.focus()
    menuRef.current?.hidePopover()
    item.onSelect()
  }

  const opener = INVOKERS
    ? ({ commandfor: menuId, command: 'toggle-popover' } as Record<string, string>)
    : { popoverTarget: menuId }

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded="false"
        {...opener}
        className={`blask-mdl-menu-btn ${text !== undefined ? 'blask-mdl-menu-btn--text' : ''} ${className}`}
      >
        {text !== undefined && <span aria-hidden="true">{text}</span>}
        <MoreIcon className="size-4" />
      </button>
      <div ref={menuRef} id={menuId} popover="auto" className="blask-mdl-menu">
        <div
          {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
          role={FOCUSGROUP ? undefined : 'menu'}
          aria-labelledby={triggerId}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={FOCUSGROUP ? undefined : 'menuitem'}
              aria-haspopup={item.dialog ? 'dialog' : undefined}
              data-danger={item.danger || undefined}
              onClick={() => select(item)}
              className="blask-mdl-menu__item"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
