import {
  RULE_TEXT_MAX_LENGTH,
  CURRENCY_ICON_MAX_BYTES,
  CURRENCY_ICON_TYPES,
  CURRENCY_NAME_MAX_LENGTH,
  MAX_RANKS,
  RANK_NAME_MAX_LENGTH,
  RANK_THRESHOLD_MAX,
  STORY_DESCRIPTION_MAX_LENGTH,
  STORY_NAME_MAX_LENGTH,
  type GroupStory,
  type UpdateGameConfigRequest,
} from '../../api/types'

/** Editable rank row; `threshold` is the raw input text. */
export interface RankDraft {
  key: string
  name: string
  threshold: string
  /** Why the rank exists (FR-19, "Po co"); may stay empty. */
  purpose: string
  /** What the rank gives on the course (FR-19, "Na zaliczeniu"); may stay empty. */
  consequence: string
}

export interface GameConfigDraft {
  currencyName: string
  /** Why the currency exists (FR-19); may stay empty. */
  currencyPurpose: string
  /** What the currency gives on the course (FR-19); may stay empty. */
  currencyConsequence: string
  ranks: RankDraft[]
  /** The group's story (FR-09); both empty = no story. */
  storyName: string
  storyDescription: string
}

export type RankErrors = {
  name?: string
  threshold?: string
  purpose?: string
  consequence?: string
}

export interface GameConfigErrors {
  currencyName?: string
  currencyPurpose?: string
  currencyConsequence?: string
  storyName?: string
  storyDescription?: string
  /** Keyed by RankDraft.key. */
  ranks: Record<string, RankErrors>
  list?: string
}

export type ValidationResult =
  { valid: true; request: UpdateGameConfigRequest } | { valid: false; errors: GameConfigErrors }

/** Parses a threshold input; returns an error message instead of a number when invalid. */
function parseThreshold(raw: string): number | string {
  const text = raw.trim()
  if (text === '') return 'Podaj próg.'
  const value = Number(text)
  if (!Number.isFinite(value)) return 'Próg musi być liczbą.'
  if (value < 0) return 'Próg nie może być ujemny.'
  if (!Number.isInteger(value)) return 'Próg musi być liczbą całkowitą.'
  if (value > RANK_THRESHOLD_MAX) return `Próg może wynosić najwyżej ${RANK_THRESHOLD_MAX}.`
  return value
}

/** Error for an optional note (FR-19: purpose or consequence), or undefined when it fits. */
export function noteError(text: string): string | undefined {
  if (text.trim().length > RULE_TEXT_MAX_LENGTH) {
    return `Opis może mieć najwyżej ${RULE_TEXT_MAX_LENGTH} znaków.`
  }
  return undefined
}

/**
 * Client-side mirror of the game service rules: currency and rank names are required, thresholds
 * are non-negative integers and unique within the group, notes are optional and at most
 * RULE_TEXT_MAX_LENGTH long. Valid ranks are returned sorted, every text trimmed.
 */
