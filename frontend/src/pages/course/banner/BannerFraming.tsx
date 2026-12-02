import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Banner } from '../../../api/types'
import { UndoIcon } from '../../../components/blask/icons'
import { CourseBanner } from './CourseBanner'

/**
 * Framing a banner (ported from the lab): the whole image with a focal point to drag (or move
 * with the arrow keys), and live crops for the phone strip, a card in Moje grupy and the header
 * thumbnail. The focal point is what the API keeps (`focusX`, `focusY`).
 */
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const percent = (value: number) => Math.round(value * 100)

export function BannerFraming({
  value,
  seed,
  onChange,
}: {
  value: Banner
  seed: string
  onChange: (banner: Banner) => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState<number | null>(null)
  const hintId = useId()

  const setFocus = (focusX: number, focusY: number) => onChange({ ...value, focusX, focusY })

  function fromPointer(event: PointerEvent<HTMLDivElement>) {
    const box = stageRef.current?.getBoundingClientRect()
    if (box === undefined) return
    setFocus(
      Math.round(clamp((event.clientX - box.left) / box.width) * 1000) / 1000,
      Math.round(clamp((event.clientY - box.top) / box.height) * 1000) / 1000,
    )
  }

  function onMarkerKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.1 : 0.02
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setFocus(value.focusX, event.key === 'Home' ? 0 : 1)
      return
    }
    const move = moves[event.key]
    if (move === undefined) return
    event.preventDefault()
    setFocus(
      Math.round(clamp(value.focusX + move[0]) * 100) / 100,
      Math.round(clamp(value.focusY + move[1]) * 100) / 100,
    )
  }

  return (
    <div className="blask-framing">
      <div className="blask-framing__source">
        <div
          ref={stageRef}
          className="blask-framing__stage"
          style={{ aspectRatio: ratio ?? 16 / 9 }}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            fromPointer(event)
            stageRef.current
              ?.querySelector<HTMLElement>('[role="slider"]')
              ?.focus({ preventScroll: true })
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event)
          }}
        >
          <img
            src={value.url}
            alt=""
            draggable={false}
            onLoad={(event) => {
              const img = event.currentTarget
              if (img.naturalWidth > 0) setRatio(img.naturalWidth / img.naturalHeight)
            }}
          />
          <div
            role="slider"
            tabIndex={0}
            data-autofocus=""
            aria-label="Punkt ostrości banera"
            aria-describedby={hintId}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent(value.focusY)}
            aria-valuetext={`Poziomo ${percent(value.focusX)}%, pionowo ${percent(value.focusY)}%`}
            className="blask-framing__marker"
            style={{ left: `${value.focusX * 100}%`, top: `${value.focusY * 100}%` }}
            onKeyDown={onMarkerKey}
          />
        </div>
        <p id={hintId} className="text-sm text-blask-graphite">
          Przeciągnij punkt na to, co ma zostać w kadrze. Strzałki przesuwają go o krok, z Shift
          szybciej.
        </p>
      </div>

      <div className="blask-framing__crops">
        <figure className="grid gap-1.5">
          <CourseBanner
            banner={value}
            seed={seed}
            aspect={6}
            className="blask-framing__crop aspect-[6/1]"
          />
          <figcaption>Nagłówek kursu na telefonie</figcaption>
        </figure>
        <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,2fr)] items-end gap-3">
          <figure className="grid gap-1.5">
            <CourseBanner
              banner={value}
              seed={seed}
              aspect={2.5}
              className="blask-framing__crop aspect-[5/2]"
            />
            <figcaption>Karta w Moich grupach</figcaption>
          </figure>
          <figure className="grid gap-1.5">
            <CourseBanner
              banner={value}
              seed={seed}
              aspect={1.55}
              className="blask-framing__crop aspect-[31/20]"
            />
            <figcaption>Miniatura w nagłówku</figcaption>
          </figure>
        </div>
        <div>
          <button
            type="button"
            className="blask-btn blask-btn-quiet blask-btn-sm"
            disabled={value.focusX === 0.5 && value.focusY === 0.5}
            onClick={() => setFocus(0.5, 0.5)}
          >
            <UndoIcon />
            Wyśrodkuj
          </button>
        </div>
      </div>
    </div>
  )
}
