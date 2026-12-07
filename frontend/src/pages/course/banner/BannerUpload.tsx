import { useId, useRef, useState, type DragEvent } from 'react'
import { BANNER_MAX_BYTES, BANNER_TYPES } from '../../../api/course'
import { SpinnerIcon } from '../../../components/blask/icons'
import { checkBannerFile, extensionOf, formatSize } from '../courseForm'
import { UploadIcon } from '../courseIcons'

/**
 * "Z dysku" (ported from the lab): drop an image or choose one. It is decoded with its EXIF
 * orientation and checked for width; an image the API would refuse as it is (too big, too wide,
 * AVIF) is downscaled in a canvas to at most 1920 px and re-encoded as JPEG until it fits 2 MB.
 * Nothing is sent until the teacher saves the banner.
 */
const ACCEPTED = [...BANNER_TYPES, 'image/avif']
const SOURCE_MAX_BYTES = 25 * 1024 * 1024
const MIN_WIDTH = 640
const MAX_WIDTH = 2560

export interface PreparedImage {
  blob: Blob
  width: number
  height: number
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Some formats only decode through <img>; fall through.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function encode(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxWidth: number,
  quality: number,
): Promise<PreparedImage> {
  const scale = Math.min(1, maxWidth / width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('Twoja przeglądarka nie potrafi przygotować tego obrazu.')
  // Transparent PNGs land on paper, not on black.
  context.fillStyle = '#f6f7fb'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  )
  if (blob === null) throw new Error('Nie udało się przygotować obrazu.')
  return { blob, width: canvas.width, height: canvas.height }
}

/** Some browsers and drag sources leave `File.type` empty; the extension tells then. */
const EXTENSION_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
}

/** Reads, checks and (when needed) shrinks a file. Throws an Error with a Polish message. */
async function prepare(file: File): Promise<PreparedImage> {
  const type = file.type || (EXTENSION_TYPES[extensionOf(file.name)] ?? '')
  if (!ACCEPTED.includes(type))
    throw new Error(
      'To nie jest obraz JPG, PNG, WebP ani AVIF. Wybierz zdjęcie w jednym z tych formatów.',
    )
  if (file.size > SOURCE_MAX_BYTES)
    throw new Error(
      `Plik ma ${formatSize(file.size)}; wybierz zdjęcie do ${formatSize(SOURCE_MAX_BYTES)}.`,
    )
  let image: ImageBitmap | HTMLImageElement
  try {
    image = await decode(file)
  } catch {
    throw new Error('Nie udało się odczytać tego obrazu. Plik może być uszkodzony.')
  }
  const width = 'naturalWidth' in image ? image.naturalWidth : image.width
  const height = 'naturalHeight' in image ? image.naturalHeight : image.height
  try {
    if (width < MIN_WIDTH)
      throw new Error(
        `Zdjęcie ma ${width} px szerokości. Baner potrzebuje co najmniej ${MIN_WIDTH} px.`,
      )
    if (checkBannerFile({ type, size: file.size }) === undefined && width <= MAX_WIDTH)
      return { blob: type === file.type ? file : new Blob([file], { type }), width, height }
    for (const [maxWidth, quality] of [
      [1920, 0.85],
      [1920, 0.75],
      [1600, 0.72],
      [1280, 0.7],
    ] as const) {
      const result = await encode(image, width, height, maxWidth, quality)
      if (result.blob.size <= BANNER_MAX_BYTES) return result
    }
    throw new Error('Tego zdjęcia nie udało się zmniejszyć do 2 MB. Wybierz inne.')
  } finally {
    if ('close' in image) image.close()
  }
}

export function BannerUpload({ onPick }: { onPick: (image: PreparedImage) => void }) {
  const [state, setState] = useState<
    { kind: 'idle' } | { kind: 'busy'; name: string } | { kind: 'error'; message: string }
  >({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const hintId = useId()
  const statusId = useId()

  async function take(file: File | undefined) {
    if (file === undefined || state.kind === 'busy') return
    setState({ kind: 'busy', name: file.name })
    try {
      const image = await prepare(file)
      setState({ kind: 'idle' })
      onPick(image)
    } catch (error) {
      setState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Nie udało się wczytać zdjęcia.',
      })
    } finally {
      if (inputRef.current !== null) inputRef.current.value = ''
    }
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    void take(event.dataTransfer.files[0])
  }

  const busy = state.kind === 'busy'
  return (
    <div className="grid gap-3">
      <label
        htmlFor={inputId}
        className="blask-upload"
        data-dragging={dragging || undefined}
        data-busy={busy || undefined}
        onDragEnter={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragOver={(event) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED.join(',')}
          className="sr-only"
          data-autofocus=""
          disabled={busy}
          aria-describedby={`${hintId} ${statusId}`}
          onChange={(event) => void take(event.target.files?.[0])}
        />
        {busy ? <SpinnerIcon className="size-7" /> : <UploadIcon className="size-7" />}
        <span className="blask-upload__title">
          {busy
            ? 'Przygotowuję zdjęcie…'
            : dragging
              ? 'Upuść, aby użyć'
              : 'Przeciągnij zdjęcie tutaj albo wybierz z dysku'}
        </span>
        <span id={hintId} className="blask-upload__hint">
          JPG, PNG, WebP lub AVIF, najlepiej poziome i szersze niż 1600 px. Duże zdjęcia zmniejszymy
          w przeglądarce do 2 MB.
        </span>
      </label>
      <p
        id={statusId}
        role="status"
        className="text-sm empty:hidden"
        data-tone={state.kind === 'error' ? 'error' : undefined}
      >
        {state.kind === 'error' ? (
          <span className="font-medium text-blask-raspberry">{state.message}</span>
        ) : busy ? (
          `Przygotowuję ${state.name}…`
        ) : (
          ''
        )}
      </p>
    </div>
  )
}
