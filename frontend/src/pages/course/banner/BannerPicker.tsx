import { useEffect, useRef, useState } from 'react'
import { deleteBanner, updateBannerFocus, uploadBanner } from '../../../api/course'
import { apiErrorMessage } from '../../../api/errorMessage'
import type { Banner } from '../../../api/types'
import { BlaskNotice } from '../../../components/blask/BlaskNotice'
import { Button } from '../../../components/blask/Button'
import { Dialog } from '../../../components/blask/Dialog'
import { ChevronIcon } from '../../../components/blask/icons'
import { ImageIcon, TrashIcon } from '../courseIcons'
import { BannerFraming } from './BannerFraming'
import { BannerUpload, type PreparedImage } from './BannerUpload'
import { CourseBanner } from './CourseBanner'

/**
 * "Zmień baner" (ported from the lab's picker): the banner as it will look, an image from the disk
 * and its framing, or no banner (the group's generated cover). Nothing changes until "Zapisz
 * baner": a new image is uploaded with its focal point, a moved focal point is patched, a removed
 * banner is deleted. The lab's photo search is left out: the phase-1 Banner keeps no author or
 * licence, which Wikimedia Commons photos must show next to the image.
 */
type Draft = { kind: 'none' } | { kind: 'image'; banner: Banner; blob: Blob | null }

const SAVE_ERRORS = {
  400: 'Serwer nie przyjął tego obrazu. Wybierz PNG, JPG albo WebP do 2 MB.',
  404: 'Tej grupy już nie ma albo nie prowadzisz jej.',
}

/** Mount it with a new `key` per opening, so the draft starts from the saved banner. */
export function BannerPicker({
  open,
  groupId,
  name,
  banner,
  onClose,
  onSaved,
}: {
  open: boolean
  groupId: string
  name: string
  banner: Banner | null
  onClose: () => void
  onSaved: (banner: Banner | null) => void
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    banner === null ? { kind: 'none' } : { kind: 'image', banner, blob: null },
  )
  const [stage, setStage] = useState<'source' | 'frame'>('source')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const localUrls = useRef<string[]>([])

  // Previews of picked files live as object URLs until the dialog closes.
  useEffect(() => {
    const urls = localUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [])

  const changed =
    draft.kind === 'none'
      ? banner !== null
      : draft.blob !== null ||
        banner === null ||
        draft.banner.focusX !== banner.focusX ||
        draft.banner.focusY !== banner.focusY

  function pick(image: PreparedImage) {
    const url = URL.createObjectURL(image.blob)
    localUrls.current.push(url)
    setDraft({ kind: 'image', banner: { url, focusX: 0.5, focusY: 0.5 }, blob: image.blob })
    setStage('frame')
    setError(null)
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      if (draft.kind === 'none') {
        await deleteBanner(groupId)
        onSaved(null)
      } else {
        const focus = { focusX: draft.banner.focusX, focusY: draft.banner.focusY }
        onSaved(
          draft.blob !== null
            ? await uploadBanner(groupId, draft.blob, focus)
            : await updateBannerFocus(groupId, focus),
        )
      }
      onClose()
    } catch (caught) {
      setError(apiErrorMessage(caught, SAVE_ERRORS))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      wide
      busy={saving}
      onClose={onClose}
      title="Baner kursu"
      description={name}
      footer={
        <>
          {draft.kind === 'image' && (
            <Button
              variant="quiet"
              className="mr-auto"
              disabled={saving}
              onClick={() => {
                setDraft({ kind: 'none' })
                setStage('source')
              }}
            >
              <TrashIcon />
              Usuń baner
            </Button>
          )}
          <Button variant="quiet" disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button
            variant="primary"
            disabled={!changed}
            busy={saving}
            busyLabel="Zapisywanie…"
            onClick={() => void save()}
          >
            Zapisz baner
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        {stage === 'frame' && draft.kind === 'image' ? (
          <>
            <div>
              <Button variant="quiet" size="sm" onClick={() => setStage('source')}>
                <ChevronIcon className="size-4 rotate-90" />
                {draft.blob !== null ? 'Wybierz inny plik' : 'Wróć'}
              </Button>
            </div>
            <BannerFraming
              value={draft.banner}
              seed={groupId}
              onChange={(next) => setDraft({ ...draft, banner: next })}
            />
          </>
        ) : (
          <>
            <div className="grid gap-2">
              <CourseBanner
                banner={draft.kind === 'image' ? draft.banner : null}
                seed={groupId}
                aspect={7}
                className="aspect-[7/1] min-h-20 w-full rounded-[16px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-blask-graphite">
                  {draft.kind === 'image'
                    ? 'Tak baner wygląda w nagłówku kursu.'
                    : 'Bez banera kurs ma okładkę grupy w barwach Blask.'}
                </p>
                {draft.kind === 'image' && (
                  <Button variant="quiet" size="sm" onClick={() => setStage('frame')}>
                    <ImageIcon />
                    Kadruj
                  </Button>
                )}
              </div>
            </div>
            <BannerUpload onPick={pick} />
          </>
        )}
        {error !== null && <BlaskNotice tone="error">{error}</BlaskNotice>}
      </div>
    </Dialog>
  )
}
