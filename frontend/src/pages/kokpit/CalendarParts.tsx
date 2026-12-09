import { Link } from 'react-router'
import type { AgendaItem, Note } from '../../api/kokpit'
import type { SubmissionStatus } from '../../api/assignments'
import type { Role } from '../../api/types'
import { clock, itemTime } from './agenda'
import { StickyNoteIcon } from './kokpitIcons'
import { AGENDA_KIND, activityHref, groupColors, type KokpitGroup } from './kokpitParts'
import { noteLabel } from './noteRules'

/** The chip a student's own status wears: still to do, handed in, done. */
const STATUS_CHIP: Record<SubmissionStatus, string> = {
  none: 'blask-chip-todo',
  submitted: 'blask-chip-cobalt',
  late: 'blask-chip-light',
  graded: 'blask-chip-done',
}

/** A student's own status on a deadline ("Oddano", "Rozwiązany"); nothing for the rest. */
export function MyStatusChip({ item }: { item: Pick<AgendaItem, 'kind' | 'myStatus'> }) {
  if (item.myStatus === null) return null
  const text = AGENDA_KIND[item.kind].status[item.myStatus]
  return text === undefined ? null : (
    <span className={`blask-chip ${STATUS_CHIP[item.myStatus]}`}>{text}</span>
  )
}

/** The state the card and its full-screen view share: month, day, group filter. */
export interface CalendarState {
  month: Date
  selected: string
  group: string
  setGroup: (group: string) => void
  select: (date: Date) => void
  shiftMonth: (step: number) => void
}

/** The group filter both views show. */
export function GroupFilter({
  groups,
  value,
  onChange,
}: {
  groups: readonly KokpitGroup[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex min-w-0 items-center text-sm">
      <span className="sr-only">Grupa</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="blask-input h-9 w-auto max-w-[13rem] min-w-0 cursor-pointer rounded-full pr-8 pl-3.5 text-sm text-blask-ink"
      >
        <option value="all">Wszystkie grupy</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </select>
    </label>
  )
}

/** The calendar's day marks: a group's light per item, a paper square per note, then "+n". */
export function DayMarks({
  items,
  notes,
}: {
  items: readonly AgendaItem[]
  notes: readonly Note[]
}) {
  const extra = items.length + notes.length - 3
  return (
    <span aria-hidden="true" className="flex h-2 items-center gap-0.5">
      {items.slice(0, 3).map((item) => (
        <span
          key={item.id}
          data-due={AGENDA_KIND[item.kind].node === 'due' || undefined}
          className="blask-cal-dot size-1.5 rounded-full sm:size-2"
          style={{ background: groupColors(item.groupId).mark }}
        />
      ))}
      {notes.slice(0, Math.max(0, 3 - items.length)).map((note) => (
        <span
          key={note.id}
          data-color={note.color}
          className="blask-note-tag blask-note-tag--dot"
        />
      ))}
      {extra > 0 && (
        <span className="blask-num text-[0.6875rem] leading-none text-blask-graphite">
          +{extra}
        </span>
      )}
    </span>
  )
}

/** An item in the day agenda: time first, the group and the kind under the title. */
function AgendaRow({ item, role }: { item: AgendaItem; role: Role }) {
  const kind = AGENDA_KIND[item.kind]
  const Icon = kind.icon
  const colors = groupColors(item.groupId)
  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-t border-blask-line py-3 first:border-t-0">
      <span className="blask-num pt-0.5 text-sm font-semibold">{clock(item.at)}</span>
      <div className="min-w-0">
        <p className="flex items-start gap-2 leading-snug font-semibold">
          <span style={{ color: colors.ink }} className="mt-0.5">
            <Icon className="size-4" />
          </span>
          <Link
            to={activityHref(role, item.groupId, item.activityId)}
            className="blask-agenda-link"
          >
            {item.title}
          </Link>
        </p>
        <p
          className="mt-1 truncate text-sm font-medium"
          style={{ color: colors.ink }}
          title={item.groupName}
        >
          {item.groupName}
        </p>
        <p className="mt-2 flex flex-wrap gap-1.5">
          <span className="blask-chip blask-chip-line">
            {kind.label}, {kind.when(itemTime(item))}
          </span>
          {item.hidden && <span className="blask-chip blask-chip-todo">Ukryte</span>}
          <MyStatusChip item={item} />
        </p>
      </div>
    </li>
  )
}

/** A dated note in the day agenda: its time and a mini paper with the handwriting. */
function NoteAgendaRow({ note }: { note: Note }) {
  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-t border-blask-line py-3 first:border-t-0">
      {note.time !== null ? (
        <span className="blask-num pt-1 text-sm font-semibold">{note.time}</span>
      ) : (
        <span className="pt-1 text-sm leading-tight font-semibold">cały dzień</span>
      )}
      <div data-color={note.color} className="blask-note blask-note--mini">
        <span className="blask-note__strip">
          <span className="inline-flex items-center gap-1.5">
            <StickyNoteIcon className="size-3.5" />
            Notatka
          </span>
          <span className="truncate">{noteLabel(note)}</span>
        </span>
        <span
          className={`blask-hand block px-3 pt-1 pb-2 text-[1.375rem] leading-[1.1] ${note.done ? 'line-through decoration-(--note-accent) decoration-2 opacity-75' : ''}`}
        >
          {note.text}
          {note.done && <span className="sr-only"> (zrobione)</span>}
        </span>
      </div>
    </li>
  )
}

/** The day's items and notes, in time order. */
export function DayAgenda({
  items,
  notes,
  role,
}: {
  items: readonly AgendaItem[]
  notes: readonly Note[]
  role: Role
}) {
  if (items.length === 0 && notes.length === 0)
    return <p className="mt-3 text-sm text-blask-graphite">Brak wydarzeń tego dnia.</p>
  const rows = [
    ...items.map((item) => ({ key: clock(item.at), item, note: null })),
    ...notes.map((note) => ({ key: note.time ?? '00:00', item: null, note })),
  ].sort((a, b) => a.key.localeCompare(b.key))
  return (
    <ul className="mt-2">
      {rows.map((row) =>
        row.item !== null ? (
          <AgendaRow key={row.item.id} item={row.item} role={role} />
        ) : (
          <NoteAgendaRow key={row.note!.id} note={row.note!} />
        ),
      )}
    </ul>
  )
}
