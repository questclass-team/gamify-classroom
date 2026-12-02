import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  FOLDER_COLORS,
  FOLDER_NAME_MAX_LENGTH,
  type Folder,
  type FolderColor,
} from '../../api/kokpit'
import { Button } from '../../components/blask/Button'
import { CheckIcon, PenIcon } from '../../components/blask/icons'
import { TrashIcon } from '../course/courseIcons'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FolderInputIcon,
  FolderMinusIcon,
  FolderOpenIcon,
  FolderPlusIcon,
} from '../kokpit/kokpitIcons'
import { FolderArt, type FolderGroup } from './FolderArt'
import { FOLDER_COLOR_LABEL, folderCount, folderNameError } from './folders'
import { DROP_NEW, DROP_ROOT } from './useFolderDrag'

export type DropState = 'ready' | 'over' | undefined

const MENU = 'blask-menu blask-pop top-10 w-60 p-1.5 text-left'

/** Arrow keys walk the menu's items, Home and End jump, Esc closes and returns focus. */
function menuKeys(
  event: KeyboardEvent,
  root: HTMLElement | null,
  close: () => void,
  extra?: () => boolean,
) {
  const items = [...(root?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    items[(index + step + items.length) % items.length]?.focus()
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
  } else if (extra?.() !== true && event.key === 'Tab') close()
}

/** Open state of a menu: closes on a press outside. */
function useMenu() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node) !== true) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }
  return { open, setOpen, rootRef, buttonRef, close }
}

/**
 * A folder's menu (ported from the lab): open, rename, a row of colours (menu radios; ← → move
 * along the row) and delete.
 */
export function FolderMenu({
  folder,
  onOpen,
  onRename,
  onRecolor,
  onDelete,
  className = 'relative',
}: {
  folder: Folder
  onOpen?: () => void
  onRename: () => void
  onRecolor: (color: FolderColor) => void
  onDelete: () => void
  className?: string
}) {
  const { open, setOpen, rootRef, buttonRef, close } = useMenu()
  const menuId = `blask-folder-menu-${folder.id}`

  useEffect(() => {
    if (open) rootRef.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus()
  }, [open, rootRef])

  const onKey = (event: KeyboardEvent) =>
    menuKeys(event, rootRef.current, close, () => {
      const active = document.activeElement as HTMLElement
      if (
        (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') ||
        active.dataset.swatch === undefined
      )
        return false
      event.preventDefault()
      const swatches = [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-swatch]') ?? [])]
      const at = swatches.indexOf(active)
      const step = event.key === 'ArrowRight' ? 1 : -1
      swatches[(at + step + swatches.length) % swatches.length]?.focus()
      return true
    })

  const item = (label: string, icon: ReactNode, action: () => void, tone = '') => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        // Rename and delete move focus themselves (to the name field, to the heading).
        close(false)
        action()
      }}
      className={`blask-menu-item min-h-10 text-sm ${tone}`}
    >
      {icon}
      {label}
    </button>
  )

  return (
    <div ref={rootRef} className={className}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Folder ${folder.name}: więcej`}
        onClick={() => setOpen((value) => !value)}
        className="blask-icon-btn aria-expanded:bg-blask-mist"
      >
        <EllipsisIcon className="size-[18px]" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Folder ${folder.name}`}
          onKeyDown={onKey}
          className={MENU}
        >
          {onOpen !== undefined &&
            item('Otwórz', <FolderOpenIcon className="size-4 text-blask-graphite" />, onOpen)}
          {item('Zmień nazwę', <PenIcon className="size-4 text-blask-graphite" />, onRename)}
          <div role="separator" className="mx-2 my-1 h-px bg-blask-line" />
          <div role="group" aria-label="Kolor folderu" className="px-3 pt-1 pb-2">
            <p aria-hidden="true" className="mb-2 text-sm text-blask-graphite">
              Kolor
            </p>
            <div className="flex gap-1.5">
              {FOLDER_COLORS.map((color) => {
                const checked = folder.color === color
                return (
                  <button
                    key={color}
                    type="button"
                    role="menuitemradio"
                    aria-checked={checked}
                    aria-label={FOLDER_COLOR_LABEL[color]}
                    title={FOLDER_COLOR_LABEL[color]}
                    data-swatch=""
                    data-folder-color={color}
                    onClick={() => {
                      if (!checked) onRecolor(color)
                    }}
                    className="blask-swatch size-7!"
                  >
                    {checked && <CheckIcon className="size-3.5" />}
                  </button>
                )
              })}
            </div>
          </div>
          <div role="separator" className="mx-2 my-1 h-px bg-blask-line" />
          {item('Usuń folder', <TrashIcon className="size-4" />, onDelete, 'text-blask-raspberry!')}
        </div>
      )}
    </div>
  )
}

