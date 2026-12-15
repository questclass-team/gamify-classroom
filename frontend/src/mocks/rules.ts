import type { GroupRules } from '../api/types'
import { DEFAULT_GAME_CONFIG, mockBadges, mockBonuses, mockGameConfigs, mockStories } from './data'

// The rules page (SCRUM-62, proposed): the group's story (SCRUM-79), config, badges and bonus
// offer with the teacher's notes from SCRUM-63, so what the teacher sets up shows up here.

/** The rules of a group as GET …/rules returns them. */
export function mockGroupRules(groupId: string): GroupRules {
  const config = mockGameConfigs.get(groupId) ?? DEFAULT_GAME_CONFIG
  return {
    story: mockStories.get(groupId) ?? null,
    currency: {
      name: config.currencyName,
      iconUrl: config.currencyIconUrl,
      purpose: config.currencyPurpose ?? '',
      consequence: config.currencyConsequence ?? '',
    },
    ranks: config.ranks
      .toSorted((a, b) => a.threshold - b.threshold)
      .map(({ name, threshold, purpose = '', consequence = '' }, index) => ({
        id: index + 1,
        name,
        threshold,
        purpose,
        consequence,
      })),
    badges: mockBadges
      .filter((badge) => badge.groupId === groupId)
      .map(({ id, name, icon, description, purpose = '', consequence = '' }) => ({
        id,
        name,
        icon,
        description,
        purpose,
        consequence,
      })),
    bonuses: mockBonuses
      .filter((bonus) => bonus.groupId === groupId && bonus.archivedAt === null)
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
      .map(({ id, name, description, price, limit }) => ({ id, name, description, price, limit })),
  }
}
