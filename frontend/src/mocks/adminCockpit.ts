import { delay, http, HttpResponse } from 'msw'
import {
  ADMIN_GROUPS_MAX_IDS,
  type AdminGroup,
  type AdminStats,
  type DayActivity,
  type GameAdminStats,
  type SystemStatus,
  type TopGroup,
} from '../api/adminStats'
import {
  SYSTEM_MESSAGE_LEVELS,
  SYSTEM_MESSAGE_MAX_DAYS,
  SYSTEM_MESSAGE_TEXT_MAX_LENGTH,
  type SystemMessage,
  type SystemMessageLevel,
} from '../api/systemMessage'
import type { CurrentUser, ProblemDetails } from '../api/types'
import { messageErrors } from '../pages/admin/systemMessageForm'
import {
  mockBadgeAwards,
  mockGroups,
  mockPurchases,
  mockRewards,
  mockUsers,
  type MockBadgeAward,
  type MockGroup,
  type MockPurchase,
  type MockReward,
} from './data'
import { readMockBearer } from './jwt'

// The admin's Kokpit (SCRUM-91; contract proposed for SCRUM-89, SCRUM-90, SCRUM-93 in
// api/adminStats.ts and api/systemMessage.ts): counts computed on every read from the mock
// accounts and groups, the game's activity from the mock rewards, purchases and badge awards, a
// canned service status and the one system message, kept in memory for the tab's life. Admin
// only (401 / 403); GET /system-message is for every signed-in user.

const DAY_MS = 24 * 60 * 60 * 1000

// ---- core: counts ----

/** Days since each account last signed in (Core's `lastLoginAt`); accounts not listed never did. */
const LAST_LOGIN_DAYS_AGO: Record<string, number> = {
  'u-admin': 0,
  'u-teacher': 1,
  'u-teacher2': 12,
  'u-student': 0,
  'u-student2': 3,
  'u-student3': 5,
  'u-student4': 19,
  'u-student5': 41,
  'u-student6': 2,
  'u-student7': 9,
  'u-student8': 26,
}

/** Accounts the admin deleted: Core keeps them, they are not in mockUsers so they cannot sign in. */
const DELETED_ACCOUNTS = 2

/**
 * GET /admin/stats from the accounts (not deleted), their last sign-in (ms since the epoch by user
 * id; missing = never) and the groups. Active = signed in within the last 7 / 30 days.
 */
export function coreStatsOf(
  users: readonly CurrentUser[],
  groups: readonly MockGroup[],
  lastLoginAt: ReadonlyMap<string, number>,
  deleted: number,
  now: number,
): AdminStats {
  const activeWithin = (days: number) =>
    users.filter((user) => {
      const at = lastLoginAt.get(user.id)
      return at !== undefined && at <= now && now - at <= days * DAY_MS
    }).length
  return {
    accounts: {
      total: users.length,
      admins: users.filter((user) => user.role === 'admin').length,
      teachers: users.filter((user) => user.role === 'teacher').length,
      students: users.filter((user) => user.role === 'student').length,
      deleted,
      neverLoggedIn: users.filter((user) => !lastLoginAt.has(user.id)).length,
    },
    groups: {
      active: groups.filter((group) => group.archivedAt === null).length,
      archived: groups.filter((group) => group.archivedAt !== null).length,
    },
    activeUsers: { last7Days: activeWithin(7), last30Days: activeWithin(30) },
  }
}

// ---- game: activity per day ----

export interface GameSources {
  rewards: readonly MockReward[]
  purchases: readonly MockPurchase[]
  badgeAwards: readonly MockBadgeAward[]
}

const warsawDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The Europe/Warsaw calendar day ('YYYY-MM-DD') of an instant, as the game counts days. */
export function warsawDay(ms: number): string {
  return warsawDayFormat.format(ms)
}

/** A calendar day `count` days after `day` (both 'YYYY-MM-DD'; negative goes back). */
function addDays(day: string, count: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + count)).toISOString().slice(0, 10)
}

/**
 * GET /game/admin/stats?days=N at `now`: every Warsaw day of the window with its counts, the
 * totals and the 5 groups with the most points in it. Point rewards are the positive history
 * entries (a purchase writes a negative or zero one, counted from `purchases` instead); a revoked
 * reward counts as given on its day, adds no points and counts as revoked on the day it was taken
 * back; revoked badge awards are left out, as the game never lists them.
 */
