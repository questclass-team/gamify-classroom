import { describe, expect, it } from 'vitest'
import { filenameFromDisposition } from '../../../api/client'
import { groupExportPath } from '../../../api/exports'
import { GROUP_EXPORT_FILES, fallbackFileName } from './exportFiles'

describe('GROUP_EXPORT_FILES', () => {
  it('offers the three exports of the game service, each once', () => {
    expect(GROUP_EXPORT_FILES.map((file) => file.kind)).toEqual(['students', 'history', 'grading'])
    expect(GROUP_EXPORT_FILES.map((file) => file.report)).toEqual([
      'studenci',
      'historia',
      'zaliczenie',
    ])
  })
})

describe('groupExportPath', () => {
  it('points at the game service and escapes the group id', () => {
    expect(groupExportPath('g-1', 'history')).toBe('/api/game/groups/g-1/export/history.csv')
    expect(groupExportPath('a/b', 'students')).toBe('/api/game/groups/a%2Fb/export/students.csv')
  })
})

describe('filenameFromDisposition', () => {
  it('reads a quoted or bare file name', () => {
    expect(
      filenameFromDisposition('attachment; filename="algorytmy-historia-2026-12-08.csv"'),
    ).toBe('algorytmy-historia-2026-12-08.csv')
    expect(filenameFromDisposition('attachment; filename=raport.csv')).toBe('raport.csv')
  })

  it('prefers the UTF-8 name with Polish letters', () => {
    expect(
      filenameFromDisposition(
        'attachment; filename="zrodla-studenci.csv"; filename*=utf-8\'\'%C5%BAr%C3%B3d%C5%82a-studenci.csv',
      ),
    ).toBe('źródła-studenci.csv')
  })

  it('is null without a header or a name', () => {
    expect(filenameFromDisposition(null)).toBeNull()
    expect(filenameFromDisposition('attachment')).toBeNull()
    expect(filenameFromDisposition('attachment; filename=""')).toBeNull()
  })
})

describe('fallbackFileName', () => {
  const today = new Date(2026, 11, 8, 23, 30)

  it('builds <grupa>-<report>-<date>.csv with Polish letters kept', () => {
    expect(fallbackFileName('Algorytmy – grupa 1', 'historia', today)).toBe(
      'algorytmy-grupa-1-historia-2026-12-08.csv',
    )
    expect(fallbackFileName('Źródła wiedzy', 'studenci', today)).toBe(
      'źródła-wiedzy-studenci-2026-12-08.csv',
    )
  })

  it('falls back to "grupa" for a name without letters or digits', () => {
    expect(fallbackFileName(' — ', 'zaliczenie', today)).toBe('grupa-zaliczenie-2026-12-08.csv')
  })
})
