import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Course, CourseBreak } from '../../api/course'
import { Button } from '../../components/blask/Button'
import { EmptyState } from '../../components/blask/States'
import { useScrollTo } from '../../lib/lenis'
import { CalendarIcon } from './courseIcons'
import { dayLabel, isoDay, meetingWhen, rangeLabel } from './courseDates'
import { CourseGate } from './CourseParts'
import { activityHref, useCourseOutlet } from './courseState'
import { coursePlan, planTime, type CoursePlan, type PlanEntry } from './schedule'

/** `…/groups/:groupId/harmonogram`: the term week by week with its meetings, deadlines and breaks. */
export function HarmonogramPage() {
  const outlet = useCourseOutlet()
  return (
    <CourseGate outlet={outlet} label="Ładowanie harmonogramu…">
      {(course) => <Harmonogram course={course} base={outlet.base} />}
    </CourseGate>
  )
}

/** Lane hues across Blask's cobalt → iris arc (from the lab), one per section. */
const LANE_HUES = [238, 266, 190, 214, 292, 252]

function laneStyle(hue: number | undefined): CSSProperties {
  return { '--lane-h': hue ?? 230 } as CSSProperties
}

function breakText(item: CourseBreak) {
  return `${item.label || 'Przerwa'}: ${rangeLabel(item.startsOn, item.endsOn)}`
}

