import { describe, expect, it } from 'vitest'
import {
  checkActivity,
  checkActivityFile,
  checkBannerFile,
  checkCourseDetails,
  emptyActivityDraft,
  isIsoDate,
  validateActivity,
  validateCourseDetails,
} from './courseForm'

const details = {
  about: '',
  code: '',
  startsOn: '2026-10-01',
  endsOn: '2027-01-31',
  breaks: [{ startsOn: '2026-12-23', endsOn: '2027-01-01', label: 'Przerwa świąteczna' }],
}

describe('isIsoDate', () => {
  it('accepts real calendar days only', () => {
    expect(isIsoDate('2028-02-29')).toBe(true)
    expect(isIsoDate('2027-02-29')).toBe(false)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('1.10.2026')).toBe(false)
  })
})

describe('checkCourseDetails', () => {
  it('accepts a term with a break inside it', () => {
    expect(Object.values(checkCourseDetails(details)).filter(Boolean)).toEqual([])
  })

  it('wants both term dates or none, and the end not before the start', () => {
    expect(checkCourseDetails({ ...details, endsOn: null, breaks: [] }).term).toBeDefined()
    expect(checkCourseDetails({ ...details, endsOn: '2026-09-30', breaks: [] }).term).toBeDefined()
  })

  it('refuses breaks outside the term, reversed, or without a term', () => {
    const outside = { startsOn: '2027-02-01', endsOn: '2027-02-07', label: '' }
    const reversed = { startsOn: '2026-12-10', endsOn: '2026-12-01', label: '' }
    expect(checkCourseDetails({ ...details, breaks: [outside] }).breaks).toMatch(/w semestrze/)
    expect(checkCourseDetails({ ...details, breaks: [reversed] }).breaks).toMatch(/przed/)
    expect(checkCourseDetails({ ...details, startsOn: null, endsOn: null }).breaks).toMatch(
      /dat semestru/,
    )
  })

  it('allows at most ten breaks', () => {
    const many = Array.from({ length: 11 }, () => details.breaks[0]!)
    expect(checkCourseDetails({ ...details, breaks: many }).breaks).toMatch(/10/)
  })

  it('counts the description limit after trimming', () => {
    const result = validateCourseDetails({
      about: `  ${'a'.repeat(4000)}  `,
      code: '',
      startsOn: '',
      endsOn: '',
      breaks: [],
    })
    expect(result.valid).toBe(true)
  })
})

describe('checkActivity', () => {
  it('needs a title for every kind and an http(s) address for a link', () => {
    expect(checkActivity('page', { title: '' }, false).title).toBeDefined()
    expect(
      checkActivity('link', { title: 'Repo', url: 'ftp://example.org' }, false).url,
    ).toBeDefined()
    expect(
      checkActivity('link', { title: 'Repo', url: 'https://github.com/x' }, false).url,
    ).toBeUndefined()
  })

  it('needs a start for a meeting and an end not before it', () => {
    expect(checkActivity('meeting', { title: 'Review' }, false).startsAt).toBeDefined()
    expect(
      checkActivity(
        'meeting',
        { title: 'Review', startsAt: '2026-12-04T10:00:00Z', endsAt: '2026-12-04T09:00:00Z' },
        false,
      ).endsAt,
    ).toBeDefined()
  })

  it('compares a patched end with the saved start', () => {
    const saved = { startsAt: '2026-12-04T10:00:00Z', endsAt: null }
    expect(
      checkActivity('meeting', { endsAt: '2026-12-04T09:00:00Z' }, true, saved).endsAt,
    ).toBeDefined()
    expect(checkActivity('meeting', { endsAt: '2026-12-04T11:30:00Z' }, true, saved)).toEqual({})
  })

  it('checks in a patch only what is sent', () => {
    expect(checkActivity('link', { summary: 'Nowy opis' }, true)).toEqual({ summary: undefined })
  })
})

describe('validateActivity', () => {
  it('wants a file when a file activity is added, not when it is edited', () => {
    const draft = { ...emptyActivityDraft('file'), title: 'Sylabus' }
    expect(validateActivity(draft, true)).toMatchObject({
      valid: false,
      errors: { file: 'Wybierz plik.' },
    })
    expect(validateActivity(draft, false)).toMatchObject({ valid: true })
  })
})

describe('file checks', () => {
  it('takes the contract file types up to 20 MB for activities', () => {
    expect(checkActivityFile({ name: 'Sylabus.PDF', size: 1000 })).toBeUndefined()
    expect(checkActivityFile({ name: 'prezentacja.odp', size: 20 * 1024 * 1024 })).toBeUndefined()
    expect(checkActivityFile({ name: 'program.exe', size: 1000 })).toBeDefined()
    expect(checkActivityFile({ name: 'film.pdf', size: 20 * 1024 * 1024 + 1 })).toBeDefined()
  })

  it('takes png, jpeg or webp up to 2 MB for banners', () => {
    expect(checkBannerFile({ type: 'image/webp', size: 2 * 1024 * 1024 })).toBeUndefined()
    expect(checkBannerFile({ type: 'image/gif', size: 1000 })).toBeDefined()
    expect(checkBannerFile({ type: 'image/jpeg', size: 2 * 1024 * 1024 + 1 })).toBeDefined()
  })
})
