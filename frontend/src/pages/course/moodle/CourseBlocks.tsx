import { useState } from 'react'
import { Link } from 'react-router'
import type { Course } from '../../../api/course'
import { meetingWhen } from '../courseDates'
import { KIND_ICON } from '../courseKinds'
import { activityHref } from '../courseState'
import { planWhen, upcomingDates, upcomingMeetings } from '../schedule'

/**
 * The blocks of Moodle's right drawer: Nadchodzące terminy (the next meetings and deadlines,
 * with the next meeting added when it falls after them) and Najnowsze ogłoszenia (the latest
 * three, opening Ogłoszenia).
 */
export function CourseBlocks({ course, base }: { course: Course; base: string }) {
  const [now] = useState(() => new Date())
  const dates = upcomingDates(course, now, 5)
  const next = upcomingMeetings(course, now, 1)[0]
  const nextListed =
    next === undefined || dates.some(({ activity }) => activity.id === next.activity.id)
  const news = course.announcements.slice(0, 3)

  return (
    <div className="grid gap-4">
      <section aria-labelledby="blask-mdl-block-dates" className="blask-mdl-block">
        <h2 id="blask-mdl-block-dates" className="blask-mdl-block__title">
          Nadchodzące terminy
        </h2>
        {dates.length === 0 && nextListed ? (
          <p className="text-blask-graphite">Brak nadchodzących spotkań i terminów.</p>
        ) : (
          <ul className="blask-mdl-block__list">
            {[...dates, ...(nextListed ? [] : [next])].map(({ activity }) => {
              const Icon = KIND_ICON[activity.kind]
              return (
                <li key={activity.id} className="blask-mdl-event">
                  <Icon className="blask-mdl-event__icon" />
                  <span className="min-w-0">
                    <Link to={activityHref(base, activity.id)} className="blask-mdl-link">
                      {activity.title}
                    </Link>
                    <span className="blask-mdl-event__when">{planWhen(activity)}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <p className="blask-mdl-block__footer">
          <Link to={`${base}/harmonogram`} className="blask-mdl-link">
            Przejdź do harmonogramu…
          </Link>
        </p>
      </section>

      <section aria-labelledby="blask-mdl-block-news" className="blask-mdl-block">
        <h2 id="blask-mdl-block-news" className="blask-mdl-block__title">
          Najnowsze ogłoszenia
        </h2>
        {news.length === 0 ? (
          <p className="text-blask-graphite">(Nie zamieszczono jeszcze żadnych ogłoszeń.)</p>
        ) : (
          <ul className="blask-mdl-block__list">
            {news.map((item) => (
              <li key={item.id} className="blask-mdl-news">
                <span className="blask-mdl-news__meta">
                  {meetingWhen(item.createdAt, null)}, {item.authorName}
                </span>
                <Link
                  to={`${base}/ogloszenia#ogloszenie-${item.id}`}
                  className="blask-mdl-link font-medium"
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="blask-mdl-block__footer">
          <Link to={`${base}/ogloszenia`} className="blask-mdl-link">
            {course.canEdit ? 'Dodaj lub zobacz ogłoszenia…' : 'Wszystkie ogłoszenia…'}
          </Link>
        </p>
      </section>
    </div>
  )
}
