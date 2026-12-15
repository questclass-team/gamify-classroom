import { apiRequest } from './client'
import type { GroupRules } from './types'

/**
 * Every gamification element of the group with the teacher's note on what it means. `story` comes
 * with SCRUM-79; until the game service sends it, it is read as null (no story).
 */
export async function fetchGroupRules(groupId: string, signal?: AbortSignal): Promise<GroupRules> {
  const rules = await apiRequest<Omit<GroupRules, 'story'> & { story?: GroupRules['story'] }>(
    `/api/game/groups/${encodeURIComponent(groupId)}/rules`,
    { signal },
  )
  return { ...rules, story: rules.story ?? null }
}
