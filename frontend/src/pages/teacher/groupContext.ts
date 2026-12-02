import { useOutletContext } from 'react-router'
import type { GroupDetail } from '../../api/types'
import type { CourseOutlet } from '../course/courseState'

/** Shared by the group page tabs: the group loaded once by GroupLayout. */
export interface GroupOutletContext {
  group: GroupDetail
  /** Applies a local change after a successful mutation, without refetching. */
  updateGroup: (change: (group: GroupDetail) => GroupDetail) => void
  /** The group's course (Przegląd, Harmonogram, activities), loaded with the group. */
  course: CourseOutlet
}

export function useGroup(): GroupOutletContext {
  return useOutletContext<GroupOutletContext>()
}
