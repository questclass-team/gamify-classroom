import { NOTE_COLORS, NOTE_TEXT_MAX_LENGTH, type Note, type NoteRequest } from '../../api/kokpit'
import { plural } from '../../format'
import { dayDate, isoDay } from '../course/courseDates'
import { isIsoDate, type Errors } from '../course/courseForm'
import { daysBetween } from './agenda'

/**
 * Kokpit's notes (ported from the lab's NotesStore): the rules of a note, shared by the editor
 * and the MSW handlers (keys there become PascalCase), the order of the stack and the words the
 * paper speaks in. "Now" is always passed in, so the words follow the real clock.
 */

export const NOTE_COLOR_LABEL: Record<Note['color'], string> = {
  peri: 'Barwinek',
  lavender: 'Lawenda',
  mist: 'Mgła',
  rose: 'Róż',
  azure: 'Lazur',
}

export type NoteCategory = 'kursy' | 'osobiste'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** The note rules (the group and activity are checked against the caller's groups elsewhere). */
export function checkNote(note: NoteRequest): Errors<keyof NoteRequest> {
  const errors: Errors<keyof NoteRequest> = {}
  const text = note.text.trim()
  if (text === '') errors.text = 'Napisz coś na notatce.'
  else if (text.length > NOTE_TEXT_MAX_LENGTH)
    errors.text = `Notatka może mieć najwyżej ${NOTE_TEXT_MAX_LENGTH} znaków.`
  if (note.date !== null && !isIsoDate(note.date)) errors.date = 'Podaj poprawny dzień.'
  if (note.time !== null) {
    if (!TIME.test(note.time)) errors.time = 'Podaj godzinę w formacie GG:MM.'
    else if (note.date === null) errors.date = 'Godzina potrzebuje dnia: wybierz dzień.'
  }
  if (note.activityId !== null && note.groupId === null)
    errors.activityId = 'Aktywność należy do kursu: wybierz kurs.'
  if (!(NOTE_COLORS as readonly string[]).includes(note.color)) errors.color = 'Wybierz kolor.'
  return errors
}

export function noteCategory(note: Pick<Note, 'groupId'>): NoteCategory {
  return note.groupId === null ? 'osobiste' : 'kursy'
}

/** The header word of a note: its course or "Osobiste". */
export function noteLabel(note: Pick<Note, 'groupId' | 'groupName'>): string {
  return note.groupId === null ? 'Osobiste' : (note.groupName ?? 'Kurs')
}

/** Open notes first, by date (undated after dated), then the done ones; ties by creation. */
export function byNoteOrder(a: Note, b: Note): number {
  if (a.done !== b.done) return a.done ? 1 : -1
  const ka = `${a.date ?? '9999'}T${a.time ?? '99'}`
  const kb = `${b.date ?? '9999'}T${b.time ?? '99'}`
  return ka.localeCompare(kb) || a.createdAt.localeCompare(b.createdAt)
}

function hm(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** "za 2 h 54 min", "jutro", "za 5 dni", "3 h temu", "zrobione", "bez terminu". */
export function noteRelative(note: Pick<Note, 'date' | 'time' | 'done'>, now: Date): string {
  if (note.done) return 'zrobione'
  if (note.date === null) return 'bez terminu'
  const [h, m] = (note.time ?? '00:00').split(':').map(Number)
  const at = dayDate(note.date)
  at.setHours(h!, m!, 0, 0)
  const minutes = Math.round((at.getTime() - now.getTime()) / 60_000)
  const days = daysBetween(isoDay(now), note.date)
  // Within a day either way it reads in hours, as a clock would.
  if (note.time !== null && Math.abs(minutes) < 24 * 60)
    return minutes >= 0 ? `za ${hm(minutes)}` : `${hm(-minutes)} temu`
  if (days === 0) return 'dziś'
  if (days === 1) return 'jutro'
  if (days === -1) return 'wczoraj'
  if (days > 0) return `za ${days} ${plural(days, 'dzień', 'dni', 'dni')}`
  return `${-days} ${plural(-days, 'dzień', 'dni', 'dni')} temu`
}

const SHORT_WEEKDAYS = ['niedz', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob']
const SHORT_MONTHS = [
  'sty',
  'lut',
  'mar',
  'kwi',
  'maj',
  'cze',
  'lip',
  'sie',
  'wrz',
  'paź',
  'lis',
  'gru',
]

/** The day as the handwriting says it: "dziś", "jutro", "pt, 27 lis". */
export function noteDay(day: string, today: string): string {
  const diff = daysBetween(today, day)
  if (diff === 0) return 'dziś'
  if (diff === 1) return 'jutro'
  if (diff === -1) return 'wczoraj'
  const date = dayDate(day)
  return `${SHORT_WEEKDAYS[date.getDay()]}, ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`
}

/** The request that recreates a note (undo of a delete). */
export function noteRequest(note: Note): NoteRequest {
  const { text, groupId, activityId, date, time, color } = note
  return { text, groupId, activityId, date, time, color }
}