/** A group's folder menu: "Przenieś do folderu" lists the folders, "Usuń z folderu" takes it out. */
export function GroupFolderMenu({
  group,
  folders,
  folderId,
  onMove,
}: {
  group: FolderGroup
  folders: readonly Folder[]
  folderId: string | null
  onMove: (folderId: string | null) => void
}) {
  const { open, setOpen, rootRef, buttonRef, close } = useMenu()
  const [panel, setPanel] = useState<'main' | 'move'>('main')
  const backToSubmenu = useRef(false)
  const menuId = `blask-group-menu-${group.id}`
  const current = folders.find((folder) => folder.id === folderId)

  useEffect(() => {
    if (!open) return
    const root = rootRef.current
    const target = backToSubmenu.current
      ? root?.querySelector<HTMLElement>('[data-submenu]')
      : root?.querySelector<HTMLElement>('[role^="menuitem"]')
    backToSubmenu.current = false
    target?.focus()
  }, [open, panel, rootRef])

  const showMain = () => {
    backToSubmenu.current = true
    setPanel('main')
  }

  const onKey = (event: KeyboardEvent) =>
    menuKeys(event, rootRef.current, close, () => {
      if (
        event.key === 'ArrowRight' &&
        (event.target as HTMLElement).dataset.submenu !== undefined
      ) {
        event.preventDefault()
        setPanel('move')
        return true
      }
      if (event.key === 'ArrowLeft' && panel === 'move') {
        event.preventDefault()
        showMain()
        return true
      }
      return false
    })

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Foldery: ${group.name}`}
        title="Przenieś do folderu"
        onClick={() => {
          setPanel('main')
          setOpen((value) => !value)
        }}
        className="blask-folder-chip"
      >
        <FolderInputIcon className="size-4" />
      </button>
      {open && panel === 'main' && (
        <div id={menuId} role="menu" aria-label={group.name} onKeyDown={onKey} className={MENU}>
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            data-submenu=""
            onClick={() => setPanel('move')}
            className="blask-menu-item min-h-10 text-sm"
          >
            <FolderInputIcon className="size-4 text-blask-graphite" />
            <span className="flex-1">Przenieś do folderu</span>
            <ChevronRightIcon className="size-4 text-blask-graphite" />
          </button>
          {current !== undefined && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                onMove(null)
              }}
              className="blask-menu-item min-h-10 text-sm"
            >
              <FolderMinusIcon className="size-4 text-blask-graphite" />
              <span className="min-w-0 flex-1 truncate">Usuń z folderu {current.name}</span>
            </button>
          )}
        </div>
      )}
      {open && panel === 'move' && (
        <div
          id={menuId}
          role="menu"
          aria-label={`Przenieś do folderu: ${group.name}`}
          onKeyDown={onKey}
          className={MENU}
        >
          <button
            type="button"
            role="menuitem"
            onClick={showMain}
            className="blask-menu-item min-h-10 text-sm"
          >
            <ChevronLeftIcon className="size-4 text-blask-graphite" />
            Wróć
          </button>
          <div role="separator" className="mx-2 my-1 h-px bg-blask-line" />
          {folders.length === 0 && (
            <p className="px-3 py-2 text-sm text-blask-graphite">
              Nie masz jeszcze folderów. Utworzysz je w widoku Foldery.
            </p>
          )}
          {folders.map((option) => {
            const here = option.id === folderId
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={here}
                onClick={() => {
                  close()
                  if (!here) onMove(option.id)
                }}
                className="blask-menu-item min-h-10 text-sm"
              >
                <span
                  aria-hidden="true"
                  data-folder-color={option.color}
                  className="size-3.5 flex-none rounded-[4px] bg-[linear-gradient(180deg,var(--blask-folder-hi),var(--blask-folder-lo))]"
                />
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {here && <CheckIcon className="size-4 text-blask-cobalt" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Inline name field for renaming: Enter saves, Esc cancels, leaving the field saves if valid. */
export function FolderNameInput({
  folder,
  folders,
  onSave,
  onCancel,
  className = '',
  inputClassName = 'text-center',
}: {
  folder: Folder
  folders: readonly Folder[]
  onSave: (name: string) => void
  onCancel: () => void
  className?: string
  inputClassName?: string
}) {
  const [value, setValue] = useState(folder.name)
  const [touched, setTouched] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const errorId = useId()
  const error = folderNameError(value, folders, folder.id)

  useEffect(() => {
    inputRef.current?.select()
  }, [])

  const cancel = () => {
    if (done.current) return
    done.current = true
    onCancel()
  }

  const save = () => {
    if (done.current) return
    if (error !== null) {
      setTouched(true)
      return
    }
    done.current = true
    if (value.trim() === folder.name) onCancel()
    else onSave(value.trim())
  }

  return (
    <div className={className}>
      <input
        ref={inputRef}
        value={value}
        maxLength={FOLDER_NAME_MAX_LENGTH + 10}
        aria-label={`Nowa nazwa folderu ${folder.name}`}
        aria-invalid={touched && error !== null ? true : undefined}
        aria-describedby={touched && error !== null ? errorId : undefined}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            save()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            cancel()
          }
        }}
        onBlur={() => {
          if (error !== null) cancel()
          else save()
        }}
        className={`blask-input h-9 rounded-[10px] px-2.5 font-semibold ${inputClassName}`}
      />
      {touched && error !== null && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-blask-raspberry">
          {error}
        </p>
      )}
    </div>
  )
}

/** One folder in the grid: the art as the open button, the name and count under it, a menu. */
export function FolderCard({
  folder,
  folders,
  papers,
  drop,
  renaming,
  onOpen,
  onStartRename,
  onRename,
  onCancelRename,
  onRecolor,
  onDelete,
}: {
  folder: Folder
  folders: readonly Folder[]
  /** The folder's groups, in its order. */
  papers: readonly FolderGroup[]
  drop: DropState
  renaming: boolean
  onOpen: () => void
  onStartRename: () => void
  onRename: (name: string) => void
  onCancelRename: () => void
  onRecolor: (color: FolderColor) => void
  onDelete: () => void
}) {
  const count = folderCount(papers.length)
  return (
    <li
      data-flip-id={`cell-${folder.id}`}
      data-drop-folder={folder.id}
      data-drop={drop}
      className="blask-folder-cell"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Otwórz folder ${folder.name}, ${count}`}
        className="blask-folder-open"
      >
        <FolderArt color={folder.color} papers={papers} />
      </button>
      <div className="px-2 pt-2 pb-3 text-center">
        {renaming ? (
          <FolderNameInput
            folder={folder}
            folders={folders}
            onSave={onRename}
            onCancel={onCancelRename}
          />
        ) : (
          <h3 className="line-clamp-2 leading-snug font-semibold break-words text-blask-ink">
            {folder.name}
          </h3>
        )}
        <p className="mt-0.5 text-sm text-blask-graphite" aria-hidden="true">
          {drop === 'over' ? 'Upuść, aby dodać' : count}
        </p>
      </div>
      <FolderMenu
        folder={folder}
        onOpen={onOpen}
        onRename={onStartRename}
        onRecolor={onRecolor}
        onDelete={onDelete}
        className="absolute top-1.5 right-1.5"
      />
    </li>
  )
}

