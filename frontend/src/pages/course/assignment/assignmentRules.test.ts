import { describe, expect, it } from 'vitest'
import type { AssignmentGrade, SubmissionStatus } from '../../../api/assignments'
import { checkActivity } from '../courseForm'
import {
  checkGrade,
  checkSubmission,
  gradeText,
  parsePoints,
  rewardDelta,
  rowDate,
  submissionStatus,
  submitWindow,
  tally,
  timeRemaining,
} from './assignmentRules'

const DUE = '2026-12-11T22:59:00Z'
const due = Date.parse(DUE)
const grade: AssignmentGrade = {
  points: 9,
  feedback: '',
  gradedAt: '2026-12-12T10:00:00Z',
  gradedBy: 'Jan Kowalski',
  rewardedPoints: 9,
}

describe('submissionStatus', () => {
  it('counts a hand-in at the deadline as on time and a millisecond later as late', () => {
    expect(submissionStatus(DUE, null, DUE)).toBe('submitted')
    expect(submissionStatus(new Date(due + 1).toISOString(), null, DUE)).toBe('late')
    expect(submissionStatus(null, null, DUE)).toBe('none')
  })

  it('shows a grade over the hand-in, also a late one or none at all', () => {
    expect(submissionStatus('2026-12-13T08:00:00Z', grade, DUE)).toBe('graded')
    expect(submissionStatus(null, grade, DUE)).toBe('graded')
  })

  it('follows a moved deadline', () => {
    expect(submissionStatus('2026-12-12T08:00:00Z', null, DUE)).toBe('late')
    expect(submissionStatus('2026-12-12T08:00:00Z', null, '2026-12-14T22:59:00Z')).toBe('submitted')
  })
})

describe('submitWindow', () => {
  const strict = { dueAt: DUE, lateAllowed: false }
  const lenient = { dueAt: DUE, lateAllowed: true }

  it('is open and on time before the deadline', () => {
    expect(submitWindow(strict, 'submitted', due - 1)).toEqual({ open: true, late: false })
  })

  it('after the deadline takes late work only when the assignment allows it', () => {
    expect(submitWindow(strict, 'none', due + 1)).toEqual({ open: false, reason: 'closed' })
    expect(submitWindow(lenient, 'none', due + 1)).toEqual({ open: true, late: true })
  })

  it('never reopens graded work, even before the deadline', () => {
    for (const activity of [strict, lenient])
      expect(submitWindow(activity, 'graded', due - 1)).toEqual({ open: false, reason: 'graded' })
  })
})

describe('timeRemaining', () => {
  const hour = 3_600_000

  it('says the time left in its two largest units', () => {
    expect(timeRemaining(DUE, null, due - 30 * 60_000).text).toBe('30 min')
    expect(timeRemaining(DUE, null, due - (5 * hour + 10 * 60_000)).text).toBe('5 godz. 10 min')
    expect(timeRemaining(DUE, null, due - 51 * hour).text).toBe('2 dni 3 godz.')
    expect(timeRemaining(DUE, null, due - 24 * hour).text).toBe('1 dzień')
  })

  it('tells how early or late the work came, and how long ago the deadline passed', () => {
    const early = new Date(due - 5 * hour).toISOString()
    const late = new Date(due + 26 * hour).toISOString()
    expect(timeRemaining(DUE, early, due + 99 * hour)).toEqual({
      text: 'Zadanie oddane 5 godz. przed terminem',
      late: false,
    })
    expect(timeRemaining(DUE, late, due + 99 * hour)).toEqual({
      text: 'Zadanie oddane 1 dzień 2 godz. po terminie',
      late: true,
    })
    expect(timeRemaining(DUE, null, due + 24 * hour)).toEqual({
      text: 'Termin minął 1 dzień temu',
      late: true,
    })
  })
})

describe('Moodle formats', () => {
  it('prints grades with two decimals and the row date with a short weekday', () => {
    expect(gradeText(8, 10)).toBe('8,00 / 10,00')
    expect(rowDate(new Date(2026, 10, 27, 23, 59).toISOString())).toBe('pt, 27 lis 2026, 23:59')
  })
})

