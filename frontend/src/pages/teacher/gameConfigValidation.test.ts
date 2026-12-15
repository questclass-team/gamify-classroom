import { describe, expect, it } from 'vitest'
import {
  RULE_TEXT_MAX_LENGTH,
  CURRENCY_ICON_MAX_BYTES,
  RANK_THRESHOLD_MAX,
  STORY_DESCRIPTION_MAX_LENGTH,
  STORY_NAME_MAX_LENGTH,
} from '../../api/types'
import {
  currencyIconError,
  validateGameConfig,
  validateStory,
  type RankDraft,
} from './gameConfigValidation'

function rank(
  key: string,
  name: string,
  threshold: string,
  consequence = '',
  purpose = '',
): RankDraft {
  return { key, name, threshold, purpose, consequence }
}

describe('validateGameConfig', () => {
  it('accepts a valid config, trims names and sorts ranks by threshold', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: '  Złote monety ',
      ranks: [
        rank('a', ' Rycerz ', '300'),
        rank('b', 'Nowicjusz', '0'),
        rank('c', 'Giermek', '100'),
      ],
    })
    expect(result).toEqual({
      valid: true,
      request: {
        story: null,
        currencyName: 'Złote monety',
        currencyPurpose: '',
        currencyConsequence: '',
        ranks: [
          { name: 'Nowicjusz', threshold: 0, purpose: '', consequence: '' },
          { name: 'Giermek', threshold: 100, purpose: '', consequence: '' },
          { name: 'Rycerz', threshold: 300, purpose: '', consequence: '' },
        ],
      },
    })
  })

  it('accepts a config without ranks', () => {
    expect(
      validateGameConfig({
        storyName: '',
        storyDescription: '',
        currencyPurpose: '',
        currencyConsequence: '',
        currencyName: 'Punkty',
        ranks: [],
      }).valid,
    ).toBe(true)
  })

  it.each([
    ['-1', 'Próg nie może być ujemny.'],
    ['1.5', 'Próg musi być liczbą całkowitą.'],
    ['', 'Podaj próg.'],
    ['abc', 'Próg musi być liczbą.'],
    [String(RANK_THRESHOLD_MAX + 1), `Próg może wynosić najwyżej ${RANK_THRESHOLD_MAX}.`],
  ])('rejects threshold %j', (threshold, message) => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: 'Punkty',
      ranks: [rank('a', 'Nowicjusz', threshold)],
    })
    expect(result).toEqual({ valid: false, errors: { ranks: { a: { threshold: message } } } })
  })

  it('accepts the boundary thresholds 0 and the maximum', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: 'Punkty',
      ranks: [rank('a', 'Start', '0'), rank('b', 'Mistrz', String(RANK_THRESHOLD_MAX))],
    })
    expect(result.valid).toBe(true)
  })

  it('flags only the later rank when a threshold repeats', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: 'Punkty',
      ranks: [rank('a', 'Giermek', '100'), rank('b', 'Rycerz', '100')],
    })
    expect(result).toEqual({
      valid: false,
      errors: { ranks: { b: { threshold: 'Ten próg ma już ranga „Giermek”.' } } },
    })
  })

  it('treats rank names case-insensitively when checking duplicates', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: 'Punkty',
      ranks: [rank('a', 'Rycerz', '0'), rank('b', 'RYCERZ', '50')],
    })
    expect(result).toEqual({
      valid: false,
      errors: { ranks: { b: { name: 'Ta nazwa rangi już występuje.' } } },
    })
  })

  it('requires the currency name and rank names', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyPurpose: '',
      currencyConsequence: '',
      currencyName: '   ',
      ranks: [rank('a', ' ', '10')],
    })
    expect(result).toEqual({
      valid: false,
      errors: { currencyName: 'Podaj nazwę waluty.', ranks: { a: { name: 'Podaj nazwę rangi.' } } },
    })
  })
})

