import type { GroupExportKind } from '../../../api/exports'

/** One file of the "Eksport" tab: what it is called and what is inside. */
export interface GroupExportFile {
  kind: GroupExportKind
  /** The report part of the server's file name: `<grupa>-<report>-<RRRR-MM-DD>.csv`. */
  report: string
  title: string
  description: string
}

export const GROUP_EXPORT_FILES: readonly GroupExportFile[] = [
  {
    kind: 'students',
    report: 'studenci',
    title: 'Stany i ranking',
    description:
      'Jeden wiersz na studenta w kolejności rankingu: login, imię i nazwisko, nick, saldo, ranga, liczba odznak i miejsce.',
  },
  {
    kind: 'history',
    report: 'historia',
    title: 'Historia nagród i zakupów',
    description:
      'Wszystkie punkty, odznaki i zakupy bonusów od najstarszych: kiedy, komu, ile, za co i kto przyznał. Cofnięte odznaki zostają z datą cofnięcia.',
  },
  {
    kind: 'grading',
    report: 'zaliczenie',
    title: 'Przełożenia na zaliczenie',
    description:
      'Co każdy student ma na zaliczeniu: aktualna ranga, odznaki i kupione bonusy z opisem konsekwencji i stanem realizacji bonusu.',
  },
]

/**
 * The file name the server would give, for a response without Content-Disposition: the group's
 * name as a slug (Polish letters kept, like Django's `slugify(allow_unicode=True)`), the report and
 * the local date.
 */
export function fallbackFileName(groupName: string, report: string, today: Date): string {
  const slug =
    groupName
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_\s-]/gu, '')
      .trim()
      .replace(/[-\s]+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '') || 'grupa'
  return `${slug}-${report}-${localIsoDate(today)}.csv`
}

function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
