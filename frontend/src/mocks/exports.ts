import { delay, http, HttpResponse } from 'msw'
import { rankForBalance } from '../components/blask/ranks'
import {
  DEFAULT_GAME_CONFIG,
  mockBadgeAwards,
  mockBadges,
  mockGameConfigs,
  mockGroups,
  mockNicknames,
  mockPurchases,
  mockRewards,
  mockUsers,
  type MockGroup,
} from './data'
import { readMockBearer } from './jwt'

// The CSV exports of the game service (SCRUM-69 students, SCRUM-70 grading, SCRUM-71 history), as
// documented in docs/api.md: teacher who owns the group only, UTF-8 with a BOM, `;` separator.

type Row = readonly (string | number)[]

const BOM = '﻿'

export const exportHandlers = [
  http.get('/api/game/groups/:groupId/export/:file', async ({ request, params }) => {
    await delay(400)
    const report = REPORTS[String(params.file)]
    if (report === undefined) return HttpResponse.json({ detail: 'Not found.' }, { status: 404 })

    const userId = readMockBearer(request.headers.get('Authorization'))
    const user = mockUsers.find((candidate) => candidate.id === userId)
    if (user === undefined) {
      return HttpResponse.json(
        { detail: 'Authentication credentials were not provided.' },
        { status: 401 },
      )
    }
    if (user.role !== 'teacher') {
      return HttpResponse.json(
        { detail: 'You do not have permission to perform this action.' },
        { status: 403 },
      )
    }
    const group = mockGroups.find((candidate) => candidate.id === params.groupId)
    if (group === undefined || group.teacherId !== user.id) {
      return HttpResponse.json({ detail: 'Group not found.' }, { status: 404 })
    }

    const [header, rows] = report.build(group, user.id)
    const filename = `${slug(group.name)}-${report.name}-${new Date().toISOString().slice(0, 10)}.csv`
    return new HttpResponse(BOM + toCsv([header, ...rows]), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=utf-8''${encodeURIComponent(filename)}`,
      },
    })
  }),
]

const REPORTS: Record<
  string,
  { name: string; build: (group: MockGroup, teacherId: string) => [Row, Row[]] }
> = {
  'students.csv': { name: 'studenci', build: studentsReport },
  'grading.csv': { name: 'zaliczenie', build: gradingReport },
  'history.csv': { name: 'historia', build: historyReport },
}

function studentsReport(group: MockGroup): [Row, Row[]] {
  const ranks = (mockGameConfigs.get(group.id) ?? DEFAULT_GAME_CONFIG).ranks
  const students = members(group)
    .map((student) => ({
      ...student,
      balance: balanceOf(group.id, student.id),
      badges: activeAwards(group.id, student.id).length,
    }))
    .sort((a, b) => b.balance - a.balance)
  const rows = students.map((student) => {
    const position = students.findIndex((other) => other.balance === student.balance) + 1
    return [
      student.login,
      student.displayName,
      mockNicknames.get(student.id) ?? '',
      student.balance,
      rankForBalance(student.balance, ranks)?.name ?? '',
      student.badges,
      position,
    ]
  })
  return [
    ['Login', 'Imię i nazwisko', 'Nick', 'Saldo', 'Ranga', 'Liczba odznak', 'Miejsce w rankingu'],
    rows,
  ]
}

function gradingReport(group: MockGroup): [Row, Row[]] {
  const ranks = (mockGameConfigs.get(group.id) ?? DEFAULT_GAME_CONFIG).ranks
  const rows: Row[] = []
  for (const student of members(group)) {
    const who = [student.login, student.displayName]
    const rank = rankForBalance(balanceOf(group.id, student.id), ranks)
    if (rank !== null) rows.push([...who, 'Ranga', rank.name, rank.consequence ?? '', ''])
    for (const award of activeAwards(group.id, student.id)) {
      const badge = mockBadges.find((item) => item.id === award.badgeId)
      rows.push([...who, 'Odznaka', badge?.name ?? '', badge?.consequence ?? '', ''])
    }
    for (const purchase of mockPurchases.filter(
      (item) => item.groupId === group.id && item.studentId === student.id,
    )) {
      const redeemed = purchase.redeemedAt?.slice(0, 10) ?? 'czeka'
      rows.push([...who, 'Bonus', purchase.bonusName, '', redeemed])
    }
  }
  return [
    ['Login', 'Imię i nazwisko', 'Rodzaj', 'Nazwa', 'Na zaliczeniu', 'Realizacja bonusu'],
    rows,
  ]
}

function historyReport(group: MockGroup, teacherId: string): [Row, Row[]] {
  const entries: { at: string; studentId: string; row: Row }[] = []
  const nameOf = (userId: string) =>
    userId === teacherId || members(group).some((student) => student.id === userId)
      ? (mockUsers.find((user) => user.id === userId)?.displayName ?? '')
      : ''

  for (const reward of mockRewards.filter((item) => item.groupId === group.id)) {
    entries.push({
      at: reward.createdAt,
      studentId: reward.studentId,
      row: [
        'Punkty',
        reward.points,
        reward.reason,
        nameOf(reward.awardedBy),
        csvTime(reward.revokedAt),
      ],
    })
  }
  for (const purchase of mockPurchases.filter((item) => item.groupId === group.id)) {
    entries.push({
      at: purchase.purchasedAt,
      studentId: purchase.studentId,
      row: ['Zakup', -purchase.price, purchase.bonusName, nameOf(purchase.studentId), ''],
    })
  }
  for (const award of mockBadgeAwards.filter((item) => item.groupId === group.id)) {
    const badge = mockBadges.find((item) => item.id === award.badgeId)
    entries.push({
      at: award.createdAt,
      studentId: award.studentId,
      row: ['Odznaka', '', badge?.name ?? '', nameOf(award.awardedBy), csvTime(award.revokedAt)],
    })
  }

  const rows = entries
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(({ at, studentId, row }) => {
      const student = members(group).find((item) => item.id === studentId)
      return [csvTime(at), student?.login ?? '', student?.displayName ?? '', ...row]
    })
  return [
    ['Data', 'Login', 'Imię i nazwisko', 'Rodzaj', 'Punkty', 'Powód', 'Przyznał', 'Cofnięto'],
    rows,
  ]
}

function members(group: MockGroup) {
  return group.members.map((member) => {
    const user = mockUsers.find((candidate) => candidate.id === member.studentId)
    return { id: member.studentId, login: user?.login ?? '', displayName: user?.displayName ?? '' }
  })
}

function balanceOf(groupId: string, studentId: string): number {
  return mockRewards
    .filter(
      (item) => item.groupId === groupId && item.studentId === studentId && item.revokedAt === null,
    )
    .reduce((sum, item) => sum + item.points, 0)
}

function activeAwards(groupId: string, studentId: string) {
  return mockBadgeAwards.filter(
    (item) => item.groupId === groupId && item.studentId === studentId && item.revokedAt === null,
  )
}

/** `YYYY-MM-DD HH:MM` in the browser's time zone, like the server's local time. */
function csvTime(value: string | null): string {
  if (value === null) return ''
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toCsv(rows: readonly Row[]): string {
  return rows.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

/** Quotes a cell with `;`, quotes or line breaks; an apostrophe before a formula, like the server. */
function cell(value: string | number): string {
  let text = String(value)
  if (typeof value === 'string' && /^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = `'${text}`
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function slug(name: string): string {
  return (
    name
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_\s-]/gu, '')
      .trim()
      .replace(/[-\s]+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '') || 'grupa'
  )
}
