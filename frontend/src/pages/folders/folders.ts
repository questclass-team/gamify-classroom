import { FOLDER_NAME_MAX_LENGTH, type Folder, type FolderColor } from '../../api/kokpit'
import { plural } from '../../format'

/**
 * Group folders on Moje grupy (ported from the lab's FolderStore): the rules of a folder name,
 * shared by the forms and the MSW handlers, and the moves the server applies, so the page can
 * apply them to its copy after a 204.
 */

export const FOLDER_COLOR_LABEL: Record<FolderColor, string> = {
  cobalt: 'Kobalt',
  iris: 'Irys',
  azure: 'Lazur',
  lavender: 'Lawenda',
  rose: 'Róż',
  graphite: 'Grafit',
}

/** The name's error, or null; `ownId` skips the folder being renamed. */
export function folderNameError(
  name: string,
  folders: readonly Pick<Folder, 'id' | 'name'>[],
  ownId?: string,
): string | null {
  const clean = name.trim()
  if (clean === '') return 'Wpisz nazwę folderu.'
  if (clean.length > FOLDER_NAME_MAX_LENGTH)
    return `Nazwa może mieć najwyżej ${FOLDER_NAME_MAX_LENGTH} znaków.`
  const lower = clean.toLocaleLowerCase('pl-PL')
  const taken = folders.some(
    (folder) => folder.id !== ownId && folder.name.toLocaleLowerCase('pl-PL') === lower,
  )
  return taken ? 'Folder o tej nazwie już istnieje.' : null
}

/** Puts a group into a folder (out of every folder with `null`): a group sits in at most one. */
export function withGroupIn<F extends Pick<Folder, 'id' | 'groupIds'>>(
  folders: readonly F[],
  groupId: string,
  folderId: string | null,
): F[] {
  return folders.map((folder) => {
    const has = folder.groupIds.includes(groupId)
    if (folder.id === folderId)
      return has ? folder : { ...folder, groupIds: [...folder.groupIds, groupId] }
    return has ? { ...folder, groupIds: folder.groupIds.filter((id) => id !== groupId) } : folder
  })
}

/** Where each group is filed: group id → folder id. */
export function folderIndex(folders: readonly Pick<Folder, 'id' | 'groupIds'>[]) {
  return new Map(folders.flatMap((folder) => folder.groupIds.map((id) => [id, folder.id] as const)))
}

/** The groups of a deleted folder that can go back into it: those not filed elsewhere since. */
export function restorableGroups(
  deleted: Pick<Folder, 'groupIds'>,
  folders: readonly Pick<Folder, 'groupIds'>[],
): string[] {
  const filed = new Set(folders.flatMap((folder) => folder.groupIds))
  return deleted.groupIds.filter((id) => !filed.has(id))
}

/** The first colour no folder uses yet (cobalt when all are taken). */
export function freeColor(
  folders: readonly Pick<Folder, 'color'>[],
  colors: readonly FolderColor[],
): FolderColor {
  const used = new Set(folders.map((folder) => folder.color))
  return colors.find((color) => !used.has(color)) ?? colors[0]!
}

/** "3 grupy"; an empty folder invites a drop. */
export function folderCount(total: number): string {
  if (total === 0) return 'Pusty, przeciągnij tu grupę'
  return `${total} ${plural(total, 'grupa', 'grupy', 'grup')}`
}
