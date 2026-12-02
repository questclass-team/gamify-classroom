import { describe, expect, it } from 'vitest'
import type { Course, CourseActivity } from '../../api/course'
import { putActivity } from './courseState'
import { keyTarget, moveId } from './reorder'

describe('moveId', () => {
  it('moves an id to a new position and clamps the position to the list', () => {
    expect(moveId(['a', 'b', 'c', 'd'], 'a', 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveId(['a', 'b', 'c', 'd'], 'd', 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moveId(['a', 'b', 'c'], 'b', 99)).toEqual(['a', 'c', 'b'])
  })

  it('leaves the list as it is for an unknown id', () => {
    expect(moveId(['a', 'b'], 'x', 0)).toEqual(['a', 'b'])
  })
})

describe('keyTarget', () => {
  it('moves one place with the arrows and to either end with Home and End', () => {
    expect(keyTarget('ArrowUp', 2, 5)).toBe(1)
    expect(keyTarget('ArrowDown', 2, 5)).toBe(3)
    expect(keyTarget('Home', 2, 5)).toBe(0)
    expect(keyTarget('End', 2, 5)).toBe(4)
  })

  it('does not move past the ends or on other keys', () => {
    expect(keyTarget('ArrowUp', 0, 5)).toBeNull()
    expect(keyTarget('ArrowDown', 4, 5)).toBeNull()
    expect(keyTarget('End', 4, 5)).toBeNull()
    expect(keyTarget('Enter', 2, 5)).toBeNull()
  })
})

describe('putActivity', () => {
  const activity = (id: string, sectionId: string, title = id): CourseActivity => ({
    id,
    sectionId,
    kind: 'page',
    title,
    summary: '',
    hidden: false,
    body: '',
    url: null,
    startsAt: null,
    endsAt: null,
    place: null,
    file: null,
    dueAt: null,
    maxPoints: null,
    lateAllowed: null,
    quiz: null,
    myResult: null,
    submissionCounts: null,
    createdAt: '',
    updatedAt: '',
  })
  const course: Course = {
    groupId: 'g',
    name: 'G',
    teacherName: '',
    about: '',
    code: '',
    startsOn: null,
    endsOn: null,
    breaks: [],
    banner: null,
    announcements: [],
    canEdit: true,
    sections: [
      { id: 's1', title: '1', summary: '', activities: [activity('a', 's1'), activity('b', 's1')] },
      { id: 's2', title: '2', summary: '', activities: [activity('c', 's2')] },
    ],
  }
  const ids = (result: Course) => result.sections.map((s) => s.activities.map((a) => a.id))

  it('replaces an edited activity in place', () => {
    const result = putActivity(course, activity('a', 's1', 'Nowy tytuł'))
    expect(ids(result)).toEqual([['a', 'b'], ['c']])
    expect(result.sections[0]!.activities[0]!.title).toBe('Nowy tytuł')
  })

  it('moves an activity to the end of its new section', () => {
    expect(ids(putActivity(course, activity('a', 's2')))).toEqual([['b'], ['c', 'a']])
  })

  it('adds a new activity at the end of its section', () => {
    expect(ids(putActivity(course, activity('d', 's1')))).toEqual([['a', 'b', 'd'], ['c']])
  })
})
