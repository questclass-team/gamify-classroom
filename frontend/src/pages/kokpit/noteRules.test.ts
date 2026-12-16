import { describe, expect, it } from 'vitest'
import type { Note, NoteRequest } from '../../api/kokpit'
import { byNoteOrder, checkNote, noteRelative } from './noteRules'

const request: NoteRequest = {
  text: 'Przygotować demo',
  groupId: null,
  activityId: null,
  date: null,
  time: null,
  color: 'lavender',
}

function note(id: string, fields: Partial<Note>): Note {
  return {
    ...request,
    id,
    groupName: null,
    done: false,
    createdAt: '2026-11-20T09:00:00Z',
    updatedAt: '2026-11-20T09:00:00Z',
    ...fields,
  }
}

describe('checkNote', () => {
  it('accepts a plain note and a dated one', () => {
    expect(checkNote(request)).toEqual({})
    expect(checkNote({ ...request, date: '2026-12-04', time: '09:15' })).toEqual({})
  })

  it('needs text, a real day under a time and a course under an activity', () => {
    expect(checkNote({ ...request, text: '   ' }).text).toBeDefined()
    expect(checkNote({ ...request, text: 'x'.repeat(91) }).text).toBeDefined()
    expect(checkNote({ ...request, time: '18:30' }).date).toBeDefined()
    expect(checkNote({ ...request, date: '2026-02-30' }).date).toBeDefined()
    expect(checkNote({ ...request, date: '2026-12-04', time: '24:00' }).time).toBeDefined()
    expect(checkNote({ ...request, activityId: 'a-1' }).activityId).toBeDefined()
    expect(checkNote({ ...request, color: 'yellow' as NoteRequest['color'] }).color).toBeDefined()
  })
})

describe('noteRelative', () => {
  const now = new Date(2026, 11, 2, 15, 36)

  it('speaks in hours within a day either way, in days beyond', () => {
    expect(noteRelative({ date: '2026-12-02', time: '18:30', done: false }, now)).toBe(
      'za 2 h 54 min',
    )
    expect(noteRelative({ date: '2026-12-03', time: '09:00', done: false }, now)).toBe(
      'za 17 h 24 min',
    )
    expect(noteRelative({ date: '2026-12-02', time: '12:36', done: false }, now)).toBe('3 h temu')
    expect(noteRelative({ date: '2026-12-03', time: '18:00', done: false }, now)).toBe('jutro')
    expect(noteRelative({ date: '2026-12-02', time: null, done: false }, now)).toBe('dziś')
    expect(noteRelative({ date: '2026-12-07', time: null, done: false }, now)).toBe('za 5 dni')
    expect(noteRelative({ date: '2026-11-30', time: null, done: false }, now)).toBe('2 dni temu')
  })

  it('says done and undated before anything else', () => {
    expect(noteRelative({ date: '2026-12-02', time: '18:30', done: true }, now)).toBe('zrobione')
    expect(noteRelative({ date: null, time: null, done: false }, now)).toBe('bez terminu')
  })
})

describe('byNoteOrder', () => {
  it('puts open notes by date first, undated after them, done ones last', () => {
    const notes = [
      note('done', { date: '2026-12-01', done: true }),
      note('undated', {}),
      note('later', { date: '2026-12-05' }),
      note('evening', { date: '2026-12-03', time: '19:00' }),
      note('morning', { date: '2026-12-03', time: '08:00' }),
    ]
    expect(notes.toSorted(byNoteOrder).map((item) => item.id)).toEqual([
      'morning',
      'evening',
      'later',
      'undated',
      'done',
    ])
  })
})