function Entries({
  entries,
  base,
  hues,
}: {
  entries: PlanEntry[]
  base: string
  hues: Map<string, number>
}) {
  return (
    <ul className="blask-plan-entries">
      {entries.map(({ activity, sectionId }) => (
        <li
          key={activity.id}
          className="blask-plan-entry"
          data-lane="true"
          style={laneStyle(hues.get(sectionId))}
        >
          <span aria-hidden="true" className="blask-plan-entry__dot" />
          <Link to={activityHref(base, activity.id)} className="blask-plan-entry__link">
            <span className="blask-plan-entry__label">{activity.title}</span>
            <span className="blask-plan-entry__time blask-num">
              {activity.kind === 'assignment'
                ? `Termin oddania: ${meetingWhen(activity.dueAt!, null)}`
                : `${meetingWhen(activity.startsAt!, activity.endsAt)}${activity.place ? `, ${activity.place}` : ''}`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * Harmonogram (ported from the lab): weeks are rows with their dates and meetings, a week fully
 * in a break is a striped row without a number, this week is lit and brought into view. Phones
 * and narrow containers get one card per week. Each meeting's dot has its section's colour.
 */
function Harmonogram({ course, base }: { course: Course; base: string }) {
  const rootRef = useRef<HTMLElement>(null)
  const scrollTo = useScrollTo()
  const [today] = useState(() => isoDay(new Date()))
  const plan = useMemo(() => coursePlan(course, today), [course, today])
  const hues = useMemo(
    () =>
      new Map(
        course.sections.map((section, index) => [section.id, LANE_HUES[index % LANE_HUES.length]!]),
      ),
    [course.sections],
  )
  const lanes = course.sections.filter((section) =>
    section.activities.some((activity) => planTime(activity) !== null),
  )

  const currentRow = () =>
    [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-current]') ?? [])].find(
      (element) => element.offsetParent !== null,
    )

  // This week comes into view on open when it is below the fold.
  const scrolled = useRef(false)
  useEffect(() => {
    if (scrolled.current || plan === null || plan.current < 0) return
    scrolled.current = true
    const timer = setTimeout(() => {
      const row = currentRow()
      if (row !== undefined && row.getBoundingClientRect().bottom > window.innerHeight)
        scrollTo(row, -window.innerHeight / 3)
    }, 150)
    return () => clearTimeout(timer)
  }, [plan, scrollTo])

  if (plan === null)
    return (
      <EmptyState title="Harmonogram jest pusty" icon={<CalendarIcon className="size-5" />}>
        <p>
          {course.canEdit
            ? 'Ustaw daty semestru i przerwy w Szczegółach kursu (Przegląd, Tryb edycji) albo dodaj spotkania, a ułożą się tu w tygodnie.'
            : 'Prowadzący nie ustawił jeszcze dat semestru ani spotkań.'}
        </p>
      </EmptyState>
    )

  const first = plan.rows[0]!
  const last = plan.rows.at(-1)!
  const now = plan.rows[plan.current]
  const summary =
    now === undefined
      ? plan.phase === 'after'
        ? 'Semestr zakończony'
        : `Zajęcia zaczynają się ${dayLabel(course.startsOn ?? first.start)}`
      : now.type === 'week'
        ? `Tydzień ${now.n} z ${plan.weeks}`
        : 'Teraz przerwa'

  return (
    <section
      ref={rootRef}
      aria-labelledby="blask-plan-title"
      className="blask-plan-root grid gap-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2
            id="blask-plan-title"
            className="blask-display text-[clamp(1.5rem,2.4vw,2rem)] leading-tight tracking-[-0.02em]"
          >
            Harmonogram
          </h2>
          <p className="mt-1 text-blask-graphite">
            <span className="font-semibold text-blask-ink">{summary}</span>
            <span className="blask-num">
              , {rangeLabel(course.startsOn ?? first.start, course.endsOn ?? last.end)}
            </span>
          </p>
          {!plan.fromTerm && (
            <p className="mt-1 text-sm text-blask-graphite">
              {course.canEdit
                ? 'Bez dat semestru tygodnie liczą się od pierwszego spotkania. Daty i przerwy ustawisz w Szczegółach kursu.'
                : 'Tygodnie liczą się od pierwszego spotkania.'}
            </p>
          )}
        </div>
        {plan.current >= 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const row = currentRow()
              if (row !== undefined) scrollTo(row, -window.innerHeight / 3)
            }}
          >
            <CalendarIcon />
            Pokaż ten tydzień
          </Button>
        )}
      </div>

      {lanes.length > 0 && (
        <ul className="blask-plan-legend__lanes text-sm" aria-label="Sekcje kursu">
          {lanes.map((section) => (
            <li key={section.id} style={laneStyle(hues.get(section.id))}>
              <span aria-hidden="true" className="blask-plan-legend__swatch" />
              <span className="font-medium">{section.title}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="blask-plan-wide blask-panel overflow-hidden">
        <PlanTable plan={plan} base={base} hues={hues} />
      </div>
      <div className="blask-plan-narrow">
        <WeekCards plan={plan} base={base} hues={hues} />
      </div>

      {plan.outside.length > 0 && (
        <section aria-labelledby="blask-plan-outside" className="blask-panel p-5 sm:p-6">
          <h3 id="blask-plan-outside" className="blask-panel-title">
            Poza semestrem
          </h3>
          <p className="mt-1 mb-3 text-sm text-blask-graphite">
            Te spotkania i terminy wypadają przed początkiem albo po końcu semestru.
          </p>
          <Entries entries={plan.outside} base={base} hues={hues} />
        </section>
      )}
    </section>
  )
}

function PlanTable({
  plan,
  base,
  hues,
}: {
  plan: CoursePlan
  base: string
  hues: Map<string, number>
}) {
  return (
    <table className="blask-plan">
      <caption className="sr-only">Harmonogram tygodni: daty, spotkania, terminy i przerwy</caption>
      <thead>
        <tr>
          <th scope="col" className="blask-plan-th blask-plan-th--week">
            Tydzień
          </th>
          <th scope="col" className="blask-plan-th">
            Spotkania i terminy
          </th>
        </tr>
      </thead>
      <tbody>
        {plan.rows.map((row, index) => {
          const current = index === plan.current
          const past =
            plan.phase === 'after' || (plan.current >= 0 && index < plan.current) || undefined
          if (row.type === 'break')
            return (
              <tr key={row.start} className="blask-plan-break" data-current={current || undefined}>
                <td className="blask-num">{rangeLabel(row.start, row.end)}</td>
                <td>
                  {row.label}
                  {current && <span className="blask-plan-week__now ml-3">Ten tydzień</span>}
                  {row.entries.length > 0 && (
                    <div className="mt-2 font-normal">
                      <Entries entries={row.entries} base={base} hues={hues} />
                    </div>
                  )}
                </td>
              </tr>
            )
          return (
            <tr
              key={row.start}
              data-current={current || undefined}
              data-past={past}
              className="blask-plan-row"
            >
              <th scope="row" className="blask-plan-week">
                <span className="blask-plan-week__n blask-num">{row.n}</span>
                <span className="blask-plan-week__date blask-num">
                  {rangeLabel(row.start, row.end)}
                </span>
                {current && <span className="blask-plan-week__now">Ten tydzień</span>}
              </th>
              <td className="blask-plan-cell">
                {row.breaks.map((item) => (
                  <p key={item.startsOn} className="blask-plan-merged__label">
                    {breakText(item)}
                  </p>
                ))}
                {row.entries.length > 0 ? (
                  <Entries entries={row.entries} base={base} hues={hues} />
                ) : (
                  <span className="text-blask-graphite">Bez spotkań i terminów</span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Phones: one card per week, breaks as a line between them. */
function WeekCards({
  plan,
  base,
  hues,
}: {
  plan: CoursePlan
  base: string
  hues: Map<string, number>
}) {
  return (
    <ol className="blask-plan-cards">
      {plan.rows.map((row, index) => {
        const current = index === plan.current
        if (row.type === 'break')
          return (
            <li key={row.start} data-current={current || undefined}>
              <p className="blask-plan-card__break">
                {row.label}, <span className="blask-num">{rangeLabel(row.start, row.end)}</span>
                {current && ' (teraz)'}
              </p>
              {row.entries.length > 0 && (
                <div className="blask-plan-card__body">
                  <Entries entries={row.entries} base={base} hues={hues} />
                </div>
              )}
            </li>
          )
        return (
          <li
            key={row.start}
            data-current={current || undefined}
            data-past={
              plan.phase === 'after' || (plan.current >= 0 && index < plan.current) || undefined
            }
            className="blask-plan-card"
          >
            <div className="blask-plan-card__body">
              <h3 className="blask-plan-card__title">
                <span className="blask-num">Tydzień {row.n}</span>
                <span className="blask-plan-card__date blask-num">
                  {rangeLabel(row.start, row.end)}
                </span>
                {current && <span className="blask-plan-week__now">Ten tydzień</span>}
              </h3>
              {row.breaks.map((item) => (
                <p key={item.startsOn} className="blask-plan-merged__label mt-2">
                  {breakText(item)}
                </p>
              ))}
              {row.entries.length > 0 ? (
                <div className="mt-3">
                  <Entries entries={row.entries} base={base} hues={hues} />
                </div>
              ) : (
                <p className="mt-2 text-sm text-blask-graphite">
                  Bez spotkań i terminów w tym tygodniu.
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
