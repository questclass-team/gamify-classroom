import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import { groupNameError, groupSaveError, isGroupArchivedError } from './groupName'

describe('groupNameError', () => {
  it('asks for a name when it is empty after trimming', () => {
    expect(groupNameError('')).toBe('Podaj nazwę grupy.')
    expect(groupNameError('   ')).toBe('Podaj nazwę grupy.')
  })

  it('accepts 1 to 100 characters after trimming', () => {
    expect(groupNameError('A')).toBeNull()
    expect(groupNameError(`  ${'a'.repeat(100)}  `)).toBeNull()
  })

  it('rejects a name longer than 100 characters', () => {
    expect(groupNameError('a'.repeat(101))).toBe('Nazwa grupy może mieć najwyżej 100 znaków.')
  })
})

describe('groupSaveError', () => {
  it('repeats the rules for 400 errors.Name', () => {
    const error = new ApiError(400, { errors: { Name: ['…'] } }, 'invalid')
    expect(groupSaveError(error)).toBe('Nazwa grupy jest wymagana i może mieć najwyżej 100 znaków.')
  })

  it('says the group is archived for 409 Groups.Archived', () => {
    const error = new ApiError(409, { title: 'Groups.Archived', status: 409 }, 'archived')
    expect(isGroupArchivedError(error)).toBe(true)
    expect(groupSaveError(error)).toBe(
      'Ta grupa jest zarchiwizowana: jej nazwy nie można już zmienić.',
    )
  })

  it('does not take another 409 for an archived group', () => {
    expect(isGroupArchivedError(new ApiError(409, { title: 'Other' }, 'x'))).toBe(false)
  })

  it('explains 404', () => {
    expect(groupSaveError(new ApiError(404, null, 'x'))).toBe(
      'Nie znaleziono tej grupy: mogła zostać usunięta albo prowadzi ją inna osoba.',
    )
  })
})
