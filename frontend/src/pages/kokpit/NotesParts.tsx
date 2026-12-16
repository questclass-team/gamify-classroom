import { useId, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router'
import {
  NOTE_COLORS,
  NOTE_TEXT_MAX_LENGTH,
  type Note,
  type NoteColor,
  type NoteRequest,
} from '../../api/kokpit'
import type { Role } from '../../api/types'
import { Button } from '../../components/blask/Button'
import { CheckIcon } from '../../components/blask/icons'
import { isoDay } from '../course/courseDates'
import { ArrowUpRightIcon } from './kokpitIcons'
import { activityHref, groupHref, type KokpitGroup } from './kokpitParts'
import { NOTE_COLOR_LABEL, checkNote, noteDay, noteLabel, noteRelative } from './noteRules'

/** A glossy cobalt glass push-pin: a lit sphere on a short steel neck, casting a soft shadow. */
export function PushPin({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 44"
      className={`pointer-events-none ${className}`}
      width="40"
      height="44"
    >
      <defs>
        <radialGradient id={`${id}-head`} cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#c9d0ff" />
          <stop offset="0.28" stopColor="#6d7bff" />
          <stop offset="0.62" stopColor="#2b3bff" />
          <stop offset="1" stopColor="#141a8a" />
        </radialGradient>
        <radialGradient id={`${id}-rim`} cx="50%" cy="80%" r="60%">
          <stop offset="0" stopColor="#a48bff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#a48bff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      {/* Shadow on the paper, thrown down and to the right. */}
      <ellipse
        cx="25"
        cy="34"
        rx="9"
        ry="4.5"
        fill="#0b1060"
        opacity="0.28"
        filter={`url(#${id}-blur)`}
      />
      <path d="M19.2 24 L20 36 L20.8 24 Z" fill="#8a90b4" />
      <circle cx="20" cy="16" r="11" fill={`url(#${id}-head)`} />
      <circle cx="20" cy="16" r="11" fill={`url(#${id}-rim)`} />
      <ellipse cx="16" cy="11.5" rx="4.2" ry="2.8" fill="#fff" opacity="0.85" />
      <circle cx="25" cy="21" r="1.4" fill="#fff" opacity="0.35" />
    </svg>
  )
}

/** "18:30" underlined with a hand-drawn stroke in the note's accent. */
function Underlined({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-block">
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        className="absolute -bottom-1 left-[-4%] h-[0.32em] w-[108%] overflow-visible"
      >
        <path
          d="M2 6.5 C 22 3.5, 48 3, 98 4.8"
          fill="none"
          stroke="var(--note-accent)"
          strokeWidth="2.6"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  )
}

/** The paper: header strip (course or "Osobiste", relative time), handwriting, a link line. */
export function NotePaper({
  note,
  role,
  now,
  ref,
  className = '',
  children,
  top = false,
}: {
  note: Pick<Note, 'groupId' | 'groupName' | 'color'> & Partial<Note>
  role: Role
  now: Date
  ref?: Ref<HTMLDivElement>
  className?: string
  /** Replaces the handwriting (the editor writes on the paper). */
  children?: ReactNode
  top?: boolean
}) {
  const done = note.done === true
  const date = note.date ?? null
  const time = note.time ?? null
  return (
    <div
      ref={ref}
      data-color={note.color}
      data-note-top={top || undefined}
      className={`blask-note ${className}`}
    >
      <div className="blask-note__strip">
        <span className="min-w-0 truncate">{noteLabel(note)}</span>
        {note.text !== undefined && (
          <span className="blask-num flex-none">{noteRelative({ date, time, done }, now)}</span>
        )}
      </div>
      {children ?? (
        <div className="blask-note__body">
          <p className="blask-hand blask-note__text">
            <span className="blask-strike__line" data-done={done}>
              {note.text}
            </span>
            {date !== null && (
              <>
                <br />
                <span className="blask-strike__line text-[0.82em]" data-done={done}>
                  <span className="blask-note__soft">
                    {noteDay(date, isoDay(now))}
                    {time !== null ? ' o ' : ''}
                  </span>
                  {time !== null && (done ? time : <Underlined>{time}</Underlined>)}
                </span>
              </>
            )}
            {done && <span className="sr-only"> (zrobione)</span>}
          </p>
          {note.groupId !== null && note.groupName !== null && (
            <Link
              to={
                note.activityId != null
                  ? activityHref(role, note.groupId, note.activityId)
                  : groupHref(role, note.groupId)
              }
              className="blask-note__link"
              onPointerDown={(event) => event.stopPropagation()}
            >
              {note.activityId != null ? 'Otwórz w kursie' : 'Otwórz kurs'}
              <span className="sr-only">: {note.groupName}</span>
              <ArrowUpRightIcon className="size-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

/** The small sticky square in the list: the time in handwriting, or a check when done. */
export function NoteTag({ note, today }: { note: Note; today: string }) {
  return (
    <span aria-hidden="true" data-color={note.color} className="blask-note-tag">
      {note.done ? (
        <CheckIcon className="size-4" />
      ) : (
        <span className="blask-hand">
          {note.time ?? (note.date !== null ? noteDay(note.date, today) : '—')}
        </span>
      )}
    </span>
  )
}

/** New note or edit: the user writes on the paper itself; the options sit under it. */
export function NoteEditor({
  initial,
  groups,
  role,
  now,
  saving,
  error,
  onSave,
  onCancel,
}: {
  initial: Note | null
  groups: readonly KokpitGroup[]
  role: Role
  now: Date
  saving: boolean
  /** The server's answer to the last save. */
  error: string | null
  onSave: (request: NoteRequest) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(initial?.text ?? '')
  const [groupId, setGroupId] = useState<string | null>(initial?.groupId ?? null)
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [color, setColor] = useState<NoteColor>(initial?.color ?? 'lavender')
  const [problem, setProblem] = useState<'text' | 'date' | null>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const groupName = groups.find((group) => group.id === groupId)?.name ?? null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    const request: NoteRequest = {
      text: text.trim(),
      groupId,
      // The activity stays only while the note stays in its course.
      activityId: groupId !== null && groupId === initial?.groupId ? initial.activityId : null,
      date: date || null,
      time: time || null,
      color,
    }
    const errors = checkNote(request)
    if (errors.text !== undefined) {
      setProblem('text')
      textRef.current?.focus()
      return
    }
    if (errors.date !== undefined || errors.time !== undefined) {
      setProblem('date')
      dateRef.current?.focus()
      return
    }
    onSave(request)
  }

  const message =
    problem === 'text'
      ? text.trim() === ''
        ? 'Napisz coś na notatce.'
        : `Notatka może mieć najwyżej ${NOTE_TEXT_MAX_LENGTH} znaków.`
      : problem === 'date'
        ? 'Godzina potrzebuje dnia: wybierz dzień.'
        : error

  return (
    <form
      noValidate
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !saving) {
          event.preventDefault()
          onCancel()
        }
      }}
      aria-labelledby={`${id}-title`}
      aria-busy={saving || undefined}
      className="blask-pop"
    >
      <h3 id={`${id}-title`} className="sr-only">
        {initial !== null ? 'Edytuj notatkę' : 'Nowa notatka'}
      </h3>
      <div className="blask-note-stage">
        <NotePaper
          note={{ groupId, groupName, color }}
          role={role}
          now={now}
          top
          className="blask-note--editing"
        >
          <div className="blask-note__body">
            <label htmlFor={`${id}-text`} className="sr-only">
              Treść notatki
            </label>
            <textarea
              id={`${id}-text`}
              ref={textRef}
              // The editor opens on the user's request: writing starts at once.
              autoFocus
              rows={3}
              maxLength={NOTE_TEXT_MAX_LENGTH}
              value={text}
              placeholder="Co zapisać?"
              aria-invalid={problem === 'text' || undefined}
              aria-describedby={problem === 'text' ? `${id}-error` : undefined}
              onChange={(event) => {
                setText(event.target.value)
                if (problem === 'text') setProblem(null)
              }}
              className="blask-hand blask-note__input"
            />
          </div>
        </NotePaper>
        <PushPin className="blask-note-stage__pin" />
      </div>

      <div className="mt-5 grid gap-3">
        <label className="grid gap-1.5 text-sm font-semibold">
          Kurs
          <select
            value={groupId ?? ''}
            onChange={(event) => setGroupId(event.target.value || null)}
            className="blask-input h-10 cursor-pointer font-normal"
          >
            <option value="">Osobista, bez kursu</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">
            Dzień
            <input
              ref={dateRef}
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value)
                if (problem === 'date') setProblem(null)
              }}
              aria-invalid={problem === 'date' || undefined}
              aria-describedby={problem === 'date' ? `${id}-error` : `${id}-date-hint`}
              className="blask-input h-10 min-w-0 font-normal"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Godzina
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className="blask-input h-10 min-w-0 font-normal"
            />
          </label>
        </div>
        <p id={`${id}-date-hint`} className="-mt-1 text-[0.8125rem] text-blask-graphite">
          Opcjonalnie. Notatka z dniem pojawi się w kalendarzu.
        </p>
        <fieldset>
          <legend className="text-sm font-semibold">Kolor</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {NOTE_COLORS.map((option) => (
              <label key={option} className="blask-note-swatch" data-color={option}>
                <input
                  type="radio"
                  name={`${id}-color`}
                  value={option}
                  checked={color === option}
                  onChange={() => setColor(option)}
                  className="sr-only"
                />
                <span aria-hidden="true" className="blask-note-swatch__chip">
                  <CheckIcon className="size-3.5" />
                </span>
                <span className="sr-only">{NOTE_COLOR_LABEL[option]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm font-medium text-blask-raspberry empty:hidden"
        >
          {message}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="quiet" size="sm" disabled={saving} onClick={onCancel}>
            Anuluj
          </Button>
          <Button variant="primary" size="sm" type="submit" busy={saving} busyLabel="Zapisywanie…">
            {initial !== null ? 'Zapisz' : 'Przypnij notatkę'}
          </Button>
        </div>
      </div>
    </form>
  )
}