export function gameStatsOf(sources: GameSources, days: number, now: number): GameAdminStats {
  const to = warsawDay(now)
  const from = addDays(to, -(days - 1))
  const byDay = new Map<string, DayActivity>()
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i)
    byDay.set(date, { date, rewards: 0, points: 0, revoked: 0, purchases: 0, badges: 0 })
  }
  const dayOf = (at: string) => byDay.get(warsawDay(Date.parse(at)))
  const groups = new Map<string, TopGroup>()
  const groupOf = (groupId: string) => {
    let group = groups.get(groupId)
    if (group === undefined) {
      group = { groupId, rewards: 0, points: 0, purchases: 0 }
      groups.set(groupId, group)
    }
    return group
  }

  for (const reward of sources.rewards) {
    if (reward.points <= 0) continue
    const given = dayOf(reward.createdAt)
    if (given !== undefined) {
      const points = reward.revokedAt === null ? reward.points : 0
      given.rewards += 1
      given.points += points
      const group = groupOf(reward.groupId)
      group.rewards += 1
      group.points += points
    }
    const revoked = reward.revokedAt === null ? undefined : dayOf(reward.revokedAt)
    if (revoked !== undefined) revoked.revoked += 1
  }
  for (const purchase of sources.purchases) {
    const day = dayOf(purchase.purchasedAt)
    if (day === undefined) continue
    day.purchases += 1
    groupOf(purchase.groupId).purchases += 1
  }
  for (const award of sources.badgeAwards) {
    const day = award.revokedAt === null ? dayOf(award.createdAt) : undefined
    if (day !== undefined) day.badges += 1
  }

  const list = [...byDay.values()]
  const sum = (key: keyof Omit<DayActivity, 'date'>) =>
    list.reduce((total, day) => total + day[key], 0)
  return {
    from,
    to,
    days: list,
    totals: {
      rewards: sum('rewards'),
      points: sum('points'),
      revoked: sum('revoked'),
      purchases: sum('purchases'),
      badges: sum('badges'),
    },
    topGroups: [...groups.values()]
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.rewards + b.purchases - (a.rewards + a.purchases) ||
          a.groupId.localeCompare(b.groupId),
      )
      .slice(0, 5),
  }
}

/**
 * The seed data of data.ts ends in November 2026: moved forward by whole days so its last day is
 * yesterday, the 7, 30 and 90-day charts always have something to draw. Only instants up to
 * `anchor` (the seed's last one) move; the course mocks' grades (dated around today) and what the
 * app adds while it runs stay where they are.
 */
export function shiftedSources(sources: GameSources, anchor: number, now: number): GameSources {
  const [ay, am, ad] = warsawDay(anchor).split('-').map(Number)
  const [ny, nm, nd] = warsawDay(now).split('-').map(Number)
  const gap = Math.round((Date.UTC(ny!, nm! - 1, nd!) - Date.UTC(ay!, am! - 1, ad!)) / DAY_MS)
  const shift = Math.max(0, gap - 1) * DAY_MS
  const move = (at: string) => {
    const ms = Date.parse(at)
    return ms <= anchor ? new Date(ms + shift).toISOString() : at
  }
  return {
    rewards: sources.rewards.map((reward) => ({
      ...reward,
      createdAt: move(reward.createdAt),
      revokedAt: reward.revokedAt === null ? null : move(reward.revokedAt),
    })),
    purchases: sources.purchases.map((purchase) => ({
      ...purchase,
      purchasedAt: move(purchase.purchasedAt),
    })),
    badgeAwards: sources.badgeAwards.map((award) => ({
      ...award,
      createdAt: move(award.createdAt),
      revokedAt: award.revokedAt === null ? null : move(award.revokedAt),
    })),
  }
}

/**
 * The last instant of data.ts's rewards, purchases and badge awards (a purchase on 21 Nov). Fixed,
 * because the course mocks add their grade rewards, dated relative to today, at load time.
 */
const SEED_ANCHOR = Date.parse('2026-11-21T18:40:00Z')

// ---- core + infra: service status ----

/** LDAP's last failed check, a little over two days before the mocks started. */
const LDAP_FAILURE_AT = new Date(
  Math.floor((Date.now() - 2 * DAY_MS - 5 * 60 * 60 * 1000) / 60_000) * 60_000,
).toISOString()

function systemStatus(now: number): SystemStatus {
  // Response times wander a little between checks, as real ones do.
  const ms = (base: number, spread: number) => base + Math.round(Math.random() * spread)
  return {
    checkedAt: new Date(now - (now % 60_000)).toISOString(),
    services: [
      { name: 'core', status: 'up', responseMs: ms(9, 8), lastFailureAt: null },
      { name: 'game', status: 'up', responseMs: ms(24, 20), lastFailureAt: null },
      { name: 'database', status: 'up', responseMs: ms(2, 4), lastFailureAt: null },
      { name: 'ldap', status: 'up', responseMs: ms(70, 60), lastFailureAt: LDAP_FAILURE_AT },
    ],
  }
}

// ---- the system message ----

let systemMessage: SystemMessage | null = null

