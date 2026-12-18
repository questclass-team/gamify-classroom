import { apiRequest } from './client'

// PROPOSED contract for SCRUM-89 (Core, no backend yet, served by MSW in mocks/adminCockpit.ts):
// adapt here when it lands. One system message at a time, written by an admin and shown to every
// signed-in user until it expires. Errors are problem details; 400 keys `errors.Text`,
// `errors.Level`, `errors.ExpiresAt`.

/** The longest message, in characters (after trimming). */
export const SYSTEM_MESSAGE_TEXT_MAX_LENGTH = 300
/** How far ahead `expiresAt` may be, in days from now. */
export const SYSTEM_MESSAGE_MAX_DAYS = 30

export const SYSTEM_MESSAGE_LEVELS = ['info', 'warning'] as const
export type SystemMessageLevel = (typeof SYSTEM_MESSAGE_LEVELS)[number]

/** PROPOSED for SCRUM-89: the current system message. */
export interface SystemMessage {
  /** 1..SYSTEM_MESSAGE_TEXT_MAX_LENGTH characters of plain text. */
  text: string
  level: SystemMessageLevel
  /** In the future, at most SYSTEM_MESSAGE_MAX_DAYS ahead when it was written. */
  expiresAt: string
  updatedAt: string
  /** The display name of the admin who wrote it. */
  updatedBy: string
}

/** PROPOSED for SCRUM-89: PUT /api/core/admin/system-message body. */
export type SystemMessageRequest = Pick<SystemMessage, 'text' | 'level' | 'expiresAt'>

/** GET /api/core/system-message, any signed-in user: null on 204 (none, or it expired). */
export async function fetchSystemMessage(signal?: AbortSignal): Promise<SystemMessage | null> {
  return (
    (await apiRequest<SystemMessage | undefined>('/api/core/system-message', { signal })) ?? null
  )
}

/** PUT /api/core/admin/system-message: publishes the message, replacing the current one. */
export function publishSystemMessage(request: SystemMessageRequest): Promise<SystemMessage> {
  return apiRequest<SystemMessage>('/api/core/admin/system-message', {
    method: 'PUT',
    json: request,
  })
}

/** DELETE /api/core/admin/system-message: 204, also when there is none. */
export function deleteSystemMessage(): Promise<void> {
  return apiRequest<void>('/api/core/admin/system-message', { method: 'DELETE' })
}
