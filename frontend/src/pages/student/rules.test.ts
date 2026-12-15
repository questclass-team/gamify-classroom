import { describe, expect, it } from 'vitest'
import {
  bonusLimitText,
  countText,
  NOTE_MISSING,
  noteLines,
  ranksInOrder,
  storyParagraphs,
} from './rules'

describe('noteLines', () => {
  it('labels the purpose and the consequence in that order', () => {
    expect(noteLines({ purpose: 'Za systematyczność', consequence: '+0,5 do oceny' })).toEqual([
      { label: 'Po co', text: 'Za systematyczność', missing: false },
      { label: 'Na zaliczeniu', text: '+0,5 do oceny', missing: false },
    ])
  })

  it('shows the placeholder for an empty or blank note, never an empty line', () => {
    const [purpose, consequence] = noteLines({ purpose: '', consequence: '  \n ' })
    expect(purpose).toEqual({ label: 'Po co', text: NOTE_MISSING, missing: true })
    expect(consequence).toEqual({ label: 'Na zaliczeniu', text: NOTE_MISSING, missing: true })
  })

  it('trims the teacher’s words', () => {
    expect(noteLines({ purpose: ' Start ', consequence: 'x' })[0].text).toBe('Start')
  })
})

describe('ranksInOrder', () => {
  it('sorts by threshold ascending without changing the input', () => {
    const ranks = [
      { name: 'Rycerz', threshold: 300 },
      { name: 'Nowicjusz', threshold: 0 },
      { name: 'Giermek', threshold: 100 },
    ]
    expect(ranksInOrder(ranks).map((rank) => rank.name)).toEqual(['Nowicjusz', 'Giermek', 'Rycerz'])
    expect(ranks[0].name).toBe('Rycerz')
  })
})

describe('bonusLimitText', () => {
  it('says no limit, not for sale, or how many times', () => {
    expect(bonusLimitText(null)).toBe('Bez limitu')
    expect(bonusLimitText(0)).toBe('Teraz niedostępny')
    expect(bonusLimitText(1)).toBe('Najwyżej 1 raz')
    expect(bonusLimitText(2)).toBe('Najwyżej 2 razy')
    expect(bonusLimitText(12)).toBe('Najwyżej 12 razy')
  })
})

describe('countText', () => {
  it('declines the noun', () => {
    expect(countText(1, 'ranga', 'rangi', 'rang')).toBe('1 ranga')
    expect(countText(3, 'ranga', 'rangi', 'rang')).toBe('3 rangi')
    expect(countText(5, 'ranga', 'rangi', 'rang')).toBe('5 rang')
  })
})

describe('storyParagraphs', () => {
  it('splits on blank lines and keeps single line breaks inside a paragraph', () => {
    expect(storyParagraphs('Wstęp\ndruga linia\n\nRozwinięcie\r\n \r\nKoniec')).toEqual([
      'Wstęp\ndruga linia',
      'Rozwinięcie',
      'Koniec',
    ])
  })

  it('drops empty paragraphs and gives nothing for a blank description', () => {
    expect(storyParagraphs('\n\n  Jedyny akapit  \n\n\n\n')).toEqual(['Jedyny akapit'])
    expect(storyParagraphs('')).toEqual([])
    expect(storyParagraphs('  \n \n')).toEqual([])
  })
})
