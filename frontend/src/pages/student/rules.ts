import type { RuleNote } from '../../api/types'
import { plural } from '../../format'

/** What a reader sees where the teacher has not written a note yet: calm, never blank. */
export const NOTE_MISSING = 'Prowadzący jeszcze tego nie opisał.'

export interface NoteLine {
  label: string
  /** The teacher's words, or NOTE_MISSING. */
  text: string
  missing: boolean
}

/** The two labelled lines of an element: why it exists and what it really gives on the course. */
export function noteLines(note: RuleNote): [NoteLine, NoteLine] {
  return [line('Po co', note.purpose), line('Na zaliczeniu', note.consequence)]
}

function line(label: string, value: string): NoteLine {
  const text = value.trim()
  return text === ''
    ? { label, text: NOTE_MISSING, missing: true }
    : { label, text, missing: false }
}

/** Ranks in threshold order (the API promises it; the page must not depend on it). */
export function ranksInOrder<T extends { threshold: number }>(ranks: readonly T[]): T[] {
  return ranks.toSorted((a, b) => a.threshold - b.threshold)
}

/** A bonus's purchase limit per student: null = no limit, 0 = on the list but not for sale. */
export function bonusLimitText(limit: number | null): string {
  if (limit === null) return 'Bez limitu'
  if (limit === 0) return 'Teraz niedostępny'
  return `Najwyżej ${limit.toLocaleString('pl-PL')} ${plural(limit, 'raz', 'razy', 'razy')}`
}

export function countText(count: number, one: string, few: string, many: string): string {
  return `${count.toLocaleString('pl-PL')} ${plural(count, one, few, many)}`
}

/**
 * The story's description as paragraphs: a blank line (also one with spaces or Windows line ends)
 * starts a new one, single line breaks stay inside a paragraph, empty paragraphs go.
 */
export function storyParagraphs(description: string): string[] {
  return description
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '')
}