describe('validateGameConfig: notes (FR-19)', () => {
  it('trims the currency and rank notes into the request', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyName: 'Punkty',
      currencyPurpose: ' Nagradza systematyczną pracę ',
      currencyConsequence: '  100 pkt = +0,5 do oceny ',
      ranks: [
        rank(
          'a',
          'Rycerz',
          '300',
          ' Zwolnienie z jednej kartkówki ',
          ' Za pracę przez cały semestr ',
        ),
        rank('b', 'Start', '0'),
      ],
    })
    expect(result).toEqual({
      valid: true,
      request: {
        story: null,
        currencyName: 'Punkty',
        currencyPurpose: 'Nagradza systematyczną pracę',
        currencyConsequence: '100 pkt = +0,5 do oceny',
        ranks: [
          { name: 'Start', threshold: 0, purpose: '', consequence: '' },
          {
            name: 'Rycerz',
            threshold: 300,
            purpose: 'Za pracę przez cały semestr',
            consequence: 'Zwolnienie z jednej kartkówki',
          },
        ],
      },
    })
  })

  it('accepts notes of exactly the maximum length', () => {
    const text = 'x'.repeat(RULE_TEXT_MAX_LENGTH)
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyName: 'Punkty',
      currencyPurpose: text,
      currencyConsequence: text,
      ranks: [rank('a', 'Start', '0', text, text)],
    })
    expect(result.valid).toBe(true)
  })

  it('rejects notes over the maximum length', () => {
    const text = 'x'.repeat(RULE_TEXT_MAX_LENGTH + 1)
    const message = `Opis może mieć najwyżej ${RULE_TEXT_MAX_LENGTH} znaków.`
    const result = validateGameConfig({
      storyName: '',
      storyDescription: '',
      currencyName: 'Punkty',
      currencyPurpose: text,
      currencyConsequence: text,
      ranks: [rank('a', 'Start', '0', text, text)],
    })
    expect(result).toEqual({
      valid: false,
      errors: {
        currencyPurpose: message,
        currencyConsequence: message,
        ranks: { a: { purpose: message, consequence: message } },
      },
    })
  })
})

describe('currencyIconError', () => {
  it('accepts small PNG, GIF and WebP files', () => {
    for (const type of ['image/png', 'image/gif', 'image/webp']) {
      expect(currencyIconError(new File(['x'], 'coin', { type }))).toBeNull()
    }
  })

  it('rejects other types and files over the size limit', () => {
    expect(currencyIconError(new File(['x'], 'coin.jpg', { type: 'image/jpeg' }))).toBe(
      'Wybierz plik PNG, GIF lub WebP.',
    )
    const big = new File([new Uint8Array(CURRENCY_ICON_MAX_BYTES + 1)], 'coin.png', {
      type: 'image/png',
    })
    expect(currencyIconError(big)).toMatch(/za duży/)
  })
})

describe('validateStory', () => {
  it('is null when both fields are empty', () => {
    expect(validateStory('  ', '\n')).toEqual({ value: null })
  })

  it('trims the name and the description', () => {
    expect(validateStory(' Zakon ', ' Każda drużyna…\n\n')).toEqual({
      value: { name: 'Zakon', description: 'Każda drużyna…' },
    })
    expect(validateStory('Zakon', '')).toEqual({ value: { name: 'Zakon', description: '' } })
  })

  it('needs a name for a description and keeps both within their limits', () => {
    expect(validateStory('', 'Opis').name).toBe('Nazwij fabułę albo usuń jej opis.')
    expect(validateStory('x'.repeat(STORY_NAME_MAX_LENGTH + 1), '').name).toMatch(/najwyżej 60/)
    expect(
      validateStory('Zakon', 'x'.repeat(STORY_DESCRIPTION_MAX_LENGTH + 1)).description,
    ).toMatch(/najwyżej 2000/)
  })

  it('makes the whole config invalid', () => {
    const result = validateGameConfig({
      storyName: '',
      storyDescription: 'Opis bez nazwy',
      currencyName: 'Punkty',
      currencyPurpose: '',
      currencyConsequence: '',
      ranks: [],
    })
    expect(result).toEqual({
      valid: false,
      errors: { ranks: {}, storyName: 'Nazwij fabułę albo usuń jej opis.' },
    })
  })
})
