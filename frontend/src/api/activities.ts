import { apiRequest } from './client'
import type { ActivityRequest, GroupActivity } from './types'

// Typical activities with a default reward (FR-13), PROPOSED for SCRUM-79.

function activitiesUrl(groupId: string): string {
  return `/api/game/groups/${encodeURIComponent(groupId)}/activities`
}

export function fetchActivities(groupId: string, signal?: AbortSignal): Promise<GroupActivity[]> {
  return apiRequest<GroupActivity[]>(activitiesUrl(groupId), { signal })
}

export function createActivity(groupId: string, request: ActivityRequest): Promise<GroupActivity> {
  return apiRequest<GroupActivity>(activitiesUrl(groupId), { method: 'POST', json: request })
}

export function updateActivity(
  groupId: string,
  activityId: number,
  request: ActivityRequest,
): Promise<GroupActivity> {
  return apiRequest<GroupActivity>(`${activitiesUrl(groupId)}/${activityId}`, {
    method: 'PUT',
    json: request,
  })
}

export function deleteActivity(groupId: string, activityId: number): Promise<void> {
  return apiRequest<void>(`${activitiesUrl(groupId)}/${activityId}`, { method: 'DELETE' })
}
