import { describe, expect, it } from 'vitest'
import type { GradeEntry, GradeItem, Gradebook, StudentGrades } from '../../../api/grades'
import {
  buildGradesCsv,
  csvCell,
  entriesById,
  gradeRows,
  gradesFileName,
  itemAverage,
  sortRows,
  totalsOf,
} from './gradesRules'

const item = (activityId: string, maxPoints: number, hidden = false): GradeItem => ({
  activityId,
  kind: 'assignment',
  title: activityId,
  maxPoints,
  dueAt: null,
  hidden,
})

const entry = (activityId: string, fields: Partial<GradeEntry> = {}): GradeEntry => ({
  activityId,
  status: 'none',
  points: null,
  missing: false,
  late: false,
  submittedAt: null,
  gradedAt: null,
  gradedBy: null,
  feedback: '',
  attemptId: null,
  ...fields,
})

const graded = (activityId: string, points: number) =>
  entry(activityId, { status: 'graded', points })

const student = (displayName: string, entries: GradeEntry[]): StudentGrades => ({
  studentId: displayName,
  displayName,
  login: displayName.toLowerCase(),
  entries,
})

describe('totalsOf', () => {
  const items = [item('a', 10), item('b', 20), item('c', 5), item('d', 7.5), item('h', 50, true)]

  it('splits the maximum into earned, pending, lost and open, skipping hidden items', () => {
    const totals = totalsOf(
      items,
      entriesById([
        graded('a', 7.5),
        entry('b', { status: 'late', submittedAt: '2026-11-30T10:00:00Z', late: true }),
        entry('c', { missing: true }),
        graded('h', 50),
      ]),
    )
    expect(totals).toEqual({
      earned: 7.5,
      max: 42.5,
      pending: 20,
      open: 7.5,
      lost: 7.5,
      percent: 17.6,
    })
  })

  it('counts a grade without a hand-in and a 0 as graded', () => {
    const totals = totalsOf([item('a', 10), item('b', 10)], entriesById([graded('a', 0)]))
    expect(totals.earned).toBe(0)
    expect(totals.lost).toBe(10)
    expect(totals.open).toBe(10)
    expect(totals.percent).toBe(0)
  })

  it('has no percentage without anything to earn', () => {
    expect(totalsOf([item('h', 10, true)], new Map()).percent).toBeNull()
  })

  it('keeps quiz decimals exact', () => {
    const totals = totalsOf(
      [item('q1', 7), item('q2', 7)],
      entriesById([graded('q1', 6.67), graded('q2', 3.33)]),
    )
    expect(totals.earned).toBe(10)
    expect(totals.percent).toBe(71.4)
  })
})

describe('gradeRows and averages', () => {
  const book: Gradebook = {
    groupId: 'g',
    groupName: 'G',
    sections: [
      { sectionId: 's1', title: 'S1', items: [item('a', 10), item('b', 5)] },
      { sectionId: 's2', title: 'S2', items: [item('c', 20), item('h', 10, true)] },
    ],
    students: [
      student('Zofia', [graded('a', 9), graded('b', 5), graded('h', 10)]),
      student('Adam', [graded('a', 4), entry('b', { status: 'submitted' }), graded('c', 20)]),
      student('Ewa', [entry('a', { missing: true })]),
    ],
  }
  const rows = gradeRows(book)

  it('totals each student overall and per section, without hidden items', () => {
    expect(rows.map((row) => row.totals.earned)).toEqual([14, 24, 0])
    expect(rows[0]!.totals.max).toBe(35)
    expect(rows[0]!.sections.get('s2')!.earned).toBe(0)
    expect(rows[1]!.sections.get('s1')).toMatchObject({ earned: 4, pending: 5, lost: 6 })
  })

  it('averages an activity over the students graded in it', () => {
    expect(itemAverage(rows, 'a')).toBe(6.5)
    expect(itemAverage(rows, 'b')).toBe(5)
    expect(itemAverage(rows, 'c')).toBe(20)
    expect(itemAverage(rows, 'missing-activity')).toBeNull()
  })

  it('sorts by name in Polish order or by the total', () => {
    expect(sortRows(rows, 'name').map((row) => row.student.displayName)).toEqual([
      'Adam',
      'Ewa',
      'Zofia',
    ])
    expect(sortRows(rows, 'totalDesc').map((row) => row.student.displayName)).toEqual([
      'Adam',
      'Zofia',
      'Ewa',
    ])
    expect(sortRows(rows, 'totalAsc')[0]!.student.displayName).toBe('Ewa')
  })
})

describe('CSV export', () => {
  it('escapes separators, quotes and line breaks and defuses formulas', () => {
    expect(csvCell('Nowak')).toBe('Nowak')
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('Raport "końcowy"')).toBe('"Raport ""końcowy"""')
    expect(csvCell('dwie\nlinie')).toBe('"dwie\nlinie"')
    expect(csvCell('=SUMA(A1)')).toBe("'=SUMA(A1)")
    expect(csvCell('-1;2')).toBe(`"'-1;2"`)
  })

  it('writes a BOM, Polish headers, decimal commas and the cell states', () => {
    const csv = buildGradesCsv({
      groupId: 'g',
      groupName: 'G',
      sections: [
        {
          sectionId: 's1',
          title: 'Wymagania; modelowanie',
          items: [item('Historyjki', 10), item('Ukryte', 5, true)],
        },
        { sectionId: 's2', title: 'Scrum', items: [item('Test', 7), item('Raport', 20)] },
      ],
      students: [
        student('Żaneta Wójcik', [
          entry('Historyjki', { status: 'late', late: true }),
          graded('Test', 4.5),
          entry('Raport', { missing: true }),
        ]),
        student('Adam Nowak', [graded('Historyjki', 9), graded('Ukryte', 5)]),
      ],
    })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    const lines = csv.slice(1).split('\r\n').slice(0, -1)
    expect(lines).toEqual([
      'Student;Login;Historyjki (max 10);"Suma: Wymagania; modelowanie (max 10)";Test (max 7);Raport (max 20);Suma: Scrum (max 27);Razem (max 37);Procent',
      'Adam Nowak;adam nowak;9;9;;;0;9;24,3',
      'Żaneta Wójcik;żaneta wójcik;do oceny;0;4,5;brak;4,5;4,5;12,2',
    ])
  })

  it('names the file after the group and the day', () => {
    expect(gradesFileName('Inżynieria oprogramowania – grupa 1', '2026-12-02')).toBe(
      'inzynieria-oprogramowania-grupa-1-oceny-2026-12-02.csv',
    )
    expect(gradesFileName('Łódź: ŚWIĘTA!', '2026-12-24')).toBe('lodz-swieta-oceny-2026-12-24.csv')
    expect(gradesFileName('???', '2026-12-02')).toBe('grupa-oceny-2026-12-02.csv')
  })
})
