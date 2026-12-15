import { apiRequest } from './client'
import type {
  AwardPointsRequest,
  RevokeRewardRequest,
  RewardHistoryItem,
  StudentProgress,
} from './types'

/** A reward as the game service sends it before SCRUM-80, without the revoke fields. */
export type RewardBody = Omit<RewardHistoryItem, 'revokedAt' | 'revokeReason'> &
  Partial<Pick<RewardHistoryItem, 'revokedAt' | 'revokeReason'>>

/** The revoke fields come with SCRUM-80; until then every reward stands (null). */
export function withRevoke(reward: RewardBody): RewardHistoryItem {
  return {
    ...reward,
    revokedAt: reward.revokedAt ?? null,
    revokeReason: reward.revokeReason ?? null,
  }
}

function studentUrl(groupId: string, studentId: string): string {
  return `/api/game/groups/${encodeURIComponent(groupId)}/students/${encodeURIComponent(studentId)}`
}

export function fetchStudentProgress(
  groupId: string,
  studentId: string,
  signal?: AbortSignal,
): Promise<StudentProgress> {
  return apiRequest<StudentProgress>(`${studentUrl(groupId, studentId)}/progress`, { signal })
}

export async function fetchRewardHistory(
  groupId: string,
  studentId: string,
  signal?: AbortSignal,
): Promise<RewardHistoryItem[]> {
  const rewards = await apiRequest<RewardBody[]>(`${studentUrl(groupId, studentId)}/rewards`, {
    signal,
  })
  return rewards.map(withRevoke)
}

export async function awardPoints(
  groupId: string,
  studentId: string,
  request: AwardPointsRequest,
): Promise<RewardHistoryItem> {
  return withRevoke(
    await apiRequest<RewardBody>(`${studentUrl(groupId, studentId)}/rewards`, {
      method: 'POST',
      json: request,
    }),
  )
}

/** Takes a reward back with the teacher's reason (FR-16), PROPOSED for SCRUM-80. */
export async function revokeReward(
  groupId: string,
  studentId: string,
  rewardId: number,
  request: RevokeRewardRequest,
): Promise<RewardHistoryItem> {
  return withRevoke(
    await apiRequest<RewardBody>(`${studentUrl(groupId, studentId)}/rewards/${rewardId}/revoke`, {
      method: 'POST',
      json: request,
    }),
  )
}
