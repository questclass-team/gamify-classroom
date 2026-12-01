import { apiRequest } from './client'
import type { GroupRules } from './types'

// PROPOSED contract for SCRUM-62 (no backend yet, served by MSW): adapt here when it lands.

/** Every gamification element of the group with the teacher's note on what it means. */
export function fetchGroupRules(groupId: string, signal?: AbortSignal): Promise<GroupRules> {
  return apiRequest<GroupRules>(`/api/game/groups/${encodeURIComponent(groupId)}/rules`, {
    signal,
  })
}
