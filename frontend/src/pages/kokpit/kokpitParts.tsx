import { useEffect, useState, type ComponentType } from 'react'
import type { SubmissionStatus } from '../../api/assignments'
import { fetchGroups } from '../../api/groups'
import type { AgendaKind } from '../../api/kokpit'
import { fetchMyGroups } from '../../api/student'
import type { Banner, Role } from '../../api/types'
import { groupTone } from '../../components/blask/groupTone'
import { plural } from '../../format'
import { STATUS_LABEL } from '../course/assignment/assignmentRules'
import { KIND_ICON } from '../course/courseKinds'

/**
 * What Kokpit's views share: how each agenda kind looks (one record: a kind added to
 * AGENDA_KINDS is one more entry here), the group colours, the links into the course pages, the
 * caller's groups and a clock that ticks once a minute.
 */

export const AGENDA_KIND: Record<
  AgendaKind,
  {
    label: string
    icon: ComponentType<{ className?: string }>
    /** The node on the Najbliższe line: `event` for meetings, `due` for deadlines. */
    node: 'event' | 'due'
    /** "10:15–11:45" for a meeting, "do 23:59" for a deadline. */
    when: (time: string) => string
    /** A student's own status in words (deadline kinds). */
    status: Partial<Record<SubmissionStatus, string>>
  }
> = {
  meeting: {
    label: 'Spotkanie',
    icon: KIND_ICON.meeting,
    node: 'event',
    when: (time) => time,
    status: {},
  },
  assignment: {
    label: 'Termin oddania',
    icon: KIND_ICON.assignment,
    node: 'due',
    when: (time) => `do ${time}`,
    status: STATUS_LABEL,
  },
  quiz: {
    label: 'Zamknięcie testu',
    icon: KIND_ICON.quiz,
    node: 'due',
    when: (time) => `do ${time}`,
    status: { none: 'Do rozwiązania', graded: 'Rozwiązany' },
  },
}

/** A group's light (dots, the calendar's marks) and its ink for text on the panel. */
export function groupColors(groupId: string): { mark: string; ink: string } {
  const { mid } = groupTone(groupId)
  return { mark: mid, ink: `color-mix(in oklab, ${mid} 62%, var(--color-blask-ink))` }
}

export function groupHref(role: Role, groupId: string): string {
  return `/${role}/groups/${encodeURIComponent(groupId)}`
}

export function activityHref(role: Role, groupId: string, activityId: string): string {
  return `${groupHref(role, groupId)}/aktywnosc/${encodeURIComponent(activityId)}`
}

/** The caller's groups in one shape for both roles: what Kokpit links to and notes belong to. */
export interface KokpitGroup {
  id: string
  name: string
  banner: Banner | null
  /** "Prowadzi: Jan Kowalski" for a student, "7 studentów" for a teacher. */
  detail: string
}

export async function fetchKokpitGroups(role: Role, signal?: AbortSignal): Promise<KokpitGroup[]> {
  if (role === 'teacher') {
    const groups = await fetchGroups(signal)
    return groups.map(({ id, name, banner, studentCount }) => ({
      id,
      name,
      banner,
      detail: `${studentCount} ${plural(studentCount, 'student', 'studentów', 'studentów')}`,
    }))
  }
  const groups = await fetchMyGroups(signal)
  return groups.map(({ id, name, banner, teacherName }) => ({
    id,
    name,
    banner,
    detail: `Prowadzi: ${teacherName}`,
  }))
}

/** The current time, refreshed every minute (relative times, "Teraz"). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}
