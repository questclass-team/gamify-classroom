import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react'
import { isNotAvailable } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import {
  createNote,
  deleteNote,
  updateNote,
  type Note,
  type NotePatch,
  type NoteRequest,
} from '../../api/kokpit'
import type { Role } from '../../api/types'
import type { LoadState } from '../../api/useApiData'
import { Button } from '../../components/blask/Button'
import { CheckIcon, PenIcon, PlusIcon, UndoIcon } from '../../components/blask/icons'
import { buttonClass } from '../../components/blask/buttonClass'
import { Skeleton } from '../../components/blask/States'
import { plural } from '../../format'
import { gsap } from '../../lib/gsap'
import { prefersReducedMotion } from '../../lib/useReducedMotion'
import { isoDay } from '../course/courseDates'
import { TrashIcon } from '../course/courseIcons'
import { dayHeading, groupBy } from './agenda'
import { ChevronLeftIcon, ChevronRightIcon } from './kokpitIcons'
import type { KokpitGroup } from './kokpitParts'
import { NoteEditor, NotePaper, NoteTag, PushPin } from './NotesParts'
import {
  byNoteOrder,
  noteCategory,
  noteLabel,
  noteRelative,
  noteRequest,
  type NoteCategory,
} from './noteRules'

type Tab = 'all' | NoteCategory

/** Rows the list shows before "Pokaż wszystkie". */
const LIST_PREVIEW = 4

const TABS: readonly [Tab, string][] = [
  ['all', 'Wszystkie'],
  ['kursy', 'Kursy'],
  ['osobiste', 'Osobiste'],
]

export interface NotesHandle {
  /** Creates a note pinned from elsewhere and flies it onto the stack from `from`. */
  pin: (request: NoteRequest, from: DOMRect | null) => Promise<void>
}

type Mode = { kind: 'view' } | { kind: 'new' } | { kind: 'edit'; note: Note }

interface Toast {
  text: string
  undo?: () => Promise<void>
}

/**
 * Notatki (ported from the lab): the pinned stack. The top note is pinned with a cobalt glass
 * push-pin over a small fan of the next ones; arrows, the counter and a swipe flip through them,
 * tabs filter them, and the list below shows all of them with a mini sticky time tag. Every change
 * goes to /me/notes; the page's copy is updated after the server agrees.
 */
