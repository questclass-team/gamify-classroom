import type { ReactNode } from 'react'
import { ApiError } from '../../api/client'
import type { GroupRules, GroupStory, RuleNote } from '../../api/types'
import { BadgeMark } from '../../components/blask/BadgeMark'
import { Amount, CurrencyMark, type Currency } from '../../components/blask/CurrencyMark'
import { CoinsIcon } from '../../components/blask/icons'
import { Panel } from '../../components/blask/Panel'
import { RankStar } from '../../components/blask/RankStar'
import { starLevel } from '../../components/blask/ranks'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import {
  bonusLimitText,
  countText,
  NOTE_MISSING,
  noteLines,
  ranksInOrder,
  storyParagraphs,
} from './rules'
import { useStudentGroup } from './studentGroupContext'
import { GroupNotFound, LoadError } from './StudentParts'

/**
 * `/student/groups/:groupId/zasady`: the group's story when the teacher wrote one (FR-09), then
 * every gamification element of the group (the currency, the ranks in threshold order, the badges
 * and the bonuses). The currency, ranks and badges carry the teacher's two lines (FR-19): why it
 * exists and what it really gives on the course; a note not written yet says so calmly. Bonuses
 * show their price and limit. The rules come from the group layout, which loads them once.
 */
export function RulesPage() {
  const {
    rules: { state, reload },
  } = useStudentGroup()

  if (state.status === 'loading') {
    return (
      <LoadingState label="Ładowanie zasad…" className="flex flex-col gap-5">
        {[1, 3, 2].map((rows, index) => (
          <div key={index} className="blask-panel flex flex-col gap-4 p-5 sm:p-6">
            <Skeleton className="h-6 w-32" />
            {Array.from({ length: rows }, (_, row) => (
              <Skeleton key={row} className="h-14 rounded-2xl" />
            ))}
          </div>
        ))}
      </LoadingState>
    )
  }
  if (state.status === 'error') {
    if (state.error instanceof ApiError && state.error.status === 404) return <GroupNotFound />
    return <LoadError title="Nie udało się wczytać zasad." error={state.error} onRetry={reload} />
  }
  return <Rules rules={state.data} />
}

