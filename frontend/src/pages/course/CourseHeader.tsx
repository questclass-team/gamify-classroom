import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/blask/Button'
import { groupTone } from '../../components/blask/groupTone'
import { useShell } from '../../layout/shellContext'
import { BannerPicker } from './banner/BannerPicker'
import { CourseBanner } from './banner/CourseBanner'
import { CalendarIcon, ImageIcon } from './courseIcons'
import { meetingWhen, rangeLabel } from './courseDates'
import { activityHref, type CourseOutlet } from './courseState'
import { upcomingMeetings } from './schedule'

/** Descriptions longer than this start folded to a few lines with "Pokaż więcej". */
const ABOUT_FOLD = 320

/**
 * The course header of every group tab (ported from the lab's CourseHeader): the banner as a
 * thumbnail (a slim strip on phones), the group name as the page's h1 with the course code and
 * one line about the group, the course description, then `extra` (the student's group story), and
 * for the teacher "Zmień baner" (not on an archived group, which is read-only). `actions` sit
 * beside the title: the teacher's group menu or the Zarchiwizowana chip. On the right the next
 * meeting, or the term when nothing is planned. The banner falls back to the group's generated
 * cover (also while the course loads).
 */
export function CourseHeader({
  title,
  description,
  outlet,
  actions,
  extra,
  archived = false,
}: {
  title: string
  description: ReactNode
  outlet: CourseOutlet
  actions?: ReactNode
  extra?: ReactNode
  archived?: boolean
}) {
  const { notify } = useShell()
  const [picker, setPicker] = useState({ open: false, key: 0 })
  const [expanded, setExpanded] = useState(false)
  const [now] = useState(() => new Date())
  const { groupId, base } = outlet
  const course = outlet.state.status === 'ready' ? outlet.state.data : null
  const banner = course?.banner ?? null
  const next = course === null ? undefined : upcomingMeetings(course, now, 1)[0]
  const term =
    course?.startsOn != null && course.endsOn !== null
      ? rangeLabel(course.startsOn, course.endsOn)
      : null
  const about = course?.about ?? ''
  const folded = about.length > ABOUT_FOLD && !expanded

  return (
    <header
      className="blask-panel blask-course-head"
      style={{ '--blask-tone': groupTone(groupId).mid } as CSSProperties}
    >
      <div className="grid gap-x-10 gap-y-4 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)]">
        <div className="min-w-0">
          <div className="blask-course-band relative mb-4 overflow-hidden rounded-[14px] sm:hidden">
            <CourseBanner
              banner={banner}
              seed={groupId}
              aspect={6}
              className="h-[3.75rem] w-full"
            />
          </div>
          <div className="flex min-w-0 items-start gap-5">
            <div className="blask-course-band relative flex-none overflow-hidden rounded-[14px] max-sm:hidden">
              <CourseBanner
                banner={banner}
                seed={groupId}
                aspect={1.55}
                className="h-[5rem] w-[7.75rem] xl:h-[5.5rem] xl:w-[8.5rem]"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="blask-page-title text-pretty">{title}</h1>
                {actions}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                {course !== null && course.code !== '' && (
                  <span className="blask-chip blask-chip-line blask-num min-h-6 px-2 text-xs font-medium">
                    <span className="sr-only">Kod kursu: </span>
                    {course.code}
                  </span>
                )}
                <span className="text-blask-graphite">{description}</span>
              </div>
            </div>
          </div>
          {about !== '' && (
            <div className="mt-3 max-w-[96ch]">
              <p
                id={`${groupId}-about`}
                className={`text-[0.9375rem] leading-relaxed whitespace-pre-line text-blask-graphite ${folded ? 'line-clamp-3' : ''}`}
              >
                {about}
              </p>
              {about.length > ABOUT_FOLD && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`${groupId}-about`}
                  onClick={() => setExpanded((value) => !value)}
                  className="blask-text-btn mt-1 text-sm"
                >
                  {expanded ? 'Pokaż mniej' : 'Pokaż więcej'}
                </button>
              )}
            </div>
          )}
          {extra}
          {course?.canEdit === true && !archived && (
            <div className="mt-3">
              <Button
                variant="quiet"
                size="sm"
                aria-haspopup="dialog"
                onClick={() => setPicker((current) => ({ open: true, key: current.key + 1 }))}
              >
                <ImageIcon />
                Zmień baner
              </Button>
              <BannerPicker
                key={picker.key}
                open={picker.open}
                groupId={groupId}
                name={title}
                banner={banner}
                onClose={() => setPicker((current) => ({ ...current, open: false }))}
                onSaved={(saved) => {
                  outlet.update((current) => ({ ...current, banner: saved }))
                  notify(saved === null ? 'Usunięto baner kursu.' : 'Zapisano baner kursu.')
                }}
              />
            </div>
          )}
        </div>

        {(next !== undefined || term !== null) && (
          <aside
            aria-label="Najbliższe w kursie"
            className="grid content-start gap-3 text-sm xl:border-l xl:border-[var(--blask-divider)] xl:pl-8"
          >
            {next !== undefined && (
              <p className="flex items-start gap-2.5">
                <CalendarIcon className="mt-0.5 size-4 text-blask-cobalt" />
                <span className="min-w-0">
                  <span className="text-blask-graphite">Najbliższe spotkanie</span>
                  <br />
                  <Link
                    to={activityHref(base, next.activity.id)}
                    className="font-semibold text-blask-ink underline decoration-blask-peri underline-offset-4 hover:decoration-blask-cobalt"
                  >
                    {next.activity.title}
                  </Link>
                  {', '}
                  <span className="blask-num whitespace-nowrap">
                    {meetingWhen(next.activity.startsAt!, next.activity.endsAt)}
                  </span>
                </span>
              </p>
            )}
            {term !== null && (
              <p className="text-blask-graphite">
                Semestr: <span className="blask-num text-blask-ink">{term}</span>
              </p>
            )}
          </aside>
        )}
      </div>
    </header>
  )
}