const SERVER_MESSAGES = {
  Text: `Text must have 1 to ${SYSTEM_MESSAGE_TEXT_MAX_LENGTH} characters.`,
  Level: `Level must be one of: ${SYSTEM_MESSAGE_LEVELS.join(', ')}.`,
  ExpiresAt: `ExpiresAt must be in the future and at most ${SYSTEM_MESSAGE_MAX_DAYS} days from now.`,
}

// ---- handlers ----

function problem(status: number, title: string, detail: string) {
  return HttpResponse.json<ProblemDetails>(
    { title, status, detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

function invalid(errors: Record<string, string[]>) {
  return HttpResponse.json<ProblemDetails>(
    { title: 'Validation Failed', status: 400, errors },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/** The caller, or the error response: 401 without a valid token, 403 for a non-admin. */
function caller(request: Request, adminOnly = true): CurrentUser | Response {
  const userId = readMockBearer(request.headers.get('Authorization'))
  const user = mockUsers.find((candidate) => candidate.id === userId)
  if (user === undefined) return problem(401, 'Unauthorized', 'Missing or expired token.')
  if (adminOnly && user.role !== 'admin') return problem(403, 'Forbidden', 'Requires role admin.')
  return user
}

export const adminCockpitHandlers = [
  http.get('/api/core/admin/stats', async ({ request }) => {
    await delay(300)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    const now = Date.now()
    const lastLoginAt = new Map(
      Object.entries(LAST_LOGIN_DAYS_AGO).map(([userId, days]) => [userId, now - days * DAY_MS]),
    )
    // The admin reading this is signed in right now.
    lastLoginAt.set(admin.id, now)
    return HttpResponse.json(coreStatsOf(mockUsers, mockGroups, lastLoginAt, DELETED_ACCOUNTS, now))
  }),

  http.get('/api/core/admin/groups', async ({ request }) => {
    await delay(200)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    const ids = (new URL(request.url).searchParams.get('ids') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id !== '')
    if (ids.length === 0 || ids.length > ADMIN_GROUPS_MAX_IDS) {
      return invalid({ Ids: [`Give 1 to ${ADMIN_GROUPS_MAX_IDS} group ids.`] })
    }
    const groups = ids.flatMap((id): AdminGroup[] => {
      const group = mockGroups.find((candidate) => candidate.id === id)
      if (group === undefined) return []
      const teacher = mockUsers.find((user) => user.id === group.teacherId)
      return [
        {
          id: group.id,
          name: group.name,
          teacherName: teacher?.displayName ?? '',
          studentCount: group.members.length,
          archivedAt: group.archivedAt,
        },
      ]
    })
    return HttpResponse.json(groups)
  }),

  http.get('/api/game/admin/stats', async ({ request }) => {
    await delay(400)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    const raw = new URL(request.url).searchParams.get('days')
    const days = raw === null ? 30 : Number(raw)
    if (!Number.isInteger(days) || days < 7 || days > 90) {
      return invalid({ days: ['Ensure days is an integer between 7 and 90.'] })
    }
    const now = Date.now()
    const sources = shiftedSources(
      { rewards: mockRewards, purchases: mockPurchases, badgeAwards: mockBadgeAwards },
      SEED_ANCHOR,
      now,
    )
    return HttpResponse.json(gameStatsOf(sources, days, now))
  }),

  http.get('/api/core/admin/status', async ({ request }) => {
    await delay(450)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    return HttpResponse.json(systemStatus(Date.now()))
  }),

  http.get('/api/core/system-message', async ({ request }) => {
    await delay(200)
    const user = caller(request, false)
    if (user instanceof Response) return user
    if (systemMessage === null || Date.parse(systemMessage.expiresAt) <= Date.now()) {
      return new HttpResponse(null, { status: 204 })
    }
    return HttpResponse.json(systemMessage)
  }),

  http.put('/api/core/admin/system-message', async ({ request }) => {
    await delay(350)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const now = Date.now()
    const errors = messageErrors(body ?? {}, now)
    const failed = Object.entries({
      Text: errors.text,
      Level: errors.level,
      ExpiresAt: errors.expiresAt,
    }).flatMap(([key, error]) =>
      error === undefined ? [] : [[key, [SERVER_MESSAGES[key as keyof typeof SERVER_MESSAGES]]]],
    )
    if (body === null || failed.length > 0) return invalid(Object.fromEntries(failed))
    systemMessage = {
      text: String(body.text).trim(),
      level: body.level as SystemMessageLevel,
      expiresAt: new Date(Date.parse(String(body.expiresAt))).toISOString(),
      updatedAt: new Date(now).toISOString(),
      updatedBy: admin.displayName,
    }
    return HttpResponse.json(systemMessage)
  }),

  http.delete('/api/core/admin/system-message', async ({ request }) => {
    await delay(300)
    const admin = caller(request)
    if (admin instanceof Response) return admin
    systemMessage = null
    return new HttpResponse(null, { status: 204 })
  }),
]