/** The last cell: "Nowy folder". A group dropped on it starts a folder of its own. */
export function NewFolderTile({
  drop,
  expanded,
  onClick,
}: {
  drop: DropState
  expanded: boolean
  onClick: () => void
}) {
  return (
    <li data-drop-folder={DROP_NEW} data-drop={drop} className="blask-folder-cell">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? 'blask-folder-form' : undefined}
        onClick={onClick}
        className="blask-folder-new"
      >
        <span className="blask-folder-new__slot">
          <span className="blask-folder-new__icon">
            <FolderPlusIcon className="size-5" />
          </span>
        </span>
        <span className="block px-2 pt-3 pb-3 text-center leading-snug">
          {drop === 'over' ? 'Upuść, aby utworzyć folder' : 'Nowy folder'}
        </span>
      </button>
    </li>
  )
}

/** Name and colour, with a live preview of the folder (and the group dropped to start it). */
export function NewFolderForm({
  folders,
  group,
  initialColor,
  saving,
  error,
  onCreate,
  onCancel,
}: {
  folders: readonly Folder[]
  group?: FolderGroup
  initialColor: FolderColor
  saving: boolean
  error: string | null
  onCreate: (name: string, color: FolderColor) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<FolderColor>(initialColor)
  const [touched, setTouched] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const nameId = useId()
  const errorId = useId()
  const nameError = folderNameError(name, folders)
  const shown = touched ? (nameError ?? error) : error

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <form
      id="blask-folder-form"
      aria-labelledby={`${nameId}-title`}
      aria-busy={saving || undefined}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (saving) return
        if (nameError !== null) {
          setTouched(true)
          inputRef.current?.focus()
          return
        }
        onCreate(name.trim(), color)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !saving) {
          event.preventDefault()
          onCancel()
        }
      }}
      className="blask-panel blask-pop grid max-w-2xl gap-5 p-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center sm:p-6"
    >
      <div className="mx-auto w-32 sm:w-36">
        <FolderArt color={color} papers={group !== undefined ? [group] : []} />
      </div>
      <div className="grid min-w-0 gap-4">
        <div>
          <h3 id={`${nameId}-title`} className="font-semibold text-blask-ink">
            Nowy folder
          </h3>
          {group !== undefined && (
            <p className="mt-0.5 text-sm text-blask-graphite">
              Grupa {group.name} trafi do niego od razu.
            </p>
          )}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium text-blask-ink">
            Nazwa
          </label>
          <input
            ref={inputRef}
            id={nameId}
            value={name}
            placeholder="np. Semestr zimowy"
            maxLength={FOLDER_NAME_MAX_LENGTH + 10}
            autoComplete="off"
            aria-invalid={shown !== null ? true : undefined}
            aria-describedby={shown !== null ? errorId : undefined}
            onChange={(event) => setName(event.target.value)}
            className="blask-input h-11"
          />
          {shown !== null && (
            <p id={errorId} role="alert" className="text-sm text-blask-raspberry">
              {shown}
            </p>
          )}
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-blask-ink">Kolor</legend>
          <div className="flex flex-wrap gap-2.5">
            {FOLDER_COLORS.map((option) => (
              <label
                key={option}
                data-folder-color={option}
                className="blask-swatch"
                title={FOLDER_COLOR_LABEL[option]}
              >
                <input
                  type="radio"
                  name={`${nameId}-color`}
                  value={option}
                  checked={color === option}
                  onChange={() => setColor(option)}
                  aria-label={FOLDER_COLOR_LABEL[option]}
                />
                {color === option && <CheckIcon className="size-4" />}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" type="submit" busy={saving} busyLabel="Tworzenie…">
            Utwórz folder
          </Button>
          <Button variant="quiet" size="sm" disabled={saving} onClick={onCancel}>
            Anuluj
          </Button>
        </div>
      </div>
    </form>
  )
}

/** "Foldery › Semestr zimowy". The first crumb goes back and takes a dragged group out. */
export function FolderBreadcrumb({
  folder,
  drop,
  onBack,
}: {
  folder: Folder
  drop: DropState
  onBack: () => void
}) {
  return (
    <nav aria-label="Ścieżka">
      <ol className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
        <li>
          <button
            type="button"
            onClick={onBack}
            data-drop-folder={DROP_ROOT}
            data-drop={drop}
            title="Wróć do folderów (upuść tu grupę, aby wyjąć ją z folderu)"
            className="blask-crumb-drop inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 font-medium text-blask-cobalt-deep underline decoration-blask-peri underline-offset-4 transition-colors hover:bg-blask-mist hover:decoration-blask-cobalt active:bg-blask-haze"
          >
            {drop === 'over' ? 'Upuść, aby wyjąć z folderu' : 'Foldery'}
          </button>
        </li>
        <li aria-hidden="true">
          <ChevronRightIcon className="size-4 text-blask-graphite" />
        </li>
        <li aria-current="page" className="min-w-0 truncate px-1 font-medium text-blask-ink">
          {folder.name}
        </li>
      </ol>
    </nav>
  )
}
