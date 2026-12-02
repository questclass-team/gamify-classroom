import { describe, expect, it } from 'vitest'
import { splitByArchive } from './myGroups'

describe('splitByArchive', () => {
  it('puts groups with archivedAt apart, keeping the order', () => {
    const groups = [
      { id: 'a', archivedAt: null },
      { id: 'b', archivedAt: '2026-11-30T10:00:00Z' },
      { id: 'c', archivedAt: null },
      { id: 'd', archivedAt: '2026-11-01T10:00:00Z' },
    ]
    const { active, archived } = splitByArchive(groups)
    expect(active.map((group) => group.id)).toEqual(['a', 'c'])
    expect(archived.map((group) => group.id)).toEqual(['b', 'd'])
  })

  it('returns empty lists for no groups', () => {
    expect(splitByArchive([])).toEqual({ active: [], archived: [] })
  })
})
