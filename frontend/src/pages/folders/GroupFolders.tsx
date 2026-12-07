import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, isNotAvailable } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import {
  FOLDER_COLORS,
  FOLDERS_MAX,
  createFolder,
  deleteFolder,
  fetchFolders,
  putGroupInFolder,
  removeGroupFromFolder,
  updateFolder,
  type Folder,
  type FolderColor,
  type FolderPatch,
} from '../../api/kokpit'
import { useApiData } from '../../api/useApiData'
import { BlaskNotice } from '../../components/blask/BlaskNotice'
import { Button } from '../../components/blask/Button'
import { CloseIcon, UndoIcon } from '../../components/blask/icons'
import { Skeleton } from '../../components/blask/States'
import { plural } from '../../format'
import { Flip, gsap } from '../../lib/gsap'
import { prefersReducedMotion } from '../../lib/useReducedMotion'
import { GripIcon } from '../course/courseIcons'
import { FolderIcon, LayoutGridIcon } from '../kokpit/kokpitIcons'
import { FolderArt, type FolderGroup } from './FolderArt'
import {
  FolderBreadcrumb,
  FolderCard,
  FolderMenu,
  FolderNameInput,
  GroupFolderMenu,
  NewFolderForm,
  NewFolderTile,
  type DropState,
} from './FolderParts'
import { folderCount, folderIndex, freeColor, restorableGroups, withGroupIn } from './folders'
import { DROP_NEW, DROP_ROOT, useFolderDrag, type DropRequest } from './useFolderDrag'

type View = 'cards' | 'folders'

/** The lab's card grid: as many ~19rem columns as fit. */
const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.75rem),1fr))] gap-5'

interface ChangeOptions {
  /** Flip by scaling (a paper grows into a card, a folder into the heading's folder). */
  scale?: boolean
  /** A flip id left out of the recorded layout (a dropped group already flew in). */
  exclude?: string
  /** Selector focused once the change is on screen. */
  focus?: string
  /** Folder id that takes a group in with a small squash of its front. */
  bounce?: string
}

interface Toast {
  id: number
  text: string
  undo?: () => void
}

const folderButton = (id: string) => `[data-drop-folder="${id}"] .blask-folder-open`

function readView(key: string): View {
  try {
    return localStorage.getItem(key) === 'folders' ? 'folders' : 'cards'
  } catch {
    return 'cards'
  }
}

/**
 * Moje grupy as cards or in the user's own folders (ported from the lab's Kursy, Foldery view;
 * folders live in /me/folders). Each card gets a folder menu ("Przenieś do folderu", the
 * keyboard path); in the folder view a card is dragged onto a folder by the grip on its cover.
 * Changes show at once and roll back with a message when the server refuses them.
 */
