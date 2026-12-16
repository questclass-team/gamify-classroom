import { useId, type CSSProperties } from 'react'
import type { FolderColor } from '../../api/kokpit'
import type { Banner } from '../../api/types'
import { groupTone } from '../../components/blask/groupTone'
import { CourseBanner } from '../course/banner/CourseBanner'

/** What a folder shows of a group: its cover and its initial. */
export interface FolderGroup {
  id: string
  name: string
  banner: Banner | null
}

/** Where the papers stand in the folder's mouth, by how many peek out: left %, top %, tilt. */
const PAPER_SPOTS: Record<number, readonly (readonly [number, number, number])[]> = {
  1: [[34, 6, -3]],
  2: [
    [20, 8, -7],
    [47, 4, 5],
  ],
  3: [
    [11, 10, -10],
    [34, 3, -1],
    [57, 8, 8],
  ],
}

/**
 * A soft glass folder (ported from the lab): an opaque back with a tab in the folder colour, the
 * groups peeking out of its mouth as mini covers, a frosted translucent front tilted toward the
 * viewer and a glow of the same colour under it. Decorative; the button around it is labelled.
 * Sized by its container (`cqw`), so the same art works in the grid and next to a heading.
 */
export function FolderArt({
  color,
  papers,
  size = 'md',
  className = '',
}: {
  color: FolderColor
  /** The groups that peek out as mini covers (the first three are drawn). */
  papers: readonly FolderGroup[]
  /** `sm` is the folder next to the opened folder's name: no group marks. */
  size?: 'md' | 'sm'
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  const shown = papers.slice(0, 3)
  const spots = PAPER_SPOTS[shown.length] ?? []
  return (
    <span
      aria-hidden="true"
      data-folder-color={color}
      data-size={size}
      className={`blask-folder-art ${className}`}
    >
      <span className="blask-folder-art__glow" />
      <svg viewBox="0 0 320 256" className="blask-folder-art__back">
        <defs>
          <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--blask-folder-hi)' }} />
            <stop offset="0.7" style={{ stopColor: 'var(--blask-folder-lo)' }} />
          </linearGradient>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path
          d="M22 68 Q22 40 50 40 L116 40 Q128 40 138 46 L152 55 Q160 60 172 60 L272 60 Q298 60 298 86 L298 236 L22 236 Z"
          fill={`url(#${id}-back)`}
        />
        {/* The light catches the top edge of the back and its tab. */}
        <path
          d="M23.5 68 Q23.5 41.5 50 41.5 L116 41.5 Q127.5 41.5 137 47.5 L151 56.5 Q159.5 61.5 172 61.5 L272 61.5 Q296.5 61.5 296.5 86"
          fill="none"
          stroke={`url(#${id}-rim)`}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className="blask-folder-art__mouth">
        {shown.map((group, index) => {
          const [left, top, tilt] = spots[index]!
          return (
            <span
              key={group.id}
              className="blask-folder-paper"
              style={
                {
                  left: `${left}%`,
                  top: `${top}%`,
                  '--blask-paper-tilt': `${tilt}deg`,
                } as CSSProperties
              }
            >
              <CourseBanner
                banner={group.banner}
                seed={group.id}
                aspect={0.75}
                className="size-full [clip-path:inset(0_round_2cqw)]"
              />
            </span>
          )
        })}
      </span>
      <span className="blask-folder-art__front">
        <span className="blask-folder-art__sheen" />
        {size === 'md' && papers.length > 0 && (
          <span className="blask-folder-art__marks">
            {papers.slice(0, 3).map((group) => (
              <span
                key={group.id}
                className="blask-folder-art__mark"
                style={{ background: groupTone(group.id).mid }}
              >
                {group.name.charAt(0)}
              </span>
            ))}
            {papers.length > 3 && (
              <span className="blask-folder-art__mark blask-folder-art__mark--more">
                +{papers.length - 3}
              </span>
            )}
          </span>
        )}
      </span>
    </span>
  )
}
