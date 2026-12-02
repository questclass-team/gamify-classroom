import { ArchiveIcon } from './icons'

/** Marks an archived group: a neutral outline chip with the archive icon and the word. */
export function ArchivedChip({ className = '' }: { className?: string }) {
  return (
    <span className={`blask-chip blask-chip-line ${className}`}>
      <ArchiveIcon className="size-3.5" />
      Zarchiwizowana
    </span>
  )
}