describe('checkSubmission', () => {
  const pdf = { name: 'raport.pdf', size: 1000 }

  it('needs some text or a file, kept files included', () => {
    expect(checkSubmission({ text: '  ', files: [], kept: 0 }).submission).toBeDefined()
    expect(checkSubmission({ text: '', files: [], kept: 1 }).submission).toBeUndefined()
    expect(checkSubmission({ text: 'Odpowiedź', files: [], kept: 0 })).toEqual({
      text: undefined,
    })
  })

  it('counts kept and new files against the limit of five', () => {
    expect(checkSubmission({ text: '', files: [pdf, pdf], kept: 3 }).files).toBeUndefined()
    expect(checkSubmission({ text: '', files: [pdf, pdf], kept: 4 }).files).toMatch(/najwyżej 5/)
  })

  it('applies the course file rules to each new file', () => {
    expect(
      checkSubmission({ text: '', files: [{ name: 'program.exe', size: 10 }], kept: 0 }).files,
    ).toMatch(/^program\.exe: /)
    expect(
      checkSubmission({ text: '', files: [{ name: 'skan.pdf', size: 21 * 1024 * 1024 }], kept: 0 })
        .files,
    ).toMatch(/limit/)
  })

  it('limits the text', () => {
    expect(checkSubmission({ text: 'a'.repeat(20_001), files: [], kept: 0 }).text).toBeDefined()
  })
})

describe('grading', () => {
  it('reads whole points only', () => {
    expect(parsePoints(' 8 ')).toBe(8)
    expect(parsePoints('8,5')).toBeNaN()
    expect(parsePoints('-1')).toBeNaN()
    expect(parsePoints('')).toBeNaN()
  })

  it('takes 0 to the maximum, nothing outside', () => {
    expect(checkGrade({ points: 0, feedback: '' }, 10).points).toBeUndefined()
    expect(checkGrade({ points: 10, feedback: '' }, 10).points).toBeUndefined()
    expect(checkGrade({ points: 11, feedback: '' }, 10).points).toBeDefined()
    expect(checkGrade({ points: -1, feedback: '' }, 10).points).toBeDefined()
    expect(checkGrade({ points: 8.5, feedback: '' }, 10).points).toBeDefined()
    expect(checkGrade({ points: Number.NaN, feedback: '' }, 10).points).toBeDefined()
  })

  it('limits the comment', () => {
    expect(checkGrade({ points: 5, feedback: 'a'.repeat(2001) }, 10).feedback).toBeDefined()
  })

  it('sends Game only a raise above what it got before', () => {
    expect(rewardDelta(0, 9)).toBe(9)
    expect(rewardDelta(0, 0)).toBe(0)
    expect(rewardDelta(9, 10)).toBe(1)
    expect(rewardDelta(9, 4)).toBe(0)
  })
})

describe('tally', () => {
  it('counts hand-ins, late ones, grades and the work still waiting', () => {
    const row = (status: SubmissionStatus, submittedAt: string | null, late = false) => ({
      status,
      submittedAt,
      late,
    })
    expect(
      tally([
        row('graded', '2026-12-01T10:00:00Z'),
        row('graded', null),
        row('submitted', '2026-12-02T10:00:00Z'),
        row('late', '2026-12-13T10:00:00Z', true),
        row('none', null),
      ]),
    ).toEqual({ students: 5, submitted: 3, late: 1, graded: 2, pending: 2, missing: 1 })
  })
})

describe('assignment fields of an activity', () => {
  it('needs a deadline and whole points from 1 to 1000 when created', () => {
    const errors = checkActivity('assignment', { title: 'Raport' }, false)
    expect(errors.dueAt).toBeDefined()
    expect(errors.maxPoints).toBeDefined()
    for (const maxPoints of [0, 1001, 2.5, Number.NaN])
      expect(
        checkActivity('assignment', { title: 'Raport', dueAt: DUE, maxPoints }, false).maxPoints,
      ).toBeDefined()
    expect(
      checkActivity('assignment', { title: 'Raport', dueAt: DUE, maxPoints: 20 }, false),
    ).toEqual({ title: undefined, dueAt: undefined, maxPoints: undefined })
  })

  it('checks only what a PATCH sends', () => {
    expect(checkActivity('assignment', { lateAllowed: true }, true)).toEqual({})
    expect(checkActivity('assignment', { dueAt: 'jutro' }, true).dueAt).toBeDefined()
  })
})
