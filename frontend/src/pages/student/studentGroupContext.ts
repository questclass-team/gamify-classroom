import { useOutletContext } from 'react-router'
import type { GroupRules, MyGroup } from '../../api/types'
import type { LoadState } from '../../api/useApiData'
import type { CourseOutlet } from '../course/courseState'

/** Passed by StudentGroupLayout to its tabs through <Outlet context>. */
export interface StudentGroupOutletContext {
  group: MyGroup
  /** The group's course (Przegląd, Harmonogram, activities), loaded with the group. */
  course: CourseOutlet
  /** The group's rules with its story, loaded once for the header and Zasady. */
  rules: { state: LoadState<GroupRules>; reload: () => void }
}

export function useStudentGroup(): StudentGroupOutletContext {
  return useOutletContext<StudentGroupOutletContext>()
}
