import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Course, CourseBreak } from '../../api/course'
import { EmptyState } from '../../components/blask/States'
import { useScrollTo } from '../../lib/lenis'
import { CalendarIcon } from './courseIcons'
import { KIND_ICON } from './courseKinds'
import { dayLabel, isoDay, rangeLabel } from './courseDates'
import { CourseGate } from './CourseParts'
import { activityHref, useCourseOutlet } from './courseState'
import { coursePlan, planWhen, type CoursePlan, type PlanEntry } from './schedule'

/** `…/groups/:groupId/harmonogram`: the term week by week with its meetings, deadlines and breaks. */
export function HarmonogramPage() {
  const outlet = useCourseOutlet()
  return (
    <CourseGate outlet={outlet} label="Ładowanie harmonogramu…">
      {(course) => <Harmonogram course={course} base={outlet.base} />}
    </CourseGate>
  )
}

function breakText(item: CourseBreak) {
  return `${item.label || 'Przerwa'}: ${rangeLabel(item.startsOn, item.endsOn)}`
}

/** Meetings and deadlines of a week: the kind's icon, the title link, when, and the section. */
function Entries({
  entries,
  base,
  sections,
}: {
  entries: PlanEntry[]
  base: string
  sections: Map<string, string>
}) {
  return (
    <ul className="blask-plan-entries">
      {entries.map(({ activity, sectionId }) => {
        const Icon = KIND_ICON[activity.kind]
        return (
          <li key={activity.id} className="blask-plan-entry">
            <Icon className="blask-plan-entry__icon" />
            <span className="min-w-0">
              <Link to={activityHref(base, activity.id)} className="blask-mdl-link font-medium">
                {activity.title}
              </Link>
              <span className="blask-plan-entry__time">
                {planWhen(activity)}
                {sections.has(sectionId) && ` · ${sections.get(sectionId)}`}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Harmonogram in the page card, as a calm Moodle table of weeks: the number and dates, then the
 * week's meetings and deadlines; a week fully in a break is a grey row without a number, this
 * week is tinted and brought into view. Phones get one plain block per week.
 */
function Harmonogram({ course, base }: { course: Course; base: string }) {
  const rootRef = useRef<HTMLElement>(null)
  const scrollTo = useScrollTo()
  const [today] = useState(() => isoDay(new Date()))
  const plan = useMemo(() => coursePlan(course, today), [course, today])
  const sections = useMemo(
    () => new Map(course.sections.map((section) => [section.id, section.title])),
    [course.sections],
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
            ? 'Ustaw daty semestru i przerwy w Szczegółach kursu (Kurs, Tryb edycji) albo dodaj spotkania, a ułożą się tu w tygodnie.'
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
    <section ref={rootRef} aria-labelledby="blask-plan-title" className="blask-plan-root">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="blask-plan-title" className="blask-mdl-h2">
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
          <button
            type="button"
            className="blask-mdl-textbtn"
            onClick={() => {
              const row = currentRow()
              if (row !== undefined) scrollTo(row, -window.innerHeight / 3)
            }}
          >
            <CalendarIcon />
            Pokaż ten tydzień
          </button>
        )}
      </div>

      <div className="blask-plan-wide">
        <PlanTable plan={plan} base={base} sections={sections} />
      </div>
      <div className="blask-plan-narrow">
        <WeekCards plan={plan} base={base} sections={sections} />
      </div>

      {plan.outside.length > 0 && (
        <section aria-labelledby="blask-plan-outside" className="mt-2">
          <h3 id="blask-plan-outside" className="blask-mdl-h3">
            Poza semestrem
          </h3>
          <p className="mt-1 mb-3 text-sm text-blask-graphite">
            Te spotkania i terminy wypadają przed początkiem albo po końcu semestru.
          </p>
          <Entries entries={plan.outside} base={base} sections={sections} />
        </section>
      )}
    </section>
  )
}

function PlanTable({
  plan,
  base,
  sections,
}: {
  plan: CoursePlan
  base: string
  sections: Map<string, string>
}) {
  return (
    <table className="blask-plan">
      <caption className="sr-only">Harmonogram tygodni: daty, spotkania, terminy i przerwy</caption>
      <thead>
        <tr>
          <th scope="col" className="blask-plan-th--week">
            Tydzień
          </th>
          <th scope="col" className="blask-plan-th--date">
            Daty
          </th>
          <th scope="col">Spotkania i terminy</th>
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
                <td aria-label="Przerwa" />
                <td className="blask-num">{rangeLabel(row.start, row.end)}</td>
                <td>
                  <span className="blask-plan-break__label">{row.label}</span>
                  {current && <span className="blask-plan-now">Ten tydzień</span>}
                  {row.entries.length > 0 && (
                    <div className="mt-2">
                      <Entries entries={row.entries} base={base} sections={sections} />
                    </div>
                  )}
                </td>
              </tr>
            )
          return (
            <tr key={row.start} data-current={current || undefined} data-past={past}>
              <th scope="row" className="blask-num">
                {row.n}
              </th>
              <td className="blask-num whitespace-nowrap">
                {rangeLabel(row.start, row.end)}
                {current && <span className="blask-plan-now">Ten tydzień</span>}
              </td>
              <td>
                {row.breaks.map((item) => (
                  <p key={item.startsOn} className="blask-plan-break__label">
                    {breakText(item)}
                  </p>
                ))}
                {row.entries.length > 0 ? (
                  <Entries entries={row.entries} base={base} sections={sections} />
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

/** Phones: one plain block per week, breaks as a grey line between them. */
function WeekCards({
  plan,
  base,
  sections,
}: {
  plan: CoursePlan
  base: string
  sections: Map<string, string>
}) {
  return (
    <ol className="blask-plan-cards">
      {plan.rows.map((row, index) => {
        const current = index === plan.current
        if (row.type === 'break')
          return (
            <li
              key={row.start}
              data-current={current || undefined}
              className="blask-plan-card blask-plan-card--break"
            >
              <p className="blask-plan-break__label">
                {row.label}, <span className="blask-num">{rangeLabel(row.start, row.end)}</span>
                {current && <span className="blask-plan-now">Teraz</span>}
              </p>
              {row.entries.length > 0 && (
                <div className="mt-2">
                  <Entries entries={row.entries} base={base} sections={sections} />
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
            <h3 className="blask-plan-card__title">
              <span className="blask-num">Tydzień {row.n}</span>
              <span className="blask-plan-card__date blask-num">
                {rangeLabel(row.start, row.end)}
              </span>
              {current && <span className="blask-plan-now">Ten tydzień</span>}
            </h3>
            {row.breaks.map((item) => (
              <p key={item.startsOn} className="blask-plan-break__label mt-1">
                {breakText(item)}
              </p>
            ))}
            {row.entries.length > 0 ? (
              <div className="mt-2">
                <Entries entries={row.entries} base={base} sections={sections} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-blask-graphite">
                Bez spotkań i terminów w tym tygodniu.
              </p>
            )}
          </li>
        )
      })}
    </ol>
  )
}
