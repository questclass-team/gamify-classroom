/**
 * Splits the student's groups (GET /me/groups, archived ones included) into active and archived,
 * keeping the server's order in both.
 */
export function splitByArchive<T extends { archivedAt: string | null }>(
  groups: readonly T[],
): { active: T[]; archived: T[] } {
  const active: T[] = []
  const archived: T[] = []
  for (const group of groups) (group.archivedAt === null ? active : archived).push(group)
  return { active, archived }
}
