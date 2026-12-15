import { useCallback } from 'react'
import { Outlet, useParams } from 'react-router'
import { fetchGroupRules } from '../../api/rules'
import { fetchMyGroups } from '../../api/student'
import { useApiData } from '../../api/useApiData'
import { ArchivedChip } from '../../components/blask/ArchivedChip'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { LinkButton } from '../../components/blask/Button'
import { Breadcrumbs, RouteTabs } from '../../components/blask/Navigation'
import { PageHeader } from '../../components/blask/PageHeader'
import { LoadingState, Skeleton } from '../../components/blask/States'
import { dateFormat } from '../../format'
import { CourseHeader } from '../course/CourseHeader'
import { useCourseData } from '../course/courseState'
import type { StudentGroupOutletContext } from './studentGroupContext'
import { StoryTeaser } from './StoryTeaser'
import { LoadError } from './StudentParts'

/** `/student/groups/:groupId`: remounts per group so no data leaks between groups. */
export function StudentGroupRoute() {
  const { groupId = '' } = useParams()
  return <StudentGroupLayout key={groupId} groupId={groupId} />
}

/**
 * A group of the student: the path back to Moje grupy, the course header (banner, name, teacher,
 * the group's story when the teacher wrote one) and the tabs Przegląd, Harmonogram, Mój stan,
 * Ranking, Sklep, Zasady and Oceny. The group comes from the student's own groups, so one the
 * student is not in shows "Nie znaleziono grupy" without asking the game service. The rules are
 * loaded once here for the story in the header and for Zasady.
 */
function StudentGroupLayout({ groupId }: { groupId: string }) {
  const { state, reload } = useApiData(fetchMyGroups)
  const group = state.status === 'ready' ? state.data.find((item) => item.id === groupId) : null
  const base = `/student/groups/${encodeURIComponent(groupId)}`
  const course = useCourseData(groupId, base)
  const loadRules = useCallback(
    (signal: AbortSignal) => fetchGroupRules(groupId, signal),
    [groupId],
  )
  const rules = useApiData(loadRules)
  const story = rules.state.status === 'ready' ? rules.state.data.story : null

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Moje grupy', to: '/student' },
          {
            label: state.status === 'ready' ? (group?.name ?? 'Nie znaleziono grupy') : 'Grupa',
          },
        ]}
      />

      {state.status === 'loading' && (
        <LoadingState label="Ładowanie grupy…">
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

      {state.status === 'ready' && group === undefined && (
        <div className="flex flex-col items-start gap-4">
          <PageHeader
            title="Nie znaleziono grupy"
            description="Ta grupa nie istnieje albo nie należysz do niej. Jeśli prowadzący dopiero ma Cię dodać, po dodaniu zobaczysz ją w Moich grupach."
          />
          <LinkButton variant="primary" to="/student">
            Wróć do Moich grup
          </LinkButton>
        </div>
      )}

      {group != null && (
        <>
          <CourseHeader
            title={group.name}
            description={`Prowadzi: ${group.teacherName}. W grupie od ${dateFormat.format(new Date(group.joinedAt))}.`}
            outlet={course}
            archived={group.archivedAt !== null}
            actions={group.archivedAt !== null ? <ArchivedChip /> : undefined}
            extra={
              story !== null ? <StoryTeaser story={story} rulesHref={`${base}/zasady`} /> : null
            }
          />
          {group.archivedAt !== null && (
            <BlaskNotice
              tone="info"
              announce={false}
              title={`Kurs zakończony: grupa zarchiwizowana ${dateFormat.format(new Date(group.archivedAt))}.`}
            >
              <p className="text-sm">
                Możesz przeglądać swój stan, ranking, zakupy i zasady, ale w tej grupie nic się już
                nie zmieni: nie zdobędziesz punktów ani nie kupisz bonusów.
              </p>
            </BlaskNotice>
          )}
          <RouteTabs
            label="Sekcje grupy"
            tabs={[
              { to: base, label: 'Przegląd', end: true },
              { to: `${base}/harmonogram`, label: 'Harmonogram' },
              { to: `${base}/stan`, label: 'Mój stan' },
              { to: `${base}/ranking`, label: 'Ranking' },
              { to: `${base}/sklep`, label: 'Sklep' },
              { to: `${base}/zasady`, label: 'Zasady' },
              { to: `${base}/oceny`, label: 'Oceny' },
            ]}
          />
          <Outlet
            context={
              {
                group,
                course,
                rules: { state: rules.state, reload: rules.reload },
              } satisfies StudentGroupOutletContext
            }
          />
        </>
      )}
    </div>
  )
}
