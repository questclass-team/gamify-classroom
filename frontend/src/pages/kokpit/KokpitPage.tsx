import { useCallback, useEffect, useMemo, useRef } from 'react'
import { NOTE_COLORS, NOTE_TEXT_MAX_LENGTH, fetchNotes, type AgendaItem } from '../../api/kokpit'
import { useApiData } from '../../api/useApiData'
import { useAuth } from '../../auth/authContext'
import { seeded } from '../../components/blask/groupTone'
import { PageHeader } from '../../components/blask/PageHeader'
import { gsap, useGSAP } from '../../lib/gsap'
import { addDays, clock, fullDayLabel, itemDay, monthsCovering } from './agenda'
import { Calendar } from './Calendar'
import { GroupLinks } from './GroupLinks'
import { fetchKokpitGroups, useNow } from './kokpitParts'
import { Notes, type NotesHandle } from './Notes'
import { Upcoming } from './Upcoming'
import { useAgenda } from './useAgenda'

/**
 * `/teacher/kokpit` and `/student/kokpit` (ported from the lab's Kokpit): what is ahead in all the
 * caller's groups (GET /me/agenda), the calendar with its full-screen view, personal notes
 * (/me/notes) and quick links to the groups. The columns follow the frame's width (kokpit.css).
 */
export function KokpitPage() {
  const { state: auth } = useAuth()
  const user = auth.status === 'authenticated' ? auth.user : null
  const role = user?.role === 'teacher' ? 'teacher' : 'student'
  const now = useNow()
  const rootRef = useRef<HTMLDivElement>(null)
  const notesRef = useRef<NotesHandle>(null)
  const agenda = useAgenda()
  const loadGroups = useCallback((signal: AbortSignal) => fetchKokpitGroups(role, signal), [role])
  const groups = useApiData(loadGroups)
  const notes = useApiData(fetchNotes)

  // Najbliższe reaches 30 days ahead: the months that span.
  const aheadKey = monthsCovering(now, addDays(now, 30)).join()
  const ahead = aheadKey.split(',')
  const { ensure } = agenda
  useEffect(() => {
    ensure(aheadKey.split(','))
  }, [ensure, aheadKey])

  const pinnedIds = useMemo(
    () =>
      new Set(
        notes.state.status === 'ready'
          ? notes.state.data.flatMap((note) => (note.activityId !== null ? [note.activityId] : []))
          : [],
      ),
    [notes.state],
  )

  const pin = (item: AgendaItem, row: HTMLElement) => {
    const from = (row.querySelector('p') ?? row).getBoundingClientRect()
    void notesRef.current?.pin(
      {
        text: item.title.slice(0, NOTE_TEXT_MAX_LENGTH),
        groupId: item.groupId,
        activityId: item.activityId,
        date: itemDay(item),
        time: clock(item.at),
        // Each group pins in its own paper colour.
        color: NOTE_COLORS[Math.floor(seeded(item.groupId)() * NOTE_COLORS.length)]!,
      },
      from,
    )
  }

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.blask-kokpit-grid section', {
          y: 16,
          opacity: 0,
          stagger: 0.08,
          duration: 1,
          ease: 'expo.out',
          clearProps: 'transform,opacity',
        })
      })
    },
    { scope: rootRef },
  )

  const firstName = user?.displayName.split(' ')[0] ?? ''
  const groupList = groups.state.status === 'ready' ? groups.state.data : []

  return (
    <div ref={rootRef} className="flex flex-col gap-6">
      <PageHeader
        title={`${now.getHours() >= 18 ? 'Dobry wieczór' : 'Dzień dobry'}, ${firstName}`}
        description={`${fullDayLabel(now)} ${now.getFullYear()}`}
      />
      <div className="blask-kokpit-frame">
        <div className="blask-kokpit-grid">
          <div className="blask-kokpit-main">
            <Upcoming
              items={agenda.items}
              status={agenda.status(ahead)}
              onRetry={() => ensure(ahead)}
              now={now}
              role={role}
              pinnedIds={pinnedIds}
              onPin={pin}
            />
            <div className="blask-kokpit-cal min-w-0">
              <Calendar
                items={agenda.items}
                notes={notes.state.status === 'ready' ? notes.state.data : []}
                groups={groupList}
                role={role}
                now={now}
                ensure={ensure}
                status={agenda.status}
              />
            </div>
          </div>
          <div className="blask-kokpit-side">
            <Notes
              ref={notesRef}
              state={notes.state}
              onRetry={notes.reload}
              onChange={notes.update}
              groups={groupList}
              role={role}
              now={now}
              className="blask-kokpit-notes"
            />
            <div className="blask-kokpit-groups min-w-0">
              <GroupLinks state={groups.state} onRetry={groups.reload} role={role} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