export function validateGameConfig(draft: GameConfigDraft): ValidationResult {
  const errors: GameConfigErrors = { ranks: {} }
  const currencyName = draft.currencyName.trim()

  if (currencyName === '') errors.currencyName = 'Podaj nazwę waluty.'
  else if (currencyName.length > CURRENCY_NAME_MAX_LENGTH) {
    errors.currencyName = `Nazwa waluty może mieć najwyżej ${CURRENCY_NAME_MAX_LENGTH} znaków.`
  }
  const currencyPurposeError = noteError(draft.currencyPurpose)
  if (currencyPurposeError !== undefined) errors.currencyPurpose = currencyPurposeError
  const currencyConsequenceError = noteError(draft.currencyConsequence)
  if (currencyConsequenceError !== undefined) {
    errors.currencyConsequence = currencyConsequenceError
  }

  const story = validateStory(draft.storyName, draft.storyDescription)
  if (story.name !== undefined) errors.storyName = story.name
  if (story.description !== undefined) errors.storyDescription = story.description

  if (draft.ranks.length > MAX_RANKS) errors.list = `Grupa może mieć najwyżej ${MAX_RANKS} rang.`

  const ranks: UpdateGameConfigRequest['ranks'] = []
  const nameOwners = new Map<string, string>()
  const thresholdOwners = new Map<number, string>()

  for (const row of draft.ranks) {
    const rowErrors: RankErrors = {}
    const name = row.name.trim()
    const nameKey = name.toLocaleLowerCase('pl')

    if (name === '') rowErrors.name = 'Podaj nazwę rangi.'
    else if (name.length > RANK_NAME_MAX_LENGTH) {
      rowErrors.name = `Nazwa rangi może mieć najwyżej ${RANK_NAME_MAX_LENGTH} znaków.`
    } else if (nameOwners.has(nameKey)) rowErrors.name = 'Ta nazwa rangi już występuje.'
    else nameOwners.set(nameKey, name)

    const threshold = parseThreshold(row.threshold)
    if (typeof threshold === 'string') rowErrors.threshold = threshold
    else if (thresholdOwners.has(threshold)) {
      rowErrors.threshold = `Ten próg ma już ranga „${thresholdOwners.get(threshold)}”.`
    } else thresholdOwners.set(threshold, name)

    const purpose = noteError(row.purpose)
    if (purpose !== undefined) rowErrors.purpose = purpose
    const consequence = noteError(row.consequence)
    if (consequence !== undefined) rowErrors.consequence = consequence

    if (Object.keys(rowErrors).length > 0) {
      errors.ranks[row.key] = rowErrors
    } else if (typeof threshold === 'number') {
      ranks.push({
        name,
        threshold,
        purpose: row.purpose.trim(),
        consequence: row.consequence.trim(),
      })
    }
  }

  const valid =
    errors.currencyName === undefined &&
    errors.currencyPurpose === undefined &&
    errors.currencyConsequence === undefined &&
    errors.storyName === undefined &&
    errors.storyDescription === undefined &&
    errors.list === undefined &&
    Object.keys(errors.ranks).length === 0
  if (!valid) return { valid: false, errors }
  return {
    valid: true,
    request: {
      currencyName,
      currencyPurpose: draft.currencyPurpose.trim(),
      currencyConsequence: draft.currencyConsequence.trim(),
      ranks: ranks.toSorted((a, b) => a.threshold - b.threshold),
      story: story.value,
    },
  }
}

/**
 * The story is optional: both fields empty means no story (null). A description needs a name;
 * the name is the title students see on the group page and in "Zasady".
 */
export function validateStory(
  rawName: string,
  rawDescription: string,
): { value: GroupStory | null; name?: string; description?: string } {
  const name = rawName.trim()
  const description = rawDescription.trim()
  const result: { value: GroupStory | null; name?: string; description?: string } = {
    value: name === '' && description === '' ? null : { name, description },
  }
  if (name === '' && description !== '') result.name = 'Nazwij fabułę albo usuń jej opis.'
  else if (name.length > STORY_NAME_MAX_LENGTH) {
    result.name = `Nazwa fabuły może mieć najwyżej ${STORY_NAME_MAX_LENGTH} znaków.`
  }
  if (description.length > STORY_DESCRIPTION_MAX_LENGTH) {
    result.description = `Opis fabuły może mieć najwyżej ${STORY_DESCRIPTION_MAX_LENGTH} znaków.`
  }
  return result
}

/** Error message for an unsupported currency icon, or null when the file can be uploaded. */
export function currencyIconError(file: File): string | null {
  if (!CURRENCY_ICON_TYPES.includes(file.type)) return 'Wybierz plik PNG, GIF lub WebP.'
  if (file.size > CURRENCY_ICON_MAX_BYTES) {
    return `Plik jest za duży (najwyżej ${CURRENCY_ICON_MAX_BYTES / 1024} KB).`
  }
  return null
}