export function Notes({
  ref,
  state,
  onRetry,
  onChange,
  groups,
  role,
  now,
  className = '',
}: {
  ref?: Ref<NotesHandle>
  state: LoadState<Note[]>
  onRetry: () => void
  onChange: (change: (notes: Note[]) => Note[]) => void
  groups: readonly KokpitGroup[]
  role: Role
  now: Date
  className?: string
}) {
  const notes = state.status === 'ready' ? state.data : []
  const [tab, setTab] = useState<Tab>('all')
  const [topId, setTopId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>({ kind: 'view' })
  const [saving, setSaving] = useState(false)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [announce, setAnnounce] = useState('')
  const [expanded, setExpanded] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const newRef = useRef<HTMLButtonElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const entrance = useRef<{ step: number } | { from: DOMRect } | null>(null)
  const drag = useRef<{ x: number; id: number; dx: number } | null>(null)
  const today = isoDay(now)

  const list = notes
    .filter((note) => tab === 'all' || noteCategory(note) === tab)
    .toSorted(byNoteOrder)
  const found = list.findIndex((note) => note.id === topId)
  const index = found < 0 ? 0 : found
  const top = list[index] ?? null
  const behind = [list[index + 1], list[index + 2]]
  const openCount = notes.filter((note) => !note.done).length

  const paper = () => stageRef.current?.querySelector<HTMLElement>('[data-note-top]') ?? null

  const put = (note: Note) =>
    onChange((current) =>
      current.some((item) => item.id === note.id)
        ? current.map((item) => (item.id === note.id ? note : item))
        : [...current, note],
    )

  const fail = (caught: unknown, what: string) => {
    setToast({ text: `${what} ${apiErrorMessage(caught)}` })
  }

  useImperativeHandle(ref, () => ({
    async pin(request, from) {
      try {
        const note = await createNote(request)
        put(note)
        setTab('all')
        setMode({ kind: 'view' })
        setTopId(note.id)
        entrance.current = from !== null ? { from } : null
        setAnnounce(`Przypięto do notatek: ${note.text}.`)
      } catch (caught) {
        fail(caught, 'Nie udało się przypiąć notatki.')
      }
    },
  }))

  // The new top note arrives: from the side after a flip, from the item after "Przypnij".
  useLayoutEffect(() => {
    const how = entrance.current
    entrance.current = null
    const el = paper()
    if (how === null || el === null || prefersReducedMotion()) return
    if ('step' in how) {
      gsap.fromTo(
        el,
        { xPercent: how.step * 22, rotation: how.step * 5, opacity: 0 },
        { xPercent: 0, x: 0, rotation: 0, opacity: 1, duration: 0.7, ease: 'expo.out' },
      )
      return
    }
    const box = el.getBoundingClientRect()
    const dx = how.from.left + how.from.width / 2 - (box.left + box.width / 2)
    const dy = how.from.top + how.from.height / 2 - (box.top + box.height / 2)
    gsap.fromTo(
      el,
      { x: dx, y: dy, scale: 0.3, rotation: -14, opacity: 0.2 },
      { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, duration: 1.1, ease: 'expo.out' },
    )
    const pinMark = stageRef.current?.querySelector('.blask-note-stage__pin')
    if (pinMark)
      gsap.fromTo(
        pinMark,
        { y: -18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, delay: 0.75, ease: 'back.out(2)' },
      )
  }, [top?.id])

  const go = (step: number) => {
    const target = list[index + step]
    if (target === undefined) return
    const el = paper()
    if (el === null || prefersReducedMotion()) {
      setTopId(target.id)
      return
    }
    gsap.to(el, {
      xPercent: -step * 26,
      rotation: -step * 7,
      opacity: 0,
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        entrance.current = { step }
        setTopId(target.id)
      },
    })
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || list.length < 2) return
    if ((event.target as HTMLElement).closest('a, button') !== null) return
    drag.current = { x: event.clientX, id: event.pointerId, dx: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const el = paper()
    if (d === null || d.id !== event.pointerId || el === null) return
    d.dx = event.clientX - d.x
    gsap.set(el, { x: d.dx, rotation: d.dx / 24 })
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    const el = paper()
    if (d === null || d.id !== event.pointerId || el === null) return
    const step = d.dx < -60 ? 1 : d.dx > 60 ? -1 : 0
    const target = list[index + step]
    if (step === 0 || target === undefined) {
      gsap.to(el, { x: 0, rotation: 0, duration: 0.5, ease: 'expo.out' })
      return
    }
    if (prefersReducedMotion()) {
      gsap.set(el, { x: 0, rotation: 0 })
      setTopId(target.id)
      return
    }
    gsap.to(el, {
      x: -step * 220,
      rotation: -step * 12,
      opacity: 0,
      duration: 0.24,
      ease: 'power2.in',
      onComplete: () => {
        entrance.current = { step }
        setTopId(target.id)
      },
    })
  }

  const showToast = (next: Toast) => {
    setToast(next)
    requestAnimationFrame(() => undoRef.current?.focus())
  }

  const patch = async (note: Note, change: NotePatch) => put(await updateNote(note.id, change))

  const toggleDone = async (note: Note) => {
    try {
      await patch(note, { done: !note.done })
    } catch (caught) {
      fail(caught, 'Nie udało się zapisać notatki.')
      return
    }
    if (note.done) {
      setToast(null)
      setAnnounce(`Przywrócono: ${note.text}.`)
      return
    }
    showToast({
      text: `Zrobione: ${note.text}`,
      undo: async () => {
        await patch(note, { done: false })
        setTopId(note.id)
      },
    })
  }

  const remove = async (note: Note) => {
    const next = list[index + 1] ?? list[index - 1] ?? null
    try {
      await deleteNote(note.id)
    } catch (caught) {
      fail(caught, 'Nie udało się usunąć notatki.')
      return
    }
    onChange((current) => current.filter((item) => item.id !== note.id))
    setTopId(next?.id ?? null)
    showToast({
      text: `Usunięto notatkę: ${note.text}`,
      // The server gives the note back under a new id; a done note is marked again.
      undo: async () => {
        let restored = await createNote(noteRequest(note))
        if (note.done) restored = await updateNote(restored.id, { done: true })
        put(restored)
        setTopId(restored.id)
      },
    })
  }

  const save = async (request: NoteRequest) => {
    const editing = mode.kind === 'edit' ? mode.note : null
    setSaving(true)
    setEditorError(null)
    try {
      const note =
        editing !== null ? await updateNote(editing.id, request) : await createNote(request)
      put(note)
      if (tab !== 'all' && noteCategory(note) !== tab) setTab('all')
      setTopId(note.id)
      setMode({ kind: 'view' })
      setToast(null)
      setAnnounce(editing !== null ? 'Zapisano notatkę.' : `Przypięto notatkę: ${note.text}.`)
      requestAnimationFrame(() =>
        sectionRef.current?.querySelector<HTMLElement>('[data-note-action="edit"]')?.focus(),
      )
    } catch (caught) {
      setEditorError(
        apiErrorMessage(caught, { 400: 'Sprawdź notatkę: kurs lub termin są niepoprawne.' }),
      )
    } finally {
      setSaving(false)
    }
  }

  const openEditor = (next: Mode) => {
    setToast(null)
    setEditorError(null)
    setMode(next)
  }

  const closeEditor = () => {
    setMode({ kind: 'view' })
    requestAnimationFrame(() => newRef.current?.focus())
  }

  const listHeading = (note: Note) => {
    if (note.done) return 'Zrobione'
    if (note.date === null) return 'Bez terminu'
    return dayHeading(note.date, today)
  }
  const sections = groupBy(expanded ? list : list.slice(0, LIST_PREVIEW), listHeading)
  const editing = mode.kind !== 'view'

  let body
  if (state.status === 'loading')
    body = (
      <div
        role="status"
        aria-label="Ładowanie notatek…"
        className="grid place-items-center gap-4 py-6"
      >
        <Skeleton className="aspect-square w-56 rounded-[4px]" />
        <Skeleton className="h-9 w-full rounded-full" />
      </div>
    )
  else if (state.status === 'error' && isNotAvailable(state.error))
    body = (
      <p className="py-4 text-sm text-blask-graphite">
        Notatki będą dostępne, gdy serwer zacznie je obsługiwać.
      </p>
    )
  else if (state.status === 'error')
    body = (
      <div className="flex flex-col items-start gap-2 py-4 text-sm">
        <p>Nie udało się wczytać notatek. {apiErrorMessage(state.error)}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </div>
    )
  else if (editing)
    body = (
      <div className="mt-1">
        <NoteEditor
          key={mode.kind === 'edit' ? mode.note.id : 'new'}
          initial={mode.kind === 'edit' ? mode.note : null}
          groups={groups}
          role={role}
          now={now}
          saving={saving}
          error={editorError}
          onSave={(request) => void save(request)}
          onCancel={closeEditor}
        />
      </div>
    )
  else
    body = (
      <>
        <div className="flex min-h-9 items-center justify-end gap-3">
          {list.length > 1 && (
            <div className="flex items-center gap-1">
              <span className="blask-num mr-1 text-sm text-blask-graphite" aria-hidden="true">
                {index + 1}/{list.length}
              </span>
              <button
                type="button"
                aria-label="Poprzednia notatka"
                disabled={index === 0}
                onClick={() => go(-1)}
                className="blask-icon-btn"
              >
                <ChevronLeftIcon className="size-[18px]" />
              </button>
              <button
                type="button"
                aria-label="Następna notatka"
                disabled={index >= list.length - 1}
                onClick={() => go(1)}
                className="blask-icon-btn"
              >
                <ChevronRightIcon className="size-[18px]" />
              </button>
            </div>
          )}
        </div>

        {top !== null ? (
          <div
            ref={stageRef}
            role="group"
            aria-roledescription="stos notatek"
            aria-label={`Notatka ${index + 1} z ${list.length}: ${noteLabel(top)}, ${noteRelative(top, now)}`}
            className="blask-note-stage mt-3"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {behind.map((note, i) => (
              <div
                key={i}
                aria-hidden="true"
                data-color={note?.color ?? (i === 0 ? 'peri' : 'rose')}
                className={`blask-note blask-note--behind blask-note--behind-${i + 1}`}
              />
            ))}
            <NotePaper key={top.id} note={top} role={role} now={now} top />
            <PushPin className="blask-note-stage__pin" />
          </div>
        ) : (
          <div className="mt-4 rounded-[14px] border border-dashed border-blask-peri px-5 py-7 text-center">
            <p className="font-semibold">
              {tab === 'all'
                ? 'Brak notatek.'
                : tab === 'kursy'
                  ? 'Brak notatek z kursów.'
                  : 'Brak osobistych notatek.'}
            </p>
            <p className="mt-1 text-sm text-blask-graphite">
              Dodaj nową albo przypnij termin z listy Najbliższe.
            </p>
          </div>
        )}

        {top !== null && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            <Button
              variant="quiet"
              size="sm"
              data-note-action="done"
              aria-pressed={top.done}
              onClick={() => void toggleDone(top)}
            >
              {top.done ? <UndoIcon className="size-4" /> : <CheckIcon className="size-4" />}
              {top.done ? 'Przywróć' : 'Zrobione'}
            </Button>
            <button
              type="button"
              data-note-action="edit"
              aria-label={`Edytuj notatkę: ${top.text}`}
              onClick={() => openEditor({ kind: 'edit', note: top })}
              className="blask-icon-btn"
            >
              <PenIcon className="size-4" />
            </button>
            <button
              type="button"
              aria-label={`Usuń notatkę: ${top.text}`}
              onClick={() => void remove(top)}
              className="blask-icon-btn hover:text-blask-raspberry!"
            >
              <TrashIcon className="size-4" />
            </button>
          </div>
        )}
      </>
    )

  return (
    <section
      ref={sectionRef}
      aria-labelledby="blask-notes-title"
      className={`blask-panel ${className}`}
    >
      <div className="blask-panel-head">
        <h2 id="blask-notes-title" className="blask-panel-title flex items-baseline gap-2">
          Notatki
          {state.status === 'ready' && (
            <span className="text-sm font-medium text-blask-graphite">
              {openCount === 0
                ? 'wszystko zrobione'
                : `${openCount} ${plural(openCount, 'otwarta', 'otwarte', 'otwartych')}`}
            </span>
          )}
        </h2>
        {state.status === 'ready' && (
          <button
            ref={newRef}
            type="button"
            aria-expanded={mode.kind === 'new'}
            onClick={() => (mode.kind === 'new' ? closeEditor() : openEditor({ kind: 'new' }))}
            className={buttonClass({ variant: 'quiet', size: 'sm' })}
          >
            <PlusIcon className="size-4" />
            Nowa notatka
          </button>
        )}
      </div>

      <div className="px-5 pt-3 pb-5">
        {body}

        <div aria-live="polite" className="empty:hidden">
          {toast !== null && !editing && (
            <div className="blask-pop mt-3 flex items-center justify-between gap-3 rounded-[12px] bg-blask-mist py-1.5 pr-1.5 pl-3.5 text-sm shadow-[inset_0_0_0_1px_var(--color-blask-haze)]">
              <span className="min-w-0">{toast.text}</span>
              {toast.undo !== undefined && (
                <button
                  ref={undoRef}
                  type="button"
                  className={buttonClass({
                    variant: 'quiet',
                    size: 'sm',
                    className: 'flex-none bg-blask-white',
                  })}
                  onClick={() => {
                    const undo = toast.undo!
                    setToast(null)
                    undo().then(
                      () =>
                        requestAnimationFrame(() =>
                          sectionRef.current
                            ?.querySelector<HTMLElement>('[data-note-action="done"]')
                            ?.focus(),
                        ),
                      (caught: unknown) => fail(caught, 'Nie udało się cofnąć.'),
                    )
                  }}
                >
                  <UndoIcon className="size-3.5" />
                  Cofnij
                </button>
              )}
            </div>
          )}
        </div>
        <p aria-live="polite" className="sr-only">
          {announce}
        </p>

        {state.status === 'ready' && !editing && (
          <>
            <div
              role="radiogroup"
              aria-label="Rodzaj notatek"
              className="blask-seg mt-5 flex w-full"
            >
              {TABS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={tab === value}
                  onClick={() => setTab(value)}
                  className="flex-1"
                >
                  {label}
                </button>
              ))}
            </div>
            {sections.length > 0 && (
              <div className="mt-2">
                {sections.map(([heading, rows]) => (
                  <div key={heading}>
                    <h3 className="mt-3 text-[0.8125rem] font-semibold text-blask-graphite">
                      {heading}
                    </h3>
                    <ul>
                      {rows.map((note) => (
                        <li key={note.id}>
                          <button
                            type="button"
                            aria-current={note.id === top?.id || undefined}
                            onClick={() => {
                              if (note.id === top?.id) return
                              entrance.current = { step: list.indexOf(note) > index ? 1 : -1 }
                              setTopId(note.id)
                            }}
                            className="blask-note-row"
                          >
                            <NoteTag note={note} today={today} />
                            <span className="min-w-0">
                              <span
                                className={`block leading-snug font-medium ${note.done ? 'text-blask-graphite line-through decoration-blask-lavender' : ''}`}
                              >
                                {note.text}
                              </span>
                              <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-[0.8125rem] text-blask-graphite">
                                <span className="truncate">{noteLabel(note)}</span>
                                <span aria-hidden="true" className="text-blask-lavender">
                                  /
                                </span>
                                <span className="blask-num">{noteRelative(note, now)}</span>
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {list.length > LIST_PREVIEW && (
              <Button
                variant="quiet"
                size="sm"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
                className="mt-3 w-full"
              >
                {expanded ? 'Pokaż mniej' : `Pokaż wszystkie (${list.length})`}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
