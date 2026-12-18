import { useEffect, useState } from 'react'
import type { SystemMessage } from '../api/systemMessage'
import { BlaskNotice } from '../components/blask/BlaskNotice'
import { CloseIcon } from '../components/blask/icons'
import { BANNER_WORD, bannerMessage, readDismissed, saveDismissed } from './systemMessage'

/** setTimeout overflows past ~24.8 days; a message may last 30, so the check repeats daily. */
const RECHECK_MAX_MS = 24 * 60 * 60 * 1000

/**
 * The system message under the header, for every signed-in user: info or warning look (the word
 * before the text says which), gone once it expires, and closed for the rest of the browser
 * session by its button (remembered per login and per message, so a new one shows again).
 */
export function SystemMessageBanner({
  message,
  login,
}: {
  message: SystemMessage | null
  login: string
}) {
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState(() => readDismissed(sessionStorage, login))
  const shown = bannerMessage(message, now, dismissed)
  const expiresAt = shown?.expiresAt

  useEffect(() => {
    if (expiresAt === undefined) return
    const left = Date.parse(expiresAt) - Date.now()
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(left, RECHECK_MAX_MS))
    return () => window.clearTimeout(timer)
  }, [expiresAt, now])

  if (shown === null) return null
  return (
    <aside aria-label="Komunikat systemowy" className="-mb-2 sm:-mb-4">
      <div className="relative">
        <BlaskNotice
          tone={shown.level === 'warning' ? 'partial' : 'info'}
          announce={false}
          className="pr-12"
        >
          <p className="break-words">
            <span className="font-semibold">{BANNER_WORD[shown.level]}:</span> {shown.text}
          </p>
        </BlaskNotice>
        <button
          type="button"
          className="blask-icon-btn absolute top-1.5 right-1.5 size-9"
          aria-label="Zamknij komunikat"
          onClick={() => {
            saveDismissed(sessionStorage, login, shown)
            setDismissed(shown.updatedAt)
          }}
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
    </aside>
  )
}
