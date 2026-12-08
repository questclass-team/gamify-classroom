import { apiFile, type ApiFile } from './client'

// The game service's CSV exports of a group (SCRUM-69, SCRUM-70, SCRUM-71): teacher who owns the
// group only, also for an archived group. UTF-8 with a BOM, `;` as the separator.

export type GroupExportKind = 'students' | 'history' | 'grading'

export function groupExportPath(groupId: string, kind: GroupExportKind): string {
  return `/api/game/groups/${encodeURIComponent(groupId)}/export/${kind}.csv`
}

/** Downloads one export of the group with the name the server gave the file. */
export function downloadGroupExport(groupId: string, kind: GroupExportKind): Promise<ApiFile> {
  return apiFile(groupExportPath(groupId, kind))
}
