import { useCallback, useMemo } from 'react'
import { useOutletContext } from 'react-router'
import {
  fetchCourse,
  type Course,
  type CourseActivity,
  type CourseAnnouncement,
  type CourseSection,
} from '../../api/course'
import { useApiData, type LoadState } from '../../api/useApiData'

/**
 * The course of a group, loaded once by the group layout (both roles) and shared with its tabs
 * through the outlet context: the header shows the banner, Przegląd, Harmonogram and the activity
 * pages read and change the same copy. Changes are applied locally after each successful request.
 */
export interface CourseOutlet {
  state: LoadState<Course>
  reload: () => void
  update: (change: (course: Course) => Course) => void
  groupId: string
  /** The group's path: '/teacher/groups/g-1' or '/student/groups/g-1'. */
  base: string
}

export function useCourseData(groupId: string, base: string): CourseOutlet {
  const load = useCallback((signal: AbortSignal) => fetchCourse(groupId, signal), [groupId])
  const { state, reload, update } = useApiData(load)
  return useMemo(
    () => ({ state, reload, update, groupId, base }),
    [state, reload, update, groupId, base],
  )
}

/** The course, for a tab of the group layout. */
export function useCourseOutlet(): CourseOutlet {
  return useOutletContext<{ course: CourseOutlet }>().course
}

export function activityHref(base: string, activityId: string): string {
  return `${base}/aktywnosc/${encodeURIComponent(activityId)}`
}

// ---- local changes after a successful request (pure) ----

export function findActivity(
  course: Course,
  activityId: string,
): { section: CourseSection; activity: CourseActivity } | null {
  for (const section of course.sections) {
    const activity = section.activities.find((item) => item.id === activityId)
    if (activity !== undefined) return { section, activity }
  }
  return null
}

/**
 * The course with `activity` as the server returned it: in place when it stays in its section,
 * at the end of its new section when it moved, at the end when it is new.
 */
export function putActivity(course: Course, activity: CourseActivity): Course {
  const stays = course.sections.some((section) =>
    section.activities.some(
      (item) => item.id === activity.id && item.sectionId === activity.sectionId,
    ),
  )
  return {
    ...course,
    sections: course.sections.map((section) => {
      if (stays)
        return section.id === activity.sectionId
          ? {
              ...section,
              activities: section.activities.map((item) =>
                item.id === activity.id ? activity : item,
              ),
            }
          : section
      const rest = section.activities.filter((item) => item.id !== activity.id)
      return {
        ...section,
        activities: section.id === activity.sectionId ? [...rest, activity] : rest,
      }
    }),
  }
}

export function dropActivity(course: Course, activityId: string): Course {
  return {
    ...course,
    sections: course.sections.map((section) => ({
      ...section,
      activities: section.activities.filter((item) => item.id !== activityId),
    })),
  }
}

/** Replaces a section by id or appends a new one. */
export function putSection(course: Course, section: CourseSection): Course {
  const exists = course.sections.some((item) => item.id === section.id)
  return {
    ...course,
    sections: exists
      ? course.sections.map((item) => (item.id === section.id ? section : item))
      : [...course.sections, section],
  }
}

export function dropSection(course: Course, sectionId: string): Course {
  return { ...course, sections: course.sections.filter((item) => item.id !== sectionId) }
}

/** Sections in the order of `ids` (unknown ids are skipped, missing sections keep their place last). */
export function orderSections(course: Course, ids: readonly string[]): Course {
  const byId = new Map(course.sections.map((section) => [section.id, section]))
  const ordered = ids.flatMap((id) => byId.get(id) ?? [])
  const rest = course.sections.filter((section) => !ids.includes(section.id))
  return { ...course, sections: [...ordered, ...rest] }
}

export function orderActivities(course: Course, sectionId: string, ids: readonly string[]): Course {
  return {
    ...course,
    sections: course.sections.map((section) => {
      if (section.id !== sectionId) return section
      const byId = new Map(section.activities.map((activity) => [activity.id, activity]))
      const ordered = ids.flatMap((id) => byId.get(id) ?? [])
      const rest = section.activities.filter((activity) => !ids.includes(activity.id))
      return { ...section, activities: [...ordered, ...rest] }
    }),
  }
}

/** Replaces an announcement by id or puts a new one first (newest first). */
export function putAnnouncement(course: Course, announcement: CourseAnnouncement): Course {
  const exists = course.announcements.some((item) => item.id === announcement.id)
  return {
    ...course,
    announcements: exists
      ? course.announcements.map((item) => (item.id === announcement.id ? announcement : item))
      : [announcement, ...course.announcements],
  }
}

export function dropAnnouncement(course: Course, announcementId: string): Course {
  return {
    ...course,
    announcements: course.announcements.filter((item) => item.id !== announcementId),
  }
}
