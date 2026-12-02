import { apiRequest } from './client'
import type {
  AddGroupStudentRequest,
  CreateGroupRequest,
  GroupDetail,
  GroupStudent,
  GroupSummary,
  StudentSummary,
} from './types'

/** Core's error code (`title`) for a change to an archived group: 409 from PATCH and roster calls. */
export const GROUP_ARCHIVED_CODE = 'Groups.Archived'

/** PATCH /api/core/groups/{groupId}: the same name rules as when creating. */
export interface UpdateGroupRequest {
  name: string
}

/** The caller's active groups. */
export function fetchGroups(signal?: AbortSignal): Promise<GroupSummary[]> {
  return apiRequest<GroupSummary[]>('/api/core/groups', { signal })
}

/** The caller's archived groups, in the same Polish alphabetical order. */
export function fetchArchivedGroups(signal?: AbortSignal): Promise<GroupSummary[]> {
  return apiRequest<GroupSummary[]>('/api/core/groups?archived=true', { signal })
}

export function createGroup(request: CreateGroupRequest): Promise<GroupSummary> {
  return apiRequest<GroupSummary>('/api/core/groups', { method: 'POST', json: request })
}

export function fetchGroup(groupId: string, signal?: AbortSignal): Promise<GroupDetail> {
  return apiRequest<GroupDetail>(`/api/core/groups/${encodeURIComponent(groupId)}`, { signal })
}

/** 400 `errors.Name`, 404 not the caller's group, 409 `Groups.Archived`. */
export function renameGroup(groupId: string, request: UpdateGroupRequest): Promise<GroupDetail> {
  return apiRequest<GroupDetail>(`/api/core/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    json: request,
  })
}

/** Cannot be undone; archiving again returns the group unchanged. 404 not the caller's group. */
export function archiveGroup(groupId: string): Promise<GroupDetail> {
  return apiRequest<GroupDetail>(`/api/core/groups/${encodeURIComponent(groupId)}/archive`, {
    method: 'POST',
  })
}

export function searchStudents(query: string, signal?: AbortSignal): Promise<StudentSummary[]> {
  return apiRequest<StudentSummary[]>(
    `/api/core/students?${new URLSearchParams({ query }).toString()}`,
    { signal },
  )
}

export function addGroupStudent(groupId: string, studentId: string): Promise<GroupStudent> {
  return apiRequest<GroupStudent>(`/api/core/groups/${encodeURIComponent(groupId)}/students`, {
    method: 'POST',
    json: { studentId } satisfies AddGroupStudentRequest,
  })
}

export function removeGroupStudent(groupId: string, studentId: string): Promise<void> {
  return apiRequest<void>(
    `/api/core/groups/${encodeURIComponent(groupId)}/students/${encodeURIComponent(studentId)}`,
    { method: 'DELETE' },
  )
}
