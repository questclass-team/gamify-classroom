import { createContext, useContext } from 'react'

/** What the page card offers the page inside it: the slot at the right of its title row. */
export interface FrameValue {
  actionsSlot: HTMLElement | null
}

export const FrameContext = createContext<FrameValue>({ actionsSlot: null })

export function useFrame(): FrameValue {
  return useContext(FrameContext)
}