export function GroupFolders<G extends FolderGroup>({
  groups,
  renderCard,
  viewKey,
}: {
  groups: readonly G[]
  /** The group's card (an element without its list item). */
  renderCard: (group: G) => ReactNode
  /** Where the view choice is remembered (localStorage). */
  viewKey: string
}) {
  const [view, setView] = useState<View>(() => readView(viewKey))
  const { state, reload, update } = useApiData(fetchFolders)
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState<{ group?: G } | null>(null)
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [announce, setAnnounce] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const flipState = useRef<Flip.FlipState | null>(null)
  const flipOptions = useRef<ChangeOptions>({})
  const pendingFocus = useRef<string | null>(null)
  const pendingBounce = useRef<{ id: string; delay: number } | null>(null)

  const folders = state.status === 'ready' ? state.data : null
  // An undo runs later than the render it was made in: it reads the folders as they are then.
  const latestFolders = useRef(folders)
  useLayoutEffect(() => {
    latestFolders.current = folders
  })
  const folderOf = folderIndex(folders ?? [])
  const byId = new Map(groups.map((group) => [group.id, group]))
  const papersOf = (folder: Folder) =>
    folder.groupIds.flatMap((id) => {
      const group = byId.get(id)
      return group === undefined ? [] : [group]
    })
  const folderMode = view === 'folders'
  const openFolder = folderMode ? (folders?.find((folder) => folder.id === openId) ?? null) : null
  const loose = groups.filter((group) => !folderOf.has(group.id))

  useEffect(() => {
    try {
      localStorage.setItem(viewKey, view)
    } catch {
      // Storage can be blocked (private mode); the choice then lasts for this visit only.
    }
  }, [view, viewKey])

  useEffect(() => {
    if (toast === null) return
    const timer = window.setTimeout(() => setToast(null), 8000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const flipKey = [
    view,
    openFolder?.id ?? '',
    (folders ?? []).map((folder) => `${folder.id}:${folder.groupIds.join('.')}`).join('|'),
    creating !== null ? 'form' : '',
  ].join('/')

  /** Records the layout, then applies the change for Flip to animate. */
  const change = (apply: () => void, options: ChangeOptions = {}) => {
    const root = rootRef.current
    pendingFocus.current = options.focus ?? null
    pendingBounce.current =
      options.bounce !== undefined
        ? { id: options.bounce, delay: options.exclude !== undefined ? 0 : 380 }
        : null
    if (root !== null && !prefersReducedMotion()) {
      flipOptions.current = options
      flipState.current = Flip.getState(
        [...root.querySelectorAll<HTMLElement>('[data-flip-id]')].filter(
          (el) => el.dataset.flipId !== options.exclude,
        ),
      )
    }
    apply()
  }

  // Focus follows the change (the opened folder's heading, the folder a group went into…).
  useLayoutEffect(() => {
    const selector = pendingFocus.current
    if (selector === null) return
    const target = rootRef.current?.querySelector<HTMLElement>(selector)
    if (target === null || target === undefined) return
    pendingFocus.current = null
    target.focus()
  })

  useLayoutEffect(() => {
    const bounce = pendingBounce.current
    pendingBounce.current = null
    if (bounce !== null && !prefersReducedMotion()) {
      const cell = rootRef.current?.querySelector(`[data-drop-folder="${bounce.id}"]`)
      cell
        ?.querySelector('.blask-folder-art__front')
        ?.animate(
          [{ scale: '1.05 0.86' }, { scale: '0.98 1.03', offset: 0.45 }, { scale: '1 1' }],
          {
            duration: 700,
            delay: bounce.delay,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          },
        )
    }
    const root = rootRef.current
    const recorded = flipState.current
    if (root === null || recorded === null) return
    flipState.current = null
    Flip.from(recorded, {
      targets: root.querySelectorAll('[data-flip-id]'),
      duration: flipOptions.current.scale === true ? 0.8 : 0.9,
      ease: 'expo.out',
      absolute: false,
      scale: flipOptions.current.scale ?? false,
      nested: true,
      onEnter: (elements) =>
        gsap.fromTo(
          elements,
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.04 },
        ),
    })
  }, [flipKey])

  /** A new toast replaces the last one (a fresh key replays its entrance). */
  const showToast = (text: string, undo?: () => void) =>
    setToast((current) => ({ id: (current?.id ?? 0) + 1, text, undo }))

  const failed = (caught: unknown, what: string) => showToast(`${what} ${apiErrorMessage(caught)}`)

  // ---- changes -------------------------------------------------------------------------------

  const moveGroup = (group: G, folderId: string | null, exclude?: string) => {
    if (folders === null) return
    const target = folders.find((folder) => folder.id === folderId)
    const fromId = folderOf.get(group.id)
    const from = folders.find((folder) => folder.id === fromId)
    if (folderId === null && from === undefined) return
    const before = folders
    // A move from the menu takes the group off screen in the folder views: focus follows it.
    const focus =
      !folderMode || exclude !== undefined
        ? undefined
        : openFolder !== null
          ? '#blask-folder-heading'
          : folderId !== null
            ? folderButton(folderId)
            : undefined
    change(
      () => {
        update((list) => withGroupIn(list, group.id, folderId))
        setAnnounce(
          target !== undefined
            ? `${group.name} jest teraz w folderze ${target.name}.`
            : `${group.name} wyjęta z folderu ${from?.name ?? ''}.`,
        )
      },
      {
        scale: true,
        exclude,
        focus,
        bounce: folderMode && openFolder === null && folderId !== null ? folderId : undefined,
      },
    )
    const request =
      folderId !== null
        ? putGroupInFolder(folderId, group.id)
        : removeGroupFromFolder(from!.id, group.id)
    request.catch((caught: unknown) => {
      update(() => before)
      failed(caught, `Nie udało się przenieść grupy ${group.name}.`)
    })
  }

  const dropGroup = async ({ group, target, ghost }: DropRequest) => {
    const reduce = prefersReducedMotion()
    const dropped = byId.get(group.id)
    if (dropped === undefined) return
    if (target === DROP_NEW) {
      if (!reduce)
        await gsap.to(ghost, { autoAlpha: 0, scale: 0.6, duration: 0.3, ease: 'power2.in' })
      change(() => {
        setCreating({ group: dropped })
        setCreateError(null)
        setRenamingId(null)
      })
      return
    }
    const folderId = target === DROP_ROOT ? null : target
    const cell = rootRef.current?.querySelector(`[data-drop-folder="${target}"]`)
    const mouth = cell?.querySelector('.blask-folder-art__mouth') ?? cell
    if (!reduce && mouth !== null && mouth !== undefined) {
      // The paper flies into the folder's mouth and is swallowed by the front.
      const to = mouth.getBoundingClientRect()
      const from = ghost.getBoundingClientRect()
      await gsap.to(ghost, {
        x: `+=${to.left + to.width / 2 - (from.left + from.width / 2)}`,
        y: `+=${to.top + to.height * (folderId !== null ? 0.32 : 0.5) - (from.top + from.height / 2)}`,
        scale: folderId !== null ? 0.28 : 0.5,
        autoAlpha: folderId !== null ? 1 : 0,
        duration: 0.5,
        ease: 'power3.in',
      })
    }
    moveGroup(dropped, folderId, group.id)
  }

  const canDrop = (group: FolderGroup, target: string) =>
    target === DROP_NEW ||
    (target === DROP_ROOT ? folderOf.has(group.id) : folderOf.get(group.id) !== target)
  const drag = useFolderDrag({ onDrop: dropGroup, canDrop })
  const dragged = drag.draggingId !== null ? byId.get(drag.draggingId) : undefined
  const dropState = (target: string): DropState => {
    if (dragged === undefined) return undefined
    if (drag.over === target) return 'over'
    return canDrop(dragged, target) ? 'ready' : undefined
  }

  const switchView = (next: View) =>
    change(
      () => {
        setView(next)
        setOpenId(null)
        setCreating(null)
        setRenamingId(null)
      },
      { scale: true },
    )

  const openFolderView = (folder: Folder) =>
    change(
      () => {
        setOpenId(folder.id)
        setCreating(null)
        setRenamingId(null)
      },
      { scale: true, focus: '#blask-folder-heading' },
    )

  const closeFolderView = () => {
    const id = openFolder?.id
    change(
      () => {
        setOpenId(null)
        setRenamingId(null)
      },
      { scale: true, focus: id !== undefined ? folderButton(id) : undefined },
    )
  }

  const addFolder = async (name: string, color: FolderColor) => {
    const group = creating?.group
    setCreateBusy(true)
    setCreateError(null)
    try {
      const folder = await createFolder({
        name,
        color,
        groupIds: group !== undefined ? [group.id] : [],
      })
      change(
        () => {
          update((list) =>
            folder.groupIds.reduce(
              (next, id) => withGroupIn(next, id, folder.id),
              [...list, folder],
            ),
          )
          setCreating(null)
          setAnnounce(
            `Utworzono folder ${name}${group !== undefined ? ` z grupą ${group.name}` : ''}.`,
          )
        },
        { scale: true, focus: folderButton(folder.id), bounce: folder.id },
      )
    } catch (caught) {
      setCreateError(
        caught instanceof ApiError && caught.status === 400
          ? (caught.problem?.errors?.Name?.[0] ?? 'Sprawdź nazwę i kolor folderu.')
          : apiErrorMessage(caught, {
              409: `Masz już ${FOLDERS_MAX} folderów: usuń któryś, aby dodać nowy.`,
            }),
      )
    } finally {
      setCreateBusy(false)
    }
  }

  /** Name or colour: shown at once, rolled back when the server refuses. */
  const patchFolder = (folder: Folder, patch: FolderPatch, what: string) => {
    const before = folders
    update((list) => list.map((item) => (item.id === folder.id ? { ...item, ...patch } : item)))
    updateFolder(folder.id, patch).catch((caught: unknown) => {
      if (before !== null) update(() => before)
      failed(caught, what)
    })
  }

  const renameFolder = (folder: Folder, name: string) => {
    pendingFocus.current = openFolder !== null ? '#blask-folder-heading' : folderButton(folder.id)
    setRenamingId(null)
    patchFolder(folder, { name }, 'Nie udało się zmienić nazwy folderu.')
    setAnnounce(`Folder ${folder.name} nazywa się teraz ${name}.`)
  }

  const cancelRename = (folder: Folder) => {
    pendingFocus.current = openFolder !== null ? '#blask-folder-heading' : folderButton(folder.id)
    setRenamingId(null)
  }

  const restoreFolder = async (folder: Folder) => {
    setToast(null)
    try {
      const current = latestFolders.current ?? []
      const restored = await createFolder({
        name: folder.name,
        color: folder.color,
        groupIds: restorableGroups(folder, current),
      })
      change(
        () => {
          update((list) => [...list, restored])
          setAnnounce(`Przywrócono folder ${folder.name}.`)
        },
        { scale: true, focus: folderButton(restored.id), bounce: restored.id },
      )
    } catch (caught) {
      failed(caught, `Nie udało się przywrócić folderu ${folder.name}.`)
    }
  }

  const removeFolder = async (folder: Folder) => {
    try {
      await deleteFolder(folder.id)
    } catch (caught) {
      failed(caught, `Nie udało się usunąć folderu ${folder.name}.`)
      return
    }
    const returned = folder.groupIds.filter((id) => byId.has(id)).length
    change(
      () => {
        update((list) => list.filter((item) => item.id !== folder.id))
        setOpenId((id) => (id === folder.id ? null : id))
        setRenamingId(null)
        showToast(
          `Usunięto folder ${folder.name}.${
            returned > 0
              ? ` ${returned} ${plural(returned, 'grupa wróciła', 'grupy wróciły', 'grup wróciło')} na listę.`
              : ''
          }`,
          () => void restoreFolder(folder),
        )
      },
      { scale: true, focus: '#blask-folders-heading' },
    )
  }

  // ---- views ---------------------------------------------------------------------------------

  const tile = (group: G, draggable: boolean) => (
    <li
      key={group.id}
      data-flip-id={group.id}
      data-dragging={drag.draggingId === group.id || undefined}
      className={`relative flex ${draggable ? 'blask-draggable' : ''}`}
    >
      {renderCard(group)}
      {draggable && (
        <span
          data-drag-handle=""
          title="Przeciągnij na folder"
          onPointerDown={(event) => drag.onPointerDown(event, group)}
          className="blask-drag-handle z-10"
        >
          <GripIcon className="size-4" />
        </span>
      )}
      {folders !== null && (
        <div className="absolute top-2.5 right-2.5 z-10">
          <GroupFolderMenu
            group={group}
            folders={folders}
            folderId={folderOf.get(group.id) ?? null}
            onMove={(folderId) => moveGroup(group, folderId)}
          />
        </div>
      )}
    </li>
  )

  const emptyNote = (text: string) => (
    <div className="blask-pop mt-5 rounded-[20px] border border-dashed border-blask-peri px-6 py-10 text-center">
      <p className="font-semibold">{text}</p>
    </div>
  )

  let folderContent: ReactNode = null
  if (folderMode && state.status === 'loading')
    folderContent = (
      <div role="status" aria-label="Ładowanie folderów…" className="blask-folder-grid">
        {[0, 1].map((index) => (
          <Skeleton key={index} className="aspect-[5/4] w-full rounded-[24px]" />
        ))}
      </div>
    )
  else if (folderMode && state.status === 'error' && isNotAvailable(state.error))
    folderContent = emptyNote('Foldery będą dostępne, gdy serwer zacznie je obsługiwać.')
  else if (folderMode && state.status === 'error')
    folderContent = (
      <BlaskNotice tone="error" title="Nie udało się wczytać Twoich folderów.">
        <p className="text-sm">{apiErrorMessage(state.error)}</p>
        <Button variant="quiet" size="sm" className="self-start" onClick={reload}>
          Spróbuj ponownie
        </Button>
      </BlaskNotice>
    )
  else if (folderMode && folders !== null && openFolder !== null) {
    const papers = papersOf(openFolder)
    folderContent = (
      <section aria-labelledby="blask-folder-heading">
        <FolderBreadcrumb
          folder={openFolder}
          drop={dropState(DROP_ROOT)}
          onBack={closeFolderView}
        />
        <div className="mt-4 flex items-center gap-4 border-b border-blask-line pb-5">
          <div className="w-20 flex-none sm:w-24">
            <FolderArt size="sm" color={openFolder.color} papers={papers} />
          </div>
          <div className="min-w-0 flex-1">
            {renamingId === openFolder.id ? (
              <FolderNameInput
                folder={openFolder}
                folders={folders}
                onSave={(name) => renameFolder(openFolder, name)}
                onCancel={() => cancelRename(openFolder)}
                className="max-w-sm"
                inputClassName="text-lg"
              />
            ) : (
              <h2
                id="blask-folder-heading"
                tabIndex={-1}
                className="blask-display truncate text-[clamp(1.5rem,3vw,2.25rem)] leading-tight tracking-[-0.02em]"
              >
                {openFolder.name}
              </h2>
            )}
            <p className="mt-1 text-sm text-blask-graphite">{folderCount(papers.length)}</p>
          </div>
          <FolderMenu
            folder={openFolder}
            onRename={() => setRenamingId(openFolder.id)}
            onRecolor={(color) =>
              patchFolder(openFolder, { color }, 'Nie udało się zmienić koloru folderu.')
            }
            onDelete={() => void removeFolder(openFolder)}
            className="relative flex-none self-start"
          />
        </div>
        {papers.length > 0 ? (
          <ul className={`mt-6 ${CARD_GRID}`}>{papers.map((group) => tile(group, true))}</ul>
        ) : (
          emptyNote(
            'Ten folder jest pusty. Wróć do folderów i przeciągnij do niego grupę albo użyj menu na karcie grupy.',
          )
        )}
      </section>
    )
  } else if (folderMode && folders !== null)
    folderContent = (
      <>
        <section aria-labelledby="blask-folders-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2
              id="blask-folders-heading"
              tabIndex={-1}
              className="blask-display text-[1.375rem] leading-tight tracking-[-0.02em]"
            >
              Twoje foldery
            </h2>
            <p className="text-sm text-blask-graphite">
              Przeciągnij grupę za uchwyt na folder albo wybierz „Przenieś do folderu” w jej menu.
            </p>
          </div>
          {creating !== null && (
            <div className="mt-5">
              <NewFolderForm
                folders={folders}
                group={creating.group}
                initialColor={freeColor(folders, FOLDER_COLORS)}
                saving={createBusy}
                error={createError}
                onCreate={(name, color) => void addFolder(name, color)}
                onCancel={() => change(() => setCreating(null), { focus: '.blask-folder-new' })}
              />
            </div>
          )}
          <ul className="blask-folder-grid mt-5">
            {folders.map((folder) => (
              <FolderCard
                key={folder.id}
                folder={folder}
                folders={folders}
                papers={papersOf(folder)}
                drop={dropState(folder.id)}
                renaming={renamingId === folder.id}
                onOpen={() => openFolderView(folder)}
                onStartRename={() => setRenamingId(folder.id)}
                onRename={(name) => renameFolder(folder, name)}
                onCancelRename={() => cancelRename(folder)}
                onRecolor={(color) =>
                  patchFolder(folder, { color }, 'Nie udało się zmienić koloru folderu.')
                }
                onDelete={() => void removeFolder(folder)}
              />
            ))}
            <NewFolderTile
              drop={dropState(DROP_NEW)}
              expanded={creating !== null}
              onClick={() =>
                creating !== null
                  ? document.getElementById('blask-folder-form')?.querySelector('input')?.focus()
                  : change(() => {
                      setCreating({})
                      setCreateError(null)
                    })
              }
            />
          </ul>
        </section>
        <section aria-labelledby="blask-loose-heading" className="mt-10">
          <h2
            id="blask-loose-heading"
            className="blask-display text-[1.375rem] leading-tight tracking-[-0.02em]"
          >
            Poza folderami{' '}
            <span className="blask-num font-blask-ui text-base font-medium text-blask-graphite">
              {loose.length}
            </span>
          </h2>
          {loose.length > 0 ? (
            <ul className={`mt-5 ${CARD_GRID}`}>{loose.map((group) => tile(group, true))}</ul>
          ) : (
            emptyNote('Wszystkie grupy są już w folderach.')
          )}
        </section>
      </>
    )

  return (
    <div ref={rootRef} className="flex flex-col gap-5">
      <div className="flex justify-end">
        <div role="radiogroup" aria-label="Widok" className="blask-seg">
          {(
            [
              ['cards', 'Karty', LayoutGridIcon],
              ['folders', 'Foldery', FolderIcon],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={view === value}
              onClick={() => view !== value && switchView(value)}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {folderMode ? (
        folderContent
      ) : (
        <ul className={CARD_GRID}>{groups.map((group) => tile(group, false))}</ul>
      )}

      <div role="status" aria-live="polite">
        {toast !== null && (
          <div
            key={toast.id}
            className="blask-toast blask-pop fixed right-4 bottom-6 left-4 z-40 flex items-center gap-3 py-2.5 pr-2 pl-4 sm:left-auto sm:max-w-md"
          >
            <p className="min-w-0 flex-1 text-sm">{toast.text}</p>
            {toast.undo !== undefined && (
              <Button variant="quiet" size="sm" className="flex-none" onClick={toast.undo}>
                <UndoIcon className="size-3.5" />
                Cofnij
              </Button>
            )}
            <button
              type="button"
              aria-label="Zamknij powiadomienie"
              onClick={() => setToast(null)}
              className="blask-icon-btn flex-none"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        )}
      </div>
      {drag.ghost}
    </div>
  )
}
