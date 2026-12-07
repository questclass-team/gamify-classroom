import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { useFrame } from './frameContext'

/*
 * Building blocks of the Moodle look (SCRUM-41), shared by the course, assignment and quiz pages.
 * Styles: styles/blask/moodle.css.
 */

type BoxTone = 'plain' | 'info' | 'feedback'

/** A plain box (dates, instructions); `info` is Moodle's light blue notice, `feedback` a comment. */
export function MoodleBox({
  tone = 'plain',
  className,
  children,
}: {
  tone?: BoxTone
  className?: string
  children: ReactNode
}) {
  const toneClass = tone === 'plain' ? '' : ` blask-mdl-box--${tone}`
  return <div className={`blask-mdl-box${toneClass} ${className ?? ''}`}>{children}</div>
}

export interface MoodleDate {
  label: string
  value: ReactNode
}

/** "Otwarto: poniedziałek, 19 października 2026, 11:45", one line per date. */
export function MoodleDates({ items }: { items: MoodleDate[] }) {
  return (
    <dl className="blask-mdl-dates">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}:</dt> <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export interface MoodleRow {
  label: string
  value: ReactNode
}

/** A summary table: bold labels on a grey column, values beside them, optional caption and footer. */
export function MoodleSummary({
  caption,
  rows,
  footer,
  className,
}: {
  caption?: ReactNode
  rows: MoodleRow[]
  footer?: ReactNode
  className?: string
}) {
  return (
    <div className={`blask-mdl-summary ${className ?? ''}`}>
      {caption !== undefined && <div className="blask-mdl-summary__caption">{caption}</div>}
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {footer !== undefined && <div className="blask-mdl-summary__footer">{footer}</div>}
    </div>
  )
}

export interface MoodleCrumb {
  label: string
  /** Omit for the current page (always the last crumb). */
  to?: string
}

/** The page card's breadcrumb: cobalt links, " / " between, the current page plain and last. */
export function MoodleCrumbs({ items }: { items: MoodleCrumb[] }) {
  return (
    <nav aria-label="Ścieżka" className="blask-mdl-crumbs">
      <ol>
        {items.map((item, index) => (
          <li key={`${index}-${item.label}`}>
            {item.to !== undefined && index < items.length - 1 ? (
              <Link to={item.to}>{item.label}</Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** The page's h1 with an optional outline icon before it and actions at the right. */
export function MoodleTitle({
  id,
  icon,
  actions,
  children,
}: {
  id?: string
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="blask-mdl-title">
      {icon !== undefined && (
        <span aria-hidden="true" className="blask-mdl-title__icon">
          {icon}
        </span>
      )}
      <h1 id={id} className="blask-mdl-title__text">
        {children}
      </h1>
      {actions !== undefined && <div className="blask-mdl-title__actions">{actions}</div>}
    </div>
  )
}

/** Puts a page's controls (Tryb edycji) at the right of the card's title row. */
export function FrameActions({ children }: { children: ReactNode }) {
  const { actionsSlot } = useFrame()
  return actionsSlot === null ? null : createPortal(children, actionsSlot)
}
