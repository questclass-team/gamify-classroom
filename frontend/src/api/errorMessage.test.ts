import { describe, expect, it } from 'vitest'
import { ApiError } from './client'
import { problemFieldErrors } from './errorMessage'

describe('problemFieldErrors', () => {
  it("keys a validation problem's messages like the form fields, first message each", () => {
    const error = new ApiError(
      400,
      {
        status: 400,
        errors: { MaxPoints: ['Wystawiono już 8 pkt.', 'second'], DueAt: ['Za wcześnie.'] },
      },
      'Bad Request',
    )
    expect(problemFieldErrors(error)).toEqual({
      maxPoints: 'Wystawiono już 8 pkt.',
      dueAt: 'Za wcześnie.',
    })
  })

  it('has no field messages for other failures', () => {
    expect(problemFieldErrors(new ApiError(404, { status: 404 }, 'Not Found'))).toEqual({})
    expect(problemFieldErrors(new Error('offline'))).toEqual({})
  })
})
