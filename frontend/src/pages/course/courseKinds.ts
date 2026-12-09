import type { ComponentType } from 'react'
import type { ActivityKind } from '../../api/course'
import { AssignmentIcon, BookIcon, FileIcon, LinkIcon, MeetingIcon, QuizIcon } from './courseIcons'

/**
 * What each activity kind is called and how it looks. Every kind-dependent piece of the course
 * pages reads these records, so a new kind (assignment, quiz) is one entry per record plus its
 * view on the activity page.
 */
export const KIND_LABEL: Record<ActivityKind, string> = {
  page: 'Strona',
  link: 'Odnośnik',
  file: 'Plik',
  meeting: 'Spotkanie',
  assignment: 'Zadanie',
  quiz: 'Test',
}

export const KIND_ICON: Record<ActivityKind, ComponentType<{ className?: string }>> = {
  page: BookIcon,
  link: LinkIcon,
  file: FileIcon,
  meeting: MeetingIcon,
  assignment: AssignmentIcon,
  quiz: QuizIcon,
}

/** Przegląd's filter: the lab's "Aktywności" tab, absorbed into pills by kind. */
export const KIND_FILTERS: { id: string; label: string; kinds: ActivityKind[] | null }[] = [
  { id: 'all', label: 'Wszystko', kinds: null },
  { id: 'material', label: 'Materiały', kinds: ['page', 'file', 'link'] },
  { id: 'meeting', label: 'Spotkania', kinds: ['meeting'] },
  { id: 'assignment', label: 'Zadania', kinds: ['assignment'] },
  { id: 'quiz', label: 'Testy', kinds: ['quiz'] },
]
