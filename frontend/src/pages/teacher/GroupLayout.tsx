import { useCallback } from 'react'
import { Outlet, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import { fetchGroup } from '../../api/groups'
import { useApiData } from '../../api/useApiData'
import { ArchivedChip } from '../../components/blask/ArchivedChip'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../components/blask/Button'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import { dateFormat } from '../../format'
import { useCourseData } from '../course/courseState'
import { MoodleFrame, type MoodleTab } from '../course/moodle/MoodleFrame'
import { MoodleCrumbs } from '../course/moodle/MoodleParts'
import { GroupActions } from './GroupActions'
import type { GroupOutletContext } from './groupContext'

/** `/teacher/groups/:groupId`: remounts per group so no data leaks between groups. */
export function GroupLayoutRoute() {
  const { groupId = '' } = useParams()
  return <GroupLayout key={groupId} groupId={groupId} />
}

function GroupLayout({ groupId }: { groupId: string }) {
  const load = useCallback((signal: AbortSignal) => fetchGroup(groupId, signal), [groupId])
  const { state, reload, update } = useApiData(load)
  const base = `/teacher/groups/${encodeURIComponent(groupId)}`
  const course = useCourseData(groupId, base)

  if (state.status === 'ready')
    return (
      <MoodleFrame
        outlet={course}
        groupName={state.data.name}
        home={{ label: 'Moje grupy', to: '/teacher' }}
        tabs={TABS}
        titleActions={
          state.data.archivedAt === null ? (
            <GroupActions
              group={state.data}
              onSaved={(saved) => update(() => saved)}
              onArchivedElsewhere={reload}
            />
          ) : (
            <ArchivedChip />
          )
        }
        notice={
          state.data.archivedAt !== null ? (
            <BlaskNotice
              tone="info"
              announce={false}
              title={`Grupa zarchiwizowana ${dateFormat.format(new Date(state.data.archivedAt))}.`}
            >
              <p className="text-sm">
                Jest tylko do odczytu: możesz przeglądać kurs, studentów, salda, odznaki i zakupy,
                ale nie zmienisz kursu, nazwy, studentów, punktów ani rang i nie przyznasz nagród.
                Archiwizacji nie można cofnąć.
              </p>
            </BlaskNotice>
          ) : undefined
        }
      >
        <Outlet
          context={{ group: state.data, updateGroup: update, course } satisfies GroupOutletContext}
        />
      </MoodleFrame>
    )

  return (
    <div className="blask-mdl-solo">
      <div className="blask-mdl-page">
        <MoodleCrumbs items={[{ label: 'Moje grupy', to: '/teacher' }, { label: 'Grupa' }]} />
        {state.status === 'loading' ? (
          <LoadingState label="Ładowanie grupy…" className="mt-4 flex flex-col gap-4">
            <Skeleton className="h-10 w-72 max-w-full" />
            <Skeleton className="h-5 w-96 max-w-full" />
            <Skeleton className="mt-2 h-11 w-80 max-w-full" />
          </LoadingState>
        ) : state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            title="Nie znaleziono grupy"
            action={
              <LinkButton variant="primary" to="/teacher">
                Wróć do listy grup
              </LinkButton>
            }
          >
            <p>Mogła zostać usunięta albo prowadzi ją inna osoba.</p>
          </EmptyState>
        ) : (
          <BlaskNotice tone="error" title="Nie udało się wczytać grupy.">
            <p className="text-sm">{apiErrorMessage(state.error)}</p>
            <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
              Spróbuj ponownie
            </Button>
          </BlaskNotice>
        )}
      </div>
    </div>
  )
}

/** The group's tabs: Kurs first (Moodle's course page), then the game. */
const TABS: MoodleTab[] = [
  { path: '', label: 'Kurs' },
  { path: 'harmonogram', label: 'Harmonogram' },
  { path: 'studenci', label: 'Studenci', wide: true },
  { path: 'awards', label: 'Nagrody', wide: true },
  { path: 'config', label: 'Punkty i rangi', wide: true },
  { path: 'sklep', label: 'Sklep', wide: true },
  { path: 'oceny', label: 'Oceny', wide: true },
]
