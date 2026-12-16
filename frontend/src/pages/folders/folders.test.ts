import { describe, expect, it } from 'vitest'
import { FOLDER_COLORS, type Folder } from '../../api/kokpit'
import { folderNameError, freeColor, restorableGroups, withGroupIn } from './folders'

function folder(id: string, groupIds: string[], fields: Partial<Folder> = {}): Folder {
  return { id, name: id, color: 'cobalt', groupIds, createdAt: '2026-11-20T09:00:00Z', ...fields }
}

describe('withGroupIn', () => {
  const folders = [folder('a', ['g-1', 'g-2']), folder('b', ['g-3'])]

  it('moves a group out of its folder into another, at the end', () => {
    const moved = withGroupIn(folders, 'g-1', 'b')
    expect(moved.map((item) => item.groupIds)).toEqual([['g-2'], ['g-3', 'g-1']])
  })

  it('takes a group out of every folder with null', () => {
    expect(withGroupIn(folders, 'g-3', null).map((item) => item.groupIds)).toEqual([
      ['g-1', 'g-2'],
      [],
    ])
  })

  it('leaves the list as it is when the group is already there', () => {
    const same = withGroupIn(folders, 'g-2', 'a')
    expect(same[0]).toBe(folders[0])
    expect(same[1]).toBe(folders[1])
  })
})

describe('folderNameError', () => {
  const folders = [folder('a', [], { name: 'Semestr zimowy' })]

  it('needs a name within the limit, unique ignoring letter case', () => {
    expect(folderNameError('  ', folders)).not.toBeNull()
    expect(folderNameError('x'.repeat(41), folders)).not.toBeNull()
    expect(folderNameError(' SEMESTR ZIMOWY ', folders)).not.toBeNull()
    expect(folderNameError('Semestr letni', folders)).toBeNull()
  })

  it('lets a folder keep its own name while renaming', () => {
    expect(folderNameError('semestr zimowy', folders, 'a')).toBeNull()
  })
})

describe('restoring a deleted folder', () => {
  it('brings back only the groups not filed elsewhere since', () => {
    const deleted = folder('gone', ['g-1', 'g-2'])
    const now = [folder('b', ['g-2'])]
    expect(restorableGroups(deleted, now)).toEqual(['g-1'])
  })
})

describe('freeColor', () => {
  it('offers the first colour no folder uses, cobalt once all are taken', () => {
    expect(freeColor([folder('a', []), folder('b', [], { color: 'iris' })], FOLDER_COLORS)).toBe(
      'azure',
    )
    expect(
      freeColor(
        FOLDER_COLORS.map((color) => folder(color, [], { color })),
        FOLDER_COLORS,
      ),
    ).toBe('cobalt')
  })
})
