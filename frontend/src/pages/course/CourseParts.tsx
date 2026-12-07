import type { ReactNode } from 'react'
import { isNotAvailable } from '../../api/client'
import type { ActivityKind, Course } from '../../api/course'
import { apiErrorMessage } from '../../api/errorMessage'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button, LinkButton } from '../../components/blask/Button'
import { EmptyState, LoadingState, Skeleton } from '../../components/blask/States'
import { SearchXIcon } from './courseIcons'
import { KIND_ICON, KIND_LABEL } from './courseKinds'
import type { CourseOutlet } from './courseState'
import { MoodleTitle } from './moodle/MoodleParts'

/** Moodle's outline kind icon (activity rows, titles); the kind is said to readers. */
export function KindIcon({ kind, className = '' }: { kind: ActivityKind; className?: string }) {
  const Icon = KIND_ICON[kind]
  return (
    <span className={`blask-mdl-kind ${className}`}>
      <Icon className="size-full" />
      <span className="sr-only">{KIND_LABEL[kind]}: </span>
    </span>
  )
}

/** A course tab's body once the course is there; its own loading and error states before. */
export function CourseGate({
  outlet,
  label,
  children,
}: {
  outlet: CourseOutlet
  /** "Ładowanie przeglądu…" */
  label: string
  children: (course: Course) => ReactNode
}) {
  const { state, reload } = outlet
  if (state.status === 'loading')
    return (
      <LoadingState label={label} className="grid gap-4 py-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-6 w-56 max-w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-3/4" />
      </LoadingState>
    )
  if (state.status === 'error' && isNotAvailable(state.error))
    return (
      <EmptyState title="Kurs nie jest jeszcze dostępny">
        <p>
          Strona kursu pojawi się, gdy serwer zacznie ją obsługiwać. Pozostałe zakładki grupy
          działają jak dotąd.
        </p>
      </EmptyState>
    )
  if (state.status === 'error')
    return (
      <BlaskNotice tone="error" title="Nie udało się wczytać kursu.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  return children(state.data)
}

/** Something of the course that is not there (any more): said kindly, with a way back. */
export function Missing({
  title,
  children,
  to,
  label,
}: {
  title: string
  children: ReactNode
  to: string
  label: string
}) {
  return (
    <div className="grid justify-items-start gap-3">
      <MoodleTitle icon={<SearchXIcon className="size-full" />}>{title}</MoodleTitle>
      <div className="max-w-[56ch] text-blask-graphite">{children}</div>
      <LinkButton variant="primary" to={to} className="mt-1">
        {label}
      </LinkButton>
    </div>
  )
}
