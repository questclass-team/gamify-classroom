import { useOutletContext } from 'react-router'
import type { MyGroup } from '../../api/types'
import type { CourseOutlet } from '../course/courseState'

/** Passed by StudentGroupLayout to its tabs through <Outlet context>. */
export interface StudentGroupOutletContext {
  group: MyGroup
  /** The group's course (Przegląd, Harmonogram, activities), loaded with the group. */
  course: CourseOutlet
}

export function useStudentGroup(): StudentGroupOutletContext {
  return useOutletContext<StudentGroupOutletContext>()
}
