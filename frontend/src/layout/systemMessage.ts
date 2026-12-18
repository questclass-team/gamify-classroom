import { createContext, useContext } from 'react'
import type { SystemMessage } from '../api/systemMessage'
import type { LoadState } from '../api/useApiData'

/** The word before the text: the level is never told by colour alone. */
export const BANNER_WORD = { info: 'Komunikat', warning: 'Ostrzeżenie' } as const

/** sessionStorage key prefix: `<prefix>:<login>` holds the `updatedAt` of the message closed. */
export const DISMISSED_KEY = 'questclass.system-message-dismissed'

/**
 * The message the banner shows at `now`: none without a message, once it has expired, or when
 * this user closed this very message (same `updatedAt`) earlier in the browser session; a newer
 * message shows again.
 */
export function bannerMessage(
  message: SystemMessage | null,
  now: number,
  dismissedUpdatedAt: string | null,
): SystemMessage | null {
  if (message === null) return null
  if (Date.parse(message.expiresAt) <= now) return null
  return message.updatedAt === dismissedUpdatedAt ? null : message
}

/** Per login, so someone else signing in on the same tab still sees the message. */
export function readDismissed(storage: Storage, login: string): string | null {
  return storage.getItem(`${DISMISSED_KEY}:${login}`)
}

export function saveDismissed(storage: Storage, login: string, message: SystemMessage): void {
  storage.setItem(`${DISMISSED_KEY}:${login}`, message.updatedAt)
}

export interface SystemMessageValue {
  /** GET /api/core/system-message as the shell loaded it (ready null: no message). */
  state: LoadState<SystemMessage | null>
  reload: () => void
  /** Sets the message after the admin published (the PUT's answer) or removed it (null). */
  replace: (message: SystemMessage | null) => void
}

export const SystemMessageContext = createContext<SystemMessageValue | null>(null)

/** The system message the shell shows in its banner, shared with the admin's editor. */
export function useSystemMessage(): SystemMessageValue {
  const value = useContext(SystemMessageContext)
  if (value === null) throw new Error('useSystemMessage must be used inside <AppShell>')
  return value
}
