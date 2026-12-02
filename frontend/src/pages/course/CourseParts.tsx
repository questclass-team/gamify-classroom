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

const TILE = {
  xs: ['size-6 rounded-full', 'size-3'],
  sm: ['size-7 rounded-[9px]', 'size-3.5'],
  md: ['size-9 rounded-[11px]', 'size-4'],
} as const

/** The kind icon on a soft tile of the course tone (`--blask-tone`); the kind is said to readers. */
export function KindTile({ kind, size = 'md' }: { kind: ActivityKind; size?: keyof typeof TILE }) {
  const Icon = KIND_ICON[kind]
  const [box, icon] = TILE[size]
  return (
    <span className={`blask-kind-tile ${box}`}>
      <Icon className={icon} />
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
      <LoadingState label={label} className="grid gap-4">
        <Skeleton className="h-8 w-64 max-w-full" />
        <div className="blask-panel grid gap-3 p-6">
          <Skeleton className="h-6 w-56 max-w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
        <div className="blask-panel h-40" />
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
    <div className="blask-panel grid justify-items-start gap-3 p-6 sm:p-8">
      <span className="blask-kind-tile size-11 rounded-[13px]">
        <SearchXIcon className="size-5" />
      </span>
      <h2 className="blask-display text-[1.625rem] leading-tight tracking-[-0.02em]">{title}</h2>
      <div className="max-w-[56ch] text-blask-graphite">{children}</div>
      <LinkButton variant="primary" to={to} className="mt-1">
        {label}
      </LinkButton>
    </div>
  )
}

/** A titled card on the activity page (the lab's activity Panel). */
export function ActPanel({
  id,
  title,
  action,
  children,
}: {
  id: string
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="blask-panel">
      <div className="blask-panel-head flex-wrap gap-y-2">
        <h3 id={id} className="blask-act-panel__title">
          {title}
        </h3>
        {action}
      </div>
      <div className="blask-act-panel__body">{children}</div>
    </section>
  )
}