function Rules({ rules }: { rules: GroupRules }) {
  const currency: Currency = { name: rules.currency.name, iconUrl: rules.currency.iconUrl }
  const ranks = ranksInOrder(rules.ranks)

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[62ch] text-blask-graphite">
        Wszystko, co zbierasz w tej grupie. Przy walucie, rangach i odznakach prowadzący pisze, po
        co są i co naprawdę dają na zaliczeniu.
      </p>

      {rules.story !== null && <Story story={rules.story} />}

      <Panel title="Waluta" padded={false} className="@container">
        <ul>
          <RuleItem
            mark={<CurrencyMark iconUrl={currency.iconUrl} className="size-10" />}
            name={currency.name}
            note={rules.currency}
          />
        </ul>
      </Panel>

      <Panel
        title="Rangi"
        padded={false}
        className="@container"
        aside={ranks.length > 0 ? countText(ranks.length, 'ranga', 'rangi', 'rang') : undefined}
      >
        {ranks.length === 0 ? (
          <EmptyState title="Ta grupa nie ma rang" headingLevel={3} bare>
            <p>Gdy prowadzący je ustawi, zobaczysz tu ich progi i to, co dają na zaliczeniu.</p>
          </EmptyState>
        ) : (
          <ol>
            {ranks.map((rank, index) => (
              <RuleItem
                key={rank.id}
                mark={<RankStar level={starLevel(index, ranks.length)} size={40} />}
                name={rank.name}
                details={
                  <p className="text-sm text-blask-graphite">
                    {rank.threshold === 0 ? (
                      'Od początku'
                    ) : (
                      <>
                        Od <Amount value={rank.threshold} currency={currency} />
                      </>
                    )}
                  </p>
                }
                note={rank}
              />
            ))}
          </ol>
        )}
      </Panel>

      <Panel
        title="Odznaki"
        padded={false}
        className="@container"
        aside={
          rules.badges.length > 0
            ? countText(rules.badges.length, 'odznaka', 'odznaki', 'odznak')
            : undefined
        }
      >
        {rules.badges.length === 0 ? (
          <EmptyState title="Ta grupa nie ma jeszcze odznak" headingLevel={3} bare>
            <p>Gdy prowadzący je utworzy, zobaczysz tu, jak je zdobyć i co dają na zaliczeniu.</p>
          </EmptyState>
        ) : (
          <ul>
            {rules.badges.map((badge) => (
              <RuleItem
                key={badge.id}
                mark={<BadgeMark icon={badge.icon} size={40} />}
                name={badge.name}
                details={
                  <p className="text-sm text-blask-graphite">
                    <span className="font-medium">Jak zdobyć: </span>
                    {badge.description.trim() === '' ? (
                      <span className="italic">{NOTE_MISSING}</span>
                    ) : (
                      badge.description
                    )}
                  </p>
                }
                note={badge}
              />
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Bonusy"
        padded={false}
        className="@container"
        aside={
          rules.bonuses.length > 0
            ? countText(rules.bonuses.length, 'bonus', 'bonusy', 'bonusów')
            : undefined
        }
      >
        {rules.bonuses.length === 0 ? (
          <EmptyState title="Ta grupa nie ma jeszcze bonusów" headingLevel={3} bare>
            <p>Gdy prowadzący je doda, zobaczysz tu ich ceny i limity.</p>
          </EmptyState>
        ) : (
          <ul>
            {rules.bonuses.map((bonus) => (
              <RuleItem
                key={bonus.id}
                mark={
                  <span className="grid size-10 place-items-center rounded-full bg-blask-mist text-blask-cobalt shadow-[inset_0_0_0_1px_var(--color-blask-haze)]">
                    <CoinsIcon className="size-5" />
                  </span>
                }
                name={bonus.name}
                details={
                  <>
                    {bonus.description.trim() !== '' && (
                      <p className="text-sm text-blask-graphite">{bonus.description}</p>
                    )}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                      <span className="font-semibold">
                        <span className="sr-only">Cena: </span>
                        {bonus.price === 0 ? (
                          'Za darmo'
                        ) : (
                          <Amount value={bonus.price} currency={currency} />
                        )}
                      </span>
                      <span
                        className={`blask-chip ${bonus.limit === 0 ? 'blask-chip-overdue' : 'blask-chip-line'}`}
                      >
                        <span className="sr-only">Limit na osobę: </span>
                        {bonusLimitText(bonus.limit)}
                      </span>
                    </p>
                  </>
                }
              />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

/** The group's story as the teacher wrote it: its name and the description in paragraphs. */
function Story({ story }: { story: GroupStory }) {
  const paragraphs = storyParagraphs(story.description)
  return (
    <Panel title="Fabuła">
      <div className="max-w-[68ch]">
        <h3 className="text-[1.0625rem] leading-tight font-semibold break-words">{story.name}</h3>
        {paragraphs.map((paragraph, index) => (
          <p
            key={index}
            className="mt-2 text-[0.9375rem] leading-relaxed whitespace-pre-line text-blask-ink"
          >
            {paragraph}
          </p>
        ))}
      </div>
    </Panel>
  )
}

/**
 * One element as a row: its mark, name and facts on the left, then "Po co" and "Na zaliczeniu"
 * side by side on wide panels, stacked under the name on narrow ones. Without a note the row is
 * just the left part at full width.
 */
function RuleItem({
  mark,
  name,
  details,
  note,
}: {
  mark: ReactNode
  name: string
  details?: ReactNode
  note?: RuleNote
}) {
  return (
    <li
      className={`blask-row grid gap-x-8 gap-y-3 px-5 py-4 sm:px-6 ${note != null ? '@min-[52rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,2fr)]' : ''}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 flex-none place-items-center">{mark}</span>
        <div className="min-w-0 pt-0.5">
          <h3 className="text-[1.0625rem] leading-tight font-semibold break-words">{name}</h3>
          {details != null && <div className="mt-1">{details}</div>}
        </div>
      </div>
      {note != null && (
        <dl className="grid gap-x-8 gap-y-3 @max-[52rem]:pl-13 @min-[36rem]:grid-cols-2">
          {noteLines(note).map((line) => (
            <div key={line.label} className="min-w-0">
              <dt className="text-[0.8125rem] font-medium text-blask-graphite">{line.label}</dt>
              <dd
                className={`mt-0.5 text-[0.9375rem] leading-snug break-words ${line.missing ? 'text-blask-graphite italic' : 'text-blask-ink'}`}
              >
                {line.text}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}
