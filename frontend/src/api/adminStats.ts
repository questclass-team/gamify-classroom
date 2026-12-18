import { apiRequest } from './client'

// PROPOSED contract for SCRUM-89 (Core), SCRUM-90 (game) and SCRUM-93 (Core + infra), no backend
// yet, served by MSW (mocks/adminCockpit.ts): adapt here when it lands. What the admin's Kokpit
// reads: counts of accounts and groups from Core, the game's activity per day and its most active
// groups (game knows group ids only, Core names them), and the state of the services as Core last
// checked it. Admin only: 401 without a token, 403 for another role. Times are ISO 8601 UTC;
// errors are problem details like the rest of Core.

// ---- core: counts (SCRUM-89) ----

/** PROPOSED for SCRUM-89: GET /api/core/admin/stats. */
export interface AdminStats {
  accounts: {
    /** Every account that is not deleted. */
    total: number
    admins: number
    teachers: number
    students: number
    /** Soft-deleted accounts (not in `total`). */
    deleted: number
    /** Accounts (not deleted) that never signed in. */
    neverLoggedIn: number
  }
  groups: { active: number; archived: number }
  /** Accounts (not deleted) whose `lastLoginAt` falls in the last 7 / 30 days. */
  activeUsers: { last7Days: number; last30Days: number }
}

export function fetchAdminStats(signal?: AbortSignal): Promise<AdminStats> {
  return apiRequest<AdminStats>('/api/core/admin/stats', { signal })
}

/** The most ids GET /api/core/admin/groups takes at once (400 `errors.Ids` past it). */
export const ADMIN_GROUPS_MAX_IDS = 50

/** PROPOSED for SCRUM-89: a group as the admin's lookup names it. */
export interface AdminGroup {
  id: string
  name: string
  teacherName: string
  studentCount: number
  archivedAt: string | null
}

/** PROPOSED for SCRUM-89: GET /api/core/admin/groups?ids=a,b; unknown ids are left out. */
export function fetchAdminGroups(ids: readonly string[], signal?: AbortSignal) {
  const query = new URLSearchParams({ ids: ids.join(',') })
  return apiRequest<AdminGroup[]>(`/api/core/admin/groups?${query}`, { signal })
}

// ---- game: activity over time (SCRUM-90) ----

/** The periods the Kokpit offers, in days (the game takes 7–90, default 30; 400 `errors.days`). */
export const STATS_PERIODS = [7, 30, 90] as const
export type StatsPeriod = (typeof STATS_PERIODS)[number]

/** PROPOSED for SCRUM-90: what happened in the game on one Europe/Warsaw day. */
export interface DayActivity {
  /** 'YYYY-MM-DD'. */
  date: string
  /** Point rewards given (count), the revoked ones included. */
  rewards: number
  /** The sum of the rewards given that day that were not taken back. */
  points: number
  /** Rewards taken back that day (whenever they were given). */
  revoked: number
  /** Bonus purchases. */
  purchases: number
  /** Badge awards. */
  badges: number
}

export type ActivityTotals = Omit<DayActivity, 'date'>

/** PROPOSED for SCRUM-90: one of the most active groups of the window (no personal data). */
export interface TopGroup {
  groupId: string
  rewards: number
  points: number
  purchases: number
}

/** PROPOSED for SCRUM-90: GET /api/game/admin/stats?days=N. */
export interface GameAdminStats {
  /** 'YYYY-MM-DD', Europe/Warsaw; `to` is today. */
  from: string
  to: string
  /** Every day from `from` to `to`, zeros included, oldest first. */
  days: DayActivity[]
  totals: ActivityTotals
  /** At most 5, by points (desc) in the window. */
  topGroups: TopGroup[]
}

export function fetchGameAdminStats(days: number, signal?: AbortSignal) {
  return apiRequest<GameAdminStats>(`/api/game/admin/stats?days=${days}`, { signal })
}

// ---- core + infra: service status (SCRUM-93) ----

export type ServiceName = 'core' | 'game' | 'database' | 'ldap'

/** PROPOSED for SCRUM-93: one service as Core's background check (every 60 s) last saw it. */
export interface ServiceStatus {
  name: ServiceName
  status: 'up' | 'down'
  /** Null when the service did not answer. */
  responseMs: number | null
  /** The last time the check failed; null when it never did. */
  lastFailureAt: string | null
}

/** PROPOSED for SCRUM-93: GET /api/core/admin/status. */
export interface SystemStatus {
  checkedAt: string
  services: ServiceStatus[]
}

export function fetchSystemStatus(signal?: AbortSignal): Promise<SystemStatus> {
  return apiRequest<SystemStatus>('/api/core/admin/status', { signal })
}
