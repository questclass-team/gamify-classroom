import { Outlet, useParams } from 'react-router'
import { fetchMyGroups } from '../../api/student'
import { useApiData } from '../../api/useApiData'
import { ArchivedChip } from '../../components/blask/ArchivedChip'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { LinkButton } from '../../components/blask/Button'
import { LoadingState, Skeleton } from '../../components/blask/States'
import { dateFormat } from '../../format'
import { useCourseData } from '../course/courseState'
import { MoodleFrame, type MoodleTab } from '../course/moodle/MoodleFrame'
import { MoodleCrumbs, MoodleTitle } from '../course/moodle/MoodleParts'
import type { StudentGroupOutletContext } from './studentGroupContext'
import { LoadError } from './StudentParts'

/** `/student/groups/:groupId`: remounts per group so no data leaks between groups. */
export function StudentGroupRoute() {
  const { groupId = '' } = useParams()
  return <StudentGroupLayout key={groupId} groupId={groupId} />
}

/**
 * A group of the student in the Moodle frame (course index, page card with Moje grupy / group,
 * the tabs Kurs, Harmonogram, Mój stan, Ranking, Sklep, Zasady and Oceny, blocks). The group
 * comes from the student's own groups, so one the student is not in shows "Nie znaleziono grupy"
 * without asking the game service.
 */
function StudentGroupLayout({ groupId }: { groupId: string }) {
  const { state, reload } = useApiData(fetchMyGroups)
  const group = state.status === 'ready' ? state.data.find((item) => item.id === groupId) : null
  const base = `/student/groups/${encodeURIComponent(groupId)}`
  const course = useCourseData(groupId, base)

  if (group != null)
    return (
      <MoodleFrame
        outlet={course}
        groupName={group.name}
        home={{ label: 'Moje grupy', to: '/student' }}
        tabs={TABS}
        titleActions={group.archivedAt !== null ? <ArchivedChip /> : undefined}
        notice={
          group.archivedAt !== null ? (
            <BlaskNotice
              tone="info"
              announce={false}
              title={`Kurs zakończony: grupa zarchiwizowana ${dateFormat.format(new Date(group.archivedAt))}.`}
            >
              <p className="text-sm">
                Możesz przeglądać kurs, swój stan, ranking, zakupy i zasady, ale w tej grupie nic
                się już nie zmieni: nie oddasz prac, nie zdobędziesz punktów ani nie kupisz bonusów.
              </p>
            </BlaskNotice>
          ) : undefined
        }
      >
        <Outlet context={{ group, course } satisfies StudentGroupOutletContext} />
      </MoodleFrame>
    )

  return (
    <div className="blask-mdl-solo">
      <div className="blask-mdl-page">
        <MoodleCrumbs
          items={[
            { label: 'Moje grupy', to: '/student' },
            { label: state.status === 'ready' ? 'Nie znaleziono grupy' : 'Grupa' },
          ]}
        />
        {state.status === 'loading' && (
          <LoadingState label="Ładowanie grupy…" className="mt-4 flex flex-col gap-3">
            <Skeleton className="h-10 w-2/3 max-w-xl" />
            <Skeleton className="h-4 w-64" />
          </LoadingState>
        )}
        {state.status === 'error' && (
          <>
            <h1 className="sr-only">Grupa</h1>
            <LoadError title="Nie udało się wczytać grupy." error={state.error} onRetry={reload} />
          </>
        )}
        {state.status === 'ready' && (
          <div className="mt-2 flex flex-col items-start gap-4">
            <MoodleTitle>Nie znaleziono grupy</MoodleTitle>
            <p className="max-w-[60ch] text-blask-graphite">
              Ta grupa nie istnieje albo nie należysz do niej. Jeśli prowadzący dopiero ma Cię
              dodać, po dodaniu zobaczysz ją w Moich grupach.
            </p>
            <LinkButton variant="primary" to="/student">
              Wróć do Moich grup
            </LinkButton>
          </div>
        )}
      </div>
    </div>
  )
}

/** The group's tabs: Kurs first (Moodle's course page), then the game. */
const TABS: MoodleTab[] = [
  { path: '', label: 'Kurs' },
  { path: 'harmonogram', label: 'Harmonogram' },
  { path: 'stan', label: 'Mój stan', wide: true },
  { path: 'ranking', label: 'Ranking', wide: true },
  { path: 'sklep', label: 'Sklep', wide: true },
  { path: 'zasady', label: 'Zasady', wide: true },
  { path: 'oceny', label: 'Oceny', wide: true },
]
