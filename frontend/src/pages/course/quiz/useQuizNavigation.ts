import { useEffect, useState, type RefObject } from 'react'
import { useScrollTo } from '../../../lib/lenis'

/** The question navigator's reading position and jumps (ported from the lab's quiz). */

/** Which question is under the reading line (a third down the window) while scrolling. */
export function useActiveQuestion(rootRef: RefObject<HTMLElement | null>, ids: string[]): string {
  const [active, setActive] = useState(ids[0] ?? '')
  useEffect(() => {
    const root = rootRef.current
    if (root === null) return
    const onScroll = () => {
      const line = window.innerHeight * 0.33
      let current = ids[0] ?? ''
      for (const id of ids) {
        const element = root.querySelector<HTMLElement>(`[data-question="${id}"]`)
        if (element !== null && element.getBoundingClientRect().top <= line) current = id
      }
      setActive(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [rootRef, ids])
  return active
}

/**
 * Scrolls a question under the header (and under the navigator strip on narrow screens), then
 * moves the focus to its heading so reading continues there.
 */
export function useJumpToQuestion(rootRef: RefObject<HTMLElement | null>) {
  const scrollTo = useScrollTo()
  return (id: string) => {
    const root = rootRef.current
    if (root === null) return
    const element = root.querySelector<HTMLElement>(`[data-question="${id}"]`)
    if (element === null) return
    // The sticky header's height (it grows on phones) and, there, the navigator strip under it.
    const header = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--blask-head-h'),
    )
    const nav = root.querySelector<HTMLElement>('.blask-quiz-nav')
    const strip =
      nav !== null && getComputedStyle(nav).flexDirection === 'row' ? nav.offsetHeight + 8 : 0
    scrollTo(element, -((Number.isNaN(header) ? 64 : header) + 16 + strip))
    document.getElementById(`blask-q-${id}`)?.focus({ preventScroll: true })
  }
}
